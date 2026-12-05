// Scientific Integrity Gate (Module 9; INT-01…20). Blocking. Every candidate passage is compared with its original
// and each rule of the table is run and reported (INT-20). Builds on verify_rewrite (through integrity.check) and the
// KnowledgeMap contract (KNW-06). A failed check keeps the original; new content becomes a proposal; where rules
// cannot establish equivalence the candidate goes to independent review (INT-18). Passing the gate is never
// described as proof of equivalent meaning (INT-19).
import I from "./integrity.js";
import KN from "./knowledge.js";
import SM from "./semantic.js";

const STOP = new Set("the a an of to in on at by for with from and or but as that which who is are was were be been has have had it its this these those their our we i not no".split(" "));
const content = s => (s.toLowerCase().match(/\p{L}[\p{L}-]{2,}/gu) || []).filter(w => !STOP.has(w));
const CITE = /\(([^()]*\b(?:19|20)\d{2}[a-z]?)[^()]*\)|\b(\p{Lu}[\p{L}'’-]+(?:\s+et al\.)?(?:\s+(?:and|&)\s+\p{Lu}[\p{L}'’-]+)?)\s+\((?:19|20)\d{2}[a-z]?\)/gu;
const stem = w => w.replace(/is(e|ed|es|ing|ation|ations)$/, "iz$1").replace(/ys(e|ed|es|ing)$/, "yz$1").replace(/our(s?)$/, "or$1").replace(/elling$/, "eling").replace(/elled$/, "eled");
/** number → the noun phrase after it and the word before it (value bound to its variable). */
function bindings(t) {
  const clean = String(t).replace(CITE, s => " ".repeat(s.length)), out = [];
  for (const m of clean.matchAll(/(?<![\p{L}\d.])([−-]?\d+(?:[.,]\d+)*)\s?(%|percent|pp|EUR|USD|€|\$|£)?/gu)) {
    // the nearest content word on each side, spelling-normalised, so routine copyedits keep the binding
    const after = (clean.slice(m.index + m[0].length, m.index + m[0].length + 40).toLowerCase().match(/\p{L}[\p{L}-]+/gu) || []).filter(w => !STOP.has(w)).slice(0, 1).map(stem).join(" ");
    const before = (clean.slice(Math.max(0, m.index - 50), m.index).toLowerCase().match(/\p{L}[\p{L}-]+/gu) || []).filter(w => !STOP.has(w)).slice(-1).map(stem).join(" ");
    out.push(`${m[1].replace("−", "-")}${m[2] || ""}@${before}|${after}`);
  }
  return out.sort();
}
const ops = t => (String(t).match(/[−+≤≥×÷±<>=]|(?<=\s)-(?=\s)/g) || []).join("");
const sentencesOf = t => KN.sentencesWithOffsets(String(t)).map(s => s.text);
function citationClaims(t) { const out = []; for (const s of sentencesOf(t)) for (const m of s.matchAll(CITE)) out.push({ cite: (m[1] || m[2]).replace(/\s+/g, " ").trim(), words: content(s.replace(CITE, " ")) }); return out; }
// the set of classes: splitting one sentence into several of the same class is not a reclassification
const classesOf = t => [...new Set(KN.extract(String(t)).items.map(i => i.class))].sort();

/**
 * opts: { protected_terms, coauthored, private_tokens, contract_items: [{ original_text }], argument_order: bool,
 *         translation_source }
 */
