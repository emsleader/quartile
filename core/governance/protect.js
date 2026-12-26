// protected_content_lock and semantic_regression.
// Protected content: disclosures (whole paragraph), equations, quotations, citations, table and figure references and
// captions, and scientific qualifications (hedges, conditions, limitations, necessity and sufficiency). A candidate
// must keep every protected span of the original verbatim, and every qualifying word at least as often.
// Semantic regression runs the integrity gate and reports, per category, whether a change was detected. It never
// reports equivalence: "no regression detected" means the deterministic checks found nothing, not that the meaning is
// the same. When a category cannot be established, the original is kept and a scientific review is required.
import GT from "../author/gate.js";
import SEM from "../author/semantic.js";

export const DISCLOSURE = /\b(generative (AI|artificial intelligence)|large language models?|language models?|ChatGPT|AI[- ](assisted|based) (tools?|writing|editing)|use of (AI|artificial intelligence)|writing (support|assistance)|language editing|conflicts? of interest|competing interests?|declarations? of interest|funding|funded by|ethic(s|al) (approval|committee|statement)|informed consent|data availability|author(s'|ship)? contributions?|CRediT|acknowledg(e)?ments?)\b/i;
const CITE = /\([^()]*\b(?:19|20)\d{2}[a-z]?[^()]*\)|\b[A-Z][\p{L}'’-]+(?:\s+(?:et al\.|and|&)\s*(?:[A-Z][\p{L}'’-]+)?)?\s+\((?:19|20)\d{2}[a-z]?\)/gu;
const EQUATION = /⟨EQ⟩|\$[^$]+\$|\\\([^)]*\\\)|(?:^|\s)(?:[A-Za-zα-ωΑ-Ω][\w′']*(?:\([^)]{0,20}\))?\s*(?:=|≤|≥|<|>|≠)\s*[^.;,]{1,80}?)(?=[.;,](?:\s|$)|$)/gmu;
const QUOTE = /[“"]([^”"]{12,400})[”"]/g;
const TABFIG = /\b(?:Table|Figure|Fig\.|Appendix|Equation|Eq\.)\s*[A-Z]?\d+[a-z]?\b/g;
export const QUALIFIERS = ["may", "might", "could", "can", "suggests?", "suggesting", "appears?", "likely", "unlikely", "possibly", "potentially", "approximately", "about", "roughly", "only", "if", "unless", "provided", "under", "assum\\w*", "conditional\\w*", "necessary", "sufficient", "iff", "partly", "partially", "tentative\\w*", "limitations?", "cannot", "not", "no", "some", "in (?:our|the|this) sample"];
const QRX = new RegExp(`\\b(${QUALIFIERS.join("|")})\\b`, "gi");

export function protectedSpans(text) {
  const t = String(text), spans = [];
  if (DISCLOSURE.test(t)) spans.push({ kind: "disclosure", text: t, whole: true });
  for (const m of t.matchAll(EQUATION)) spans.push({ kind: "equation", text: m[0].trim() });
  for (const m of t.matchAll(QUOTE)) spans.push({ kind: "quotation", text: m[1] });
  for (const m of t.matchAll(CITE)) spans.push({ kind: "citation", text: m[0] });
  for (const m of t.matchAll(TABFIG)) spans.push({ kind: "table_or_figure", text: m[0] });
  if (/^\s*(Table|Figure|Fig\.)\s*\d+[.:]/.test(t)) spans.push({ kind: "caption", text: t, whole: true });
  return spans;
}
const qualCounts = t => { const c = {}; for (const m of String(t).matchAll(QRX)) { const k = m[1].toLowerCase(); c[k] = (c[k] || 0) + 1; } return c; };

/** Every protected span kept verbatim, whole-paragraph locks untouched, qualifiers not removed. */
export function lockCheck(original, candidate) {
  const spans = protectedSpans(original), violations = [];
  for (const s of spans) {
    if (s.whole) { if (candidate !== original) violations.push({ kind: s.kind, detail: `the whole paragraph is protected (${s.kind}) and was changed` }); continue; }
    if (!candidate.includes(s.text)) violations.push({ kind: s.kind, detail: `'${s.text.slice(0, 80)}' changed or removed` });
  }
  const qo = qualCounts(original), qc = qualCounts(candidate);
  for (const [k, n] of Object.entries(qo)) if ((qc[k] || 0) < n) violations.push({ kind: "qualification", detail: `'${k}' appears ${n}× in the original and ${qc[k] || 0}× in the candidate` });
  return { pass: !violations.length, protected: spans.map(s => ({ kind: s.kind, text: s.whole ? "(whole paragraph)" : s.text.slice(0, 120) })), violations };
}

const CATS = {
  definitions: ["INT-09", "KNW-06"], mathematical_assumptions: ["INT-11"], equations_and_symbols: ["INT-05", "INT-02"], numerical_values: ["INT-01", "INT-03", "INT-04", "INT-06"],
  citations: ["INT-07", "INT-08"], causal_language: ["INT-14"], statistical_interpretation: ["INT-12"], uncertainty_and_scope: ["INT-13"], research_limitations: ["INT-15"],
};
const ASSUME = /\b(assum\w+|suppose|under (the )?(condition|assumption)s?|given that|provided that)\b[^.,;]*/gi;
const NECSUF = /\b(if and only if|iff|only if|necessary|sufficient|necessarily|implies|whenever)\b/gi;

/** Regression across the listed categories. Returns per-category results and a decision; never claims equivalence. */
export function regression(original, candidate, opts = {}) {
  const g = GT.gate(original, candidate, opts), byId = Object.fromEntries(g.checks.map(c => [c.id, c]));
  const out = {};
  for (const [cat, ids] of Object.entries(CATS)) {
    const rs = ids.map(i => byId[i]).filter(Boolean), fail = rs.filter(r => r.result === "fail"), rev = rs.filter(r => r.result === "review");
    out[cat] = fail.length ? { result: "regression", detail: fail.map(r => `${r.id}: ${r.detail}`).join("; ") } : rev.length ? { result: "not_established", detail: rev.map(r => `${r.id}: ${r.detail}`).join("; ") } : rs.every(r => r.result === "not_applicable") ? { result: "not_applicable" } : { result: "no_change_detected" };
  }
  // assumptions and necessary/sufficient conditions: the wording that carries them must survive
  const ao = (original.match(ASSUME) || []).map(s => s.trim()), lostA = ao.filter(s => !candidate.includes(s));
  if (lostA.length) out.mathematical_assumptions = { result: "regression", detail: `assumption wording changed: ${lostA.map(s => `'${s.slice(0, 60)}'`).join(", ")}` };
  const no = (original.match(NECSUF) || []).map(s => s.toLowerCase()), nc = (candidate.match(NECSUF) || []).map(s => s.toLowerCase());
  out.necessary_and_sufficient_conditions = no.length ? (JSON.stringify(no.sort()) === JSON.stringify(nc.sort()) ? { result: "no_change_detected" } : { result: "regression", detail: `condition words ${no.join(", ")} → ${nc.join(", ") || "none"}` }) : { result: "not_applicable" };
  const cs = SEM.claimStrength(original, candidate);
  if (cs.change && cs.change !== "same") out.uncertainty_and_scope = { result: "regression", detail: `claim made ${cs.change}` };
  const lock = lockCheck(original, candidate);
  const regressions = Object.entries(out).filter(([, v]) => v.result === "regression").map(([k]) => k), unknown = Object.entries(out).filter(([, v]) => v.result === "not_established").map(([k]) => k);
  const decision = !lock.pass || regressions.length || g.decision === "keep_original" ? "keep_original" : unknown.length || g.decision === "review" ? "scientific_review_required" : g.decision === "proposal" ? "scientific_review_required" : "no_regression_detected";
  return { decision, categories: out, protected_content: lock, gate_decision: g.decision, proposals: g.proposals,
    note: "Deterministic checks only. 'no_regression_detected' does not establish that the meaning is the same; a person decides." };
}
export default { protectedSpans, lockCheck, regression, DISCLOSURE, QUALIFIERS };
