// author_voice_review: per-paragraph notes on how a text fits the author's profile. Suggestions only; nothing is
// changed. A fidelity note is an estimate against the profile, not proof of who wrote the text.
import { parseText } from "../text/parse.js";
import C from "./context.js";
import EV from "../evidence.js";

// Paragraph decisions (KACE): KEEP sound text, CLEAN small issues, RECONSTRUCT unclear reasoning, REVIEW evidence or
// interpretation, LOCK protected content. Good paragraphs are left alone; locked ones are never edited automatically.
export const DECISIONS = ["KEEP", "CLEAN", "RECONSTRUCT", "REVIEW", "LOCK"];
function decide(p, sents, notes) {
  const t = p.text, why = [];
  if (/(?:^|\s)[\p{L}][\w()]*\s*[=≤≥<>≈]\s*[-−]?[\w.(]|\$[^$]+\$|\\\(|∑|∂/u.test(t)) why.push("equation");
  if (/[“"][^”"]{80,}[”"]/.test(t)) why.push("quotation");
  if (/\b(is|are) defined as\b|\b(I|we) define\b|\bhereafter\b|\bdenotes?\b/i.test(t)) why.push("definition");
  if ((t.match(/\d+\.\d+/g) || []).length >= 4) why.push("numerical results");
  if (why.length) return { decision: "LOCK", why };
  const cited = /\((?:[^()]*\b(?:19|20)\d{2})[^()]*\)|\b\p{Lu}[\p{L}'’-]+(?: et al\.)? \((?:19|20)\d{2}/u.test(t);
  const audit = EV.claimAudit(t);
  if (audit.flagged) why.push(...audit.findings.slice(0, 3).map(f => "claim: " + (f.label || f.rule || f.type)));
  if (!cited && /\b(causes?|leads? to|drives?|results? in|determines?)\b/i.test(t)) why.push("causal claim without a citation");
  if (why.length) return { decision: "REVIEW", why };
  const chain = sents.find(s => (s.text.match(/\b(?:19|20)\d{2}[a-z]?\)/g) || []).length >= 3 && (s.text.match(/;/g) || []).length >= 2);
  if (chain) why.push("several mechanisms compressed into one chain of citations");
  const long = sents.filter(s => s.text.split(/\s+/).length > 45).length; if (long) why.push(`${long} sentence(s) over 45 words`);
  if (notes.length >= 3) why.push(`${notes.length} style notes`);
  if (why.length) return { decision: "RECONSTRUCT", why };
  if (notes.length) return { decision: "CLEAN", why: notes.map(n => n.type) };
  return { decision: "KEEP", why: [] };
}

const STOCK_OPENERS = ["moreover", "furthermore", "additionally", "importantly", "crucially", "notably", "overall", "in conclusion", "it is important to note", "it is worth noting", "in today's world"];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Spelling and hyphenation variants of a protected term (WB-EMS, WB EMS, wb-ems ...). */
const variantRe = t => new RegExp("\\b" + esc(t).replace(/-|\s+/g, "[-\\s]?") + "\\b", "gi");

export function review({ text, author_id, genre = "academic", language = "en", section, paper_id, coauthored, task = "review", instructions, journal_rules, protected_terms = [], noProfile = false }) {
  const ctx = noProfile ? { author_id: null, profile_version: null, baseline: null, effective_rules: [], protected_terms: [] } : C.select({ author_id, task, genre, language, section, paper_id, instructions, journal_rules });
  const doc = parseText(String(text)), base = ctx.baseline;
  const rules = ctx.effective_rules, avoid = rules.filter(r => r.check?.type === "avoid");
  const personRule = rules.find(r => r.key === "person");
  const terms = [...new Set([...ctx.protected_terms, ...protected_terms])];
  const band = base ? [base.sentence_length.p10, base.sentence_length.p90] : null;
  const paras = doc.paragraphs.filter(p => !p.isHeading && !p.isRef && !p.isTable && p.text.split(/\s+/).length >= 8);
  const out = paras.map((p, i) => {
    const notes = [], sents = doc.sentences.filter(s => s.start >= p.start && s.end <= p.end), lens = sents.map(s => s.text.split(/\s+/).length);
    if (band) { const outside = lens.filter(n => n < band[0] || n > band[1]).length; if (lens.length >= 3 && outside / lens.length > 0.4) notes.push({ type: "sentence length", note: `${outside} of ${lens.length} sentences fall outside your usual range (${band[0]}–${band[1]} words).` }); }
    else { const long = lens.filter(n => n > 40).length; if (long) notes.push({ type: "sentence length", note: `${long} sentence(s) over 40 words; no calibrated baseline yet.` }); }
    if (lens.length >= 4 && new Set(lens.map(n => Math.round(n / 4))).size === 1) notes.push({ type: "rhythm", note: "All sentences have about the same length." });
    for (const s of sents) { const o = s.text.toLowerCase(); const hit = STOCK_OPENERS.find(w => o.startsWith(w)); if (hit) notes.push({ type: "opener", note: `Stock opener "${s.text.split(/[ ,]/)[0]}".`, sentence: s.text.slice(0, 120) }); }
    for (const r of avoid) { const m = p.text.match(new RegExp(r.check.pattern, "i")); if (m) notes.push({ type: "avoided phrase", note: `"${m[0]}" is on your list of words to avoid.`, rule: r.value, level: r.level }); }
    const we = /\b(we|our|us)\b/i.test(p.text), I = /\b(I|my|me)\b/.test(p.text);
    if (coauthored && I) notes.push({ type: "person", note: "Co-authored document: use 'we', not 'I'." });
    else if (!coauthored && personRule?.check?.person === "I" && we && genre === "academic") notes.push({ type: "person", note: "Your profile uses 'I' for your own decisions in single-authored work.", level: personRule.level });
    for (const t of terms) { const forms = [...new Set((p.text.match(variantRe(t)) || []))].filter(f => f !== t); if (forms.length) notes.push({ type: "terminology", note: `"${forms.join('", "')}" differs from the fixed term "${t}".` }); }
    const d = decide(p, sents, notes);
    return { paragraph: i + 1, section: p.section, decision: d.decision, decision_reasons: d.why, text: p.text, words: p.text.split(/\s+/).length, notes, fits_profile: notes.length === 0 };
  });
  const flagged = out.filter(p => p.notes.length).length;
  const decisions = Object.fromEntries(DECISIONS.map(d => [d, out.filter(p => p.decision === d).length]));
  return { kind: "author_voice_review", decisions, author_id: ctx.author_id, profile_version: ctx.profile_version, genre, language, baseline: base ? "calibrated" : "none", paragraphs: out.length, paragraphs_with_notes: flagged, results: out,
    note: "Suggestions only. A fit with the profile is an estimate against the profile's rules and baseline; it is not proof of authorship." };
}
export default { review, DECISIONS };