export function gate(original, candidate, opts = {}) {
  const o = String(original), r = String(candidate), base = I.check(o, r, opts), checks = [], add = (id, name, result, detail = "") => checks.push({ id, check: name, result, detail });
  const fail = re => base.failures.filter(f => re.test(f.type));
  const res = (arr, det) => arr.length ? ["fail", arr.map(f => f.type + (f.detail ? ": " + f.detail : "")).join("; ")] : ["pass", det || ""];
  if (o === r) { ["INT-01", "INT-02", "INT-03", "INT-04", "INT-05", "INT-06", "INT-07", "INT-08", "INT-09", "INT-10", "INT-11", "INT-12", "INT-13", "INT-14", "INT-15", "INT-16", "INT-17"].forEach(id => add(id, "unchanged text", "pass")); return { decision: "accept", unchanged: true, checks, failures: [], proposals: [], review_required: false }; }
  // INT-01 numbers bound to the same variables (a swap fails even if the multiset of numbers is equal)
  const bo = bindings(o), br = bindings(r), numF = fail(/numbers|Numbers/);
  add("INT-01", "numbers and statistics bound to the same variables", numF.length ? "fail" : JSON.stringify(bo) !== JSON.stringify(br) ? "fail" : "pass", numF.length ? numF.map(f => f.detail).join("; ") : JSON.stringify(bo) !== JSON.stringify(br) ? "a value is attached to a different variable" : "");
  add("INT-02", "signs and operators", ops(o) === ops(r) ? "pass" : "fail", ops(o) === ops(r) ? "" : `${ops(o) || "none"} → ${ops(r) || "none"}`);
  add("INT-03", "units and currencies with their quantities", ...res(fail(/numbers or units/)));
  add("INT-04", "dates and periods", ...res(fail(/dates/)));
  const eqs = (o.match(/(?:\$[^$]+\$|\\\([^)]*\\\)|\b[A-Z]\([\w, ]+\)\s*=\s*[^.;]+|\b[A-Za-z]\w*\s*[=≤≥≈]\s*[-−]?[\w.(),^ +*/−-]+)/g) || []).map(e => e.replace(/\s+\p{Ll}{2,}(?![\w(])[\s\S]*$/u, "").trim()).filter(Boolean), lostEq = eqs.filter(e => !r.includes(e));
  add("INT-05", "equations and variable definitions byte-identical", lostEq.length ? "fail" : "pass", lostEq.join("; "));
  const den = t => (t.match(/\b\d+(?:[.,]\d+)?\s+(?:of|out of)\s+(?:the\s+)?\d+(?:[.,]\d+)?\b|\bn\s*=\s*\d+/gi) || []).join("|");
  add("INT-06", "sample sizes and denominators", den(o) === den(r) ? "pass" : "fail", den(o) === den(r) ? "" : `${den(o)} → ${den(r)}`);
  add("INT-07", "named entities", ...res(fail(/named entity|New name/)));
  // INT-08 citation attached to the same claim
  const co = citationClaims(o), cr = citationClaims(r), moved = co.filter(c => { const m = cr.find(x => x.cite === c.cite); if (!m) return false; const sh = c.words.filter(w => m.words.includes(w)).length; return c.words.length && m.words.length && Math.max(sh / c.words.length, sh / m.words.length) < 0.5; });
  const citeF = fail(/[Cc]itation/);
  add("INT-08", "citations with the same claims", citeF.length ? "fail" : moved.length ? "review" : base.proposals.some(p => p.type === "new citation") ? "proposal" : "pass", citeF.length ? citeF.map(f => f.detail).join("; ") : moved.length ? "moved to another claim: " + moved.map(m => m.cite).join("; ") : "");
  add("INT-09", "protected terms exact", ...res(fail(/[Pp]rotected term/)));
  // a class change caused only by a newly added citation is part of that proposal, not a silent reclassification
  const oldCites = new Set(citationClaims(o).map(c => c.cite)), rNoNew = r.replace(CITE, (m, a, b) => oldCites.has((a || b || "").replace(/\s+/g, " ").trim()) ? m : "").replace(/\s+([.,;])/g, "$1");
  const ca = classesOf(o), cb = classesOf(r), cbo = classesOf(rNoNew), same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  add("INT-10", "evidence classes", same(ca, cb) ? "pass" : same(ca, cbo) ? "proposal" : "fail", same(ca, cb) ? "" : `${ca.join(",")} → ${cb.join(",")}${same(ca, cbo) ? " (only through the new citation)" : ""}`);
  const hyp = t => sentencesOf(t).filter(s => /^\s*\(?[HP]\d+[a-z]?\)?[:.]/.test(s) || /\bProposition\s+\d+\b/.test(s)), hLost = hyp(o).filter(h => !r.includes(h));
  add("INT-11", "hypotheses and propositions (prediction and refutation condition)", hLost.length ? "fail" : "pass", hLost.length ? "hypothesis or proposition wording changed" : "");
  add("INT-12", "negation", ...res(fail(/negation/)));
  const cs = SM.claimStrength({ original: o, revised: r }), hedgeF = fail(/hedge|claim strengthened/);
  // scope: a universal quantifier added, or a sample/study qualifier removed, widens the claim
  const univ = t => (t.match(/\b(all|every|always|never|universally|in general|any firm|any market)\b/gi) || []).length, qual = t => (t.match(/\bin (?:the|our|this|these) (?:sample|samples|survey|study|data|dataset|setting|context|cases?)\b|\bin the markets studied\b|\bamong (?:the|these) (?:respondents|firms studied)\b/gi) || []).length;
  const widened = univ(r) > univ(o) || qual(r) < qual(o);
  add("INT-13", "claim strength, modality and scope", hedgeF.length || cs.change !== "same" || widened ? "fail" : "pass", hedgeF.length ? hedgeF.map(f => f.type).join("; ") : cs.change !== "same" ? "claim made " + cs.change : widened ? "scope widened (universal wording added or a sample qualifier removed)" : "");
  add("INT-14", "causal wording", ...res(fail(/[Cc]ausal|association stated as causation/)));
  const lim = t => sentencesOf(t).filter(s => /\blimitation|\bcannot\b|\bdoes not (allow|show|establish)\b|\bwe do not\b|\bis limited to\b|\bdescriptive only\b/i.test(s)), lo = lim(o), lr = lim(r);
  add("INT-15", "limitations not removed or weakened", lr.length < lo.length ? "fail" : "pass", lr.length < lo.length ? `${lo.length} → ${lr.length} limitation sentence(s)` : "");
  add("INT-16", "authorship arrangement (plural voice in co-authored work)", ...res(fail(/co-authorship/)));
  if (opts.translation_source) { const tor = I.translationOrder(opts.translation_source, r); add("INT-17", "argument order", tor.pass ? "pass" : "fail", tor.problems.map(p => p.type).join("; ")); }
  else if (opts.argument_order) { const so = content(o).filter(w => content(r).includes(w)), sr = content(r).filter(w => content(o).includes(w)); add("INT-17", "argument order", so.join(" ") === sr.join(" ") ? "pass" : "review", so.join(" ") === sr.join(" ") ? "" : "the order of shared terms changed"); }
  else add("INT-17", "argument order", "not_applicable", "no required order for this passage");
  // KNW-06: approved KnowledgeMap items in this passage must survive unchanged
  // An item survives verbatim, or as one or more candidate sentences (a split) of the same class and strength that
  // together carry all its citations, numbers and equations and at least 70% of its content words.
  const rItems = (opts.contract_items || []).length ? KN.extract(r).items : [], uniq = a => [...new Set(a)].sort();
  const survives = it => {
    if (r.includes(it.original_text)) return true;
    const iw = new Set(content(it.original_text)), num = n => `${n.value}|${n.unit || ""}`, uniq = a => [...new Set(a)].sort(), same = (x, y) => JSON.stringify(uniq(x)) === JSON.stringify(uniq(y));
    // candidate sentences drawn mostly from this item (a split may give its parts different classes)
    const parts = rItems.filter(x => { const w = content(x.original_text); return w.length && w.filter(z => iw.has(z)).length / w.length >= 0.6; });
    if (!parts.some(x => x.class === it.class && x.evidence_strength === it.evidence_strength)) return false;
    if (!same(parts.flatMap(x => x.citations), it.citations) || !same(parts.flatMap(x => x.numbers.map(num)), it.numbers.map(num)) || !same(parts.flatMap(x => x.equations), it.equations)) return false;
    const v = new Set(parts.flatMap(x => content(x.original_text))), w = [...iw];
    return w.length > 0 && w.filter(z => v.has(z)).length / w.length >= 0.7;
  };
  const lostItems = (opts.contract_items || []).filter(it => o.includes(it.original_text) && !survives(it));
  add("KNW-06", "protected KnowledgeMap items", lostItems.length ? "fail" : "pass", lostItems.map(i => i.item_id).join(", "));
  add("PRV-03", "no private profile detail introduced", ...res(fail(/private/)));
  // a sentence split that adds no new content words is not a new claim
  const ow = new Set(content(o)), newWords = content(r).filter(w => !ow.has(w));
  const proposals = base.proposals.filter(p => !(/^added sentence/.test(p.type) && newWords.length === 0));
  const failures = checks.filter(c => c.result === "fail"), reviews = checks.filter(c => c.result === "review");
  const decision = failures.length ? "keep_original" : proposals.length ? "proposal" : reviews.length ? "review" : "accept";
  return { decision, checks, failures, proposals, review_required: decision === "review" || decision === "accept", note: "Rules check textual invariants; passing them does not prove the meaning is the same (INT-19). Accepted candidates still need independent review where the paragraph is RECONSTRUCT or REVIEW." };
}
export default { gate };
