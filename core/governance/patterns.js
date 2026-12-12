// pattern_audit: whole-manuscript repetition diagnostics at seven levels (lexical, syntactic, rhythmic, rhetorical,
// paragraph, section, manuscript). Each finding gives exact locations, examples and an explanation, and is classed as
// "unnecessary" (generic wording repeated without scientific need), "review" (could be either) or "legitimate"
// (terminology, defined terms, mathematics, methodological conventions, citations, or rhetorical repetition with a
// job, such as parallel propositions or an abstract echoed by the conclusion). There are no variation targets and no
// score: nothing here is tuned to AI-detection systems.
import { parseText } from "../text/parse.js";
import AI from "../aistyle.js";
import RED from "../author/redundancy.js";

const STOP = new Set("the a an of in on at to for and or but with by from as is are was were be been being this that these those it its their there which who whom whose what when where how than then so such not no nor into onto over under about between among within without per via can could may might will would should must do does did has have had also more most less least very much many each other any all some both either neither our we us i you they he she them his her".split(" "));
const METHOD = /^(regression|coefficient|sample|survey|respondents?|hypothes[ie]s|propositions?|lemma|theorem|proof|model|estimate[sd]?|variables?|standard errors?|fixed effects|instrument|data|dataset|observations?|firms?|smes?|probabilit(y|ies)|equation|parameters?|assumptions?|table|figure|appendix|section|robustness|specification|control|treatment|outcome|measure|construct|validity|reliability)$/i;
const GENERIC = /\b((it is )?(important|worth|crucial|essential) (to note|noting|to mention|mentioning|to emphasi[sz]e)|it is (important|worth|crucial|essential)|plays? (a|an) (key|crucial|vital|important|pivotal) role|in (this|today'?s) (context|world|landscape)|a (wide|broad) range of|in terms of|with regard to|a number of|it should be noted|in other words|as (mentioned|noted|discussed) (above|earlier|before)|it is (clear|evident) that|shed(s)? light on|pave(s)? the way|deeper understanding|growing (body|interest)|in recent years)\b/i;
const CONNECTIVE = /^(Moreover|Furthermore|Additionally|In addition|Also|However|Thus|Therefore|Hence|Consequently|Importantly|Notably|Interestingly|Overall|In summary|In conclusion|Finally)\b/;
const words = t => String(t).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
const sentences = t => String(t).split(/(?<=[.!?])\s+(?=[A-Z(“"])/).map(s => s.trim()).filter(s => words(s).length >= 3);
const ex = (s, n = 160) => { s = String(s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

function definedTerms(paras, extra = []) {
  const set = new Set(extra.map(x => x.toLowerCase()));
  for (const p of paras) {
    for (const m of p.text.matchAll(/\b(?:we (?:define|call|term|label)|is defined as|refers to|hereafter)\s+(?:the\s+)?["“']?([\p{L}][\p{L}\s-]{2,60}?)["”']?(?=\s+(?:as|to|is|,)|[,.;:])/giu)) set.add(m[1].trim().toLowerCase());
    for (const m of p.text.matchAll(/\b([\p{L}][\p{L}\s-]{3,60}?)\s+\(([A-Z]{2,8})\)/gu)) { const ws = m[1].trim().toLowerCase().replace(/^.*\b(?:define|call|term|label|denote)\s+(?:the\s+)?/, "").split(/\s+/); for (let k = 1; k <= Math.min(4, ws.length); k++) if (k === ws.length || k >= 2) set.add(ws.slice(-k).join(" ")); set.add(m[2].toLowerCase()); }
  }
  return set;
}
function classify(gram, { terms, inQuote }) {
  if (inQuote) return { class: "legitimate", reason: "inside a quotation" };
  if ([...terms].some(t => t && (gram.includes(t) || t.includes(gram)))) return { class: "legitimate", reason: "defined or locked term: repetition keeps the terminology exact" };
  if (/[=≤≥<>∑∏∫]|\b[a-z]_?\d?\b.*\b[a-z]_?\d?\b/.test(gram) && /\d|[=<>]/.test(gram)) return { class: "legitimate", reason: "mathematical expression" };
  if (/\b(19|20)\d{2}\b|\bet al\b/.test(gram)) return { class: "legitimate", reason: "citation" };
  if (gram.split(" ").some(w => METHOD.test(w)) && !GENERIC.test(gram)) return { class: "legitimate", reason: "methodological term or convention" };
  if (GENERIC.test(gram)) return { class: "unnecessary", reason: "generic phrase with no scientific content; repeating it adds length, not precision" };
  return { class: "review", reason: "content phrase repeated; check whether each use is needed" };
}

export function audit(text, { protected_terms = [], min_paragraphs = 3 } = {}) {
  const doc = parseText(text), paras = doc.paragraphs.filter(p => !p.isHeading && !p.isRef && !p.isTable && p.section !== "references").map((p, i) => ({ ...p, pid: `P${String(doc.paragraphs.indexOf(p) + 1).padStart(3, "0")}` }));
  const terms = definedTerms(paras, protected_terms), F = [];
  const add = (level, type, o) => F.push({ level, type, ...o });

  // 1 lexical: content n-grams (2–4 words) repeated across paragraphs
  const grams = new Map();
  for (const p of paras) {
    const quoted = [...p.text.matchAll(/[“"]([^”"]+)[”"]/g)].map(m => m[1].toLowerCase()).join(" | ");
    const w = words(p.text);
    for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= w.length; i++) {
      const g = w.slice(i, i + n); if (STOP.has(g[0]) || STOP.has(g[n - 1]) || g.filter(x => !STOP.has(x)).length < 2) continue;
      const k = g.join(" "); if (!grams.has(k)) grams.set(k, new Map()); const m = grams.get(k); m.set(p.pid, (m.get(p.pid) || 0) + 1); if (quoted.includes(k)) m.quoted = true;
    }
  }
  const lexical = [...grams.entries()].filter(([, m]) => m.size >= min_paragraphs).sort((a, b) => b[1].size - a[1].size || b[0].split(" ").length - a[0].split(" ").length);
  const covered = new Set();
  for (const [g, m] of lexical) {
    if ([...covered].some(c => c.includes(g))) continue; covered.add(g);
    const c = classify(g, { terms, inQuote: m.quoted });
    add("lexical", "repeated phrase", { phrase: g, locations: [...m.entries()].map(([pid, n]) => ({ paragraph: pid, count: n })), examples: [...m.keys()].slice(0, 3).map(pid => ex(paras.find(p => p.pid === pid).text.match(new RegExp(`[^.]*${g.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\W+")}[^.]*`, "i"))?.[0] || "")), classification: c.class, explanation: `'${g}' occurs in ${m.size} paragraphs. ${c.reason}.` });
    if (F.filter(f => f.level === "lexical").length >= 40) break;
  }
  // 2 syntactic: the same sentence opening repeated in nearby sentences
  const all = paras.flatMap(p => sentences(p.text).map((s, i) => ({ pid: p.pid, i, s, section: p.section })));
  const openings = new Map(); all.forEach((x, idx) => { const k = words(x.s).slice(0, 2).join(" "); if (!openings.has(k)) openings.set(k, []); openings.get(k).push({ ...x, idx }); });
  for (const [k, list] of openings) {
    if (list.length < 3) continue; const dense = list.filter((x, j) => j >= 2 && x.idx - list[j - 2].idx <= 6); if (!dense.length) continue;
    const termSubject = classify(k.replace(/^(the|a|an|this|these) /, ""), { terms }).class === "legitimate" || [...terms].some(t => t && t.startsWith(k.replace(/^(the|a|an) /, "")));
    const parallel = /^(proposition|lemma|hypothesis|h\d|step|first|second|third|table|figure|equation)\b/.test(k) || termSubject;
    add("syntactic", "repeated sentence opening", { phrase: k, locations: list.map(x => ({ paragraph: x.pid, sentence: x.i + 1 })), examples: list.slice(0, 3).map(x => ex(x.s, 120)), classification: parallel ? "legitimate" : "review", explanation: parallel ? (termSubject ? `Sentences open with the same defined or methodological term ('${k} …'); keeping the term exact matters more than varying the opening.` : `Parallel openings ('${k} …') mark a list of formal items; this repetition helps the reader.`) : `${list.length} sentences begin '${k} …', at least three within six sentences of each other.` });
  }
  // 3 rhythmic: runs of four or more sentences of nearly the same length
  for (const p of paras) {
    const ss = sentences(p.text), L = ss.map(s => words(s).length); let run = 1;
    for (let i = 1; i <= L.length; i++) {
      if (i < L.length && Math.abs(L[i] - L[i - 1]) <= Math.max(2, 0.15 * L[i - 1])) { run++; continue; }
      if (run >= 4) add("rhythmic", "uniform sentence length", { locations: [{ paragraph: p.pid, sentences: `${i - run + 1}–${i}` }], examples: ss.slice(i - run, i).map(s => ex(s, 90)), classification: /\b(proposition|assumption|definition|step|h\d)\b/i.test(p.text) ? "legitimate" : "review", explanation: `${run} consecutive sentences of ${L.slice(i - run, i).join(", ")} words. Reported for information only; there is no target length.` });
      run = 1;
    }
  }
  // 4 rhetorical: stock connectives and constructions, by location
  const conn = all.filter(x => CONNECTIVE.test(x.s)), byConn = new Map(); for (const x of conn) { const k = x.s.match(CONNECTIVE)[1]; if (!byConn.has(k)) byConn.set(k, []); byConn.get(k).push(x); }
  for (const [k, list] of byConn) if (list.length >= 3) add("rhetorical", "repeated connective", { phrase: k, locations: list.map(x => ({ paragraph: x.pid, sentence: x.i + 1 })), examples: list.slice(0, 3).map(x => ex(x.s, 100)), classification: ["However", "Therefore", "Thus", "Hence"].includes(k) ? "review" : "unnecessary", explanation: `'${k}' opens ${list.length} sentences. Additive connectives (Moreover, Furthermore, Additionally) rarely carry logic; contrastive and inferential ones may.` });
  for (const p of paras) { const a = AI.check(p.text, { maxFixes: 0 }); for (const [key, label] of [["notBut", "'not X but Y' contrast"], ["triads", "triple list"]]) { const f = a.features?.[key]; if (f && f.value > 0 && f.z > 2) add("rhetorical", label, { locations: [{ paragraph: p.pid }], examples: [ex(p.text, 160)], classification: "review", explanation: `${label} used more often than in the reference corpus (z = ${f.z.toFixed(1)}). Keep it where the contrast or list is real.` }); } }
  // 5 paragraph: the same content stated in two paragraphs
  for (const d of RED.detect(paras.map(p => p.text).join("\n\n")).findings || []) {
    const locs = (d.passages || []).map(x => paras.find(p => p.text.includes(String(x.text).slice(0, 60)))?.pid).filter(Boolean);
    const legit = (d.protected_reasons || d.protected || []).length || /abstract|conclusion|definition|summary/i.test(JSON.stringify(d.protected_reasons || ""));
    add("paragraph", "repeated content", { locations: locs.map(pid => ({ paragraph: pid })), examples: (d.passages || []).map(x => ex(x.text, 140)), classification: legit ? "legitimate" : d.information_loss_risk === "low" ? "unnecessary" : "review", explanation: legit ? `Repeated on purpose (${[].concat(d.protected_reasons || d.protected).join(", ")}).` : `Content similarity ${d.similarity?.content_cosine ?? "–"}; information lost if one is cut: ${d.information_loss_risk}.` });
  }
  // 6 section: formulaic openings and closings repeated across sections
  const secs = new Map(); for (const p of paras) { if (!secs.has(p.section)) secs.set(p.section, []); secs.get(p.section).push(p); }
  const firsts = [...secs.values()].map(l => ({ pid: l[0].pid, s: sentences(l[0].text)[0] || "" })), lasts = [...secs.values()].map(l => { const ss = sentences(l[l.length - 1].text); return { pid: l[l.length - 1].pid, s: ss[ss.length - 1] || "" }; });
  for (const [label, list] of [["section opening", firsts], ["section closing", lasts]]) {
    const pat = list.filter(x => /^(this|the present|in this) (section|chapter|part)\b|\b(this|the) section (has|have) (shown|presented|discussed)|\bthe next section\b/i.test(x.s));
    if (pat.length >= 3) add("section", `formulaic ${label}`, { locations: pat.map(x => ({ paragraph: x.pid })), examples: pat.slice(0, 3).map(x => ex(x.s, 110)), classification: "review", explanation: `${pat.length} sections ${label === "section opening" ? "open" : "close"} by describing the section itself. One signpost helps; the same formula in every section adds length.` });
  }
  // 7 manuscript: long phrases (6+ words) repeated anywhere outside abstract and conclusion
  const longs = new Map(); for (const p of paras) { if (/abstract|conclusion/.test(p.section || "")) continue; const w = words(p.text); for (let i = 0; i + 6 <= w.length; i++) { const k = w.slice(i, i + 6).join(" "); if (!longs.has(k)) longs.set(k, new Set()); longs.get(k).add(p.pid); } }
  const seenL = new Set();
  for (const [k, set] of longs) if (set.size >= 2 && ![...seenL].some(s => s.split(" ").slice(1).join(" ") === k.split(" ").slice(0, 5).join(" "))) { seenL.add(k); const c = classify(k, { terms }); add("manuscript", "repeated six-word passage", { phrase: k, locations: [...set].map(pid => ({ paragraph: pid })), examples: [...set].slice(0, 2).map(pid => ex(paras.find(p => p.pid === pid).text, 120)), classification: c.class, explanation: `The same six words appear in ${set.size} paragraphs (outside the abstract and conclusion). ${c.reason}.` }); }

  const by = (k, v) => F.filter(f => f[k] === v).length;
  return { paragraphs: paras.length, defined_terms: [...terms].slice(0, 50), findings: F,
    summary: Object.fromEntries(["lexical", "syntactic", "rhythmic", "rhetorical", "paragraph", "section", "manuscript"].map(l => [l, { findings: by("level", l), unnecessary: F.filter(f => f.level === l && f.classification === "unnecessary").length, legitimate: F.filter(f => f.level === l && f.classification === "legitimate").length }])),
    note: "Diagnostic only: no variation targets, no score, nothing optimised against AI detectors. 'legitimate' repetition should stay." };
}
export default { audit };
