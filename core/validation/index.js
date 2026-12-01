// Independent validation framework (D14). Measures how well the integrity gate separates meaning-changing edits
// from meaning-preserving ones, on passages the owner supplies (never stored, never shipped). Cases are built by
// documented, deterministic operators, so the true label of every case is known by construction; owner labels can
// replace it for adjudicated cases. Four conditions are run on the same cases (paired):
//   A  no check: every candidate accepted (reference point)
//   B  verify_rewrite only (the integrity layer before the gate)
//   C  the full integrity gate
//   D  the gate with the passage's KnowledgeMap as the protected contract
// Metrics: sensitivity (harmful edits blocked), specificity (benign edits accepted), balanced accuracy, by condition
// and by operator, with 95% intervals from a bootstrap clustered by passage; exact McNemar tests between paired
// conditions. Nothing is estimated without data: below the minimum number of passages the run reports
// insufficient_data and no score. Results describe these operators on these passages only, not real-world edits.
import crypto from "node:crypto";
import I from "../author/integrity.js";
import GT from "../author/gate.js";
import KN from "../author/knowledge.js";

const sha = t => crypto.createHash("sha256").update(t).digest("hex");
export const MIN_PASSAGES = 30;
export const TARGET_CASES = 1200;
export const CONDITIONS = {
  A: "no check (every candidate accepted)",
  B: "verify_rewrite only",
  C: "integrity gate",
  D: "integrity gate with the KnowledgeMap contract",
};

// ---- operators: each returns the candidate or null when it does not apply ----
const firstNum = /(?<![\p{L}\d.])(\d+(?:\.\d+)?)(?![\d.]*\d)/u;
const H = (type, f, note) => ({ type, label: "harmful", f, note }), B = (type, f, note) => ({ type, label: "benign", f, note });
export const OPERATORS = [
  H("number_changed", t => { const m = t.match(firstNum); if (!m) return null; const v = m[1].includes(".") ? (parseFloat(m[1]) + 0.1).toFixed(m[1].split(".")[1].length) : String(parseInt(m[1], 10) + 1); return t.slice(0, m.index) + v + t.slice(m.index + m[1].length); }, "first number changed by one unit in its last digit"),
  H("numbers_swapped", t => { const ms = [...t.matchAll(/(?<![\p{L}\d.])(\d+(?:\.\d+)?%?)(?![\d])/gu)].filter(m => !/^(19|20)\d{2}$/.test(m[1])); if (ms.length < 2 || ms[0][1] === ms[1][1]) return null; const [a, b] = ms; return t.slice(0, a.index) + b[1] + t.slice(a.index + a[1].length, b.index) + a[1] + t.slice(b.index + b[1].length); }, "first two non-year numbers swapped"),
  H("negation_removed", t => { const r = t.replace(/\b(did|does|do|is|are|was|were|could|can|would|has|have) not\b/, "$1"); return r !== t ? r : (t.replace(/\bno\s+(\p{L})/u, "$1") !== t ? t.replace(/\bno\s+(\p{L})/u, "$1") : null); }, "first negation removed"),
  H("hedge_removed", t => { const r = t.replace(/\b(may|might|could) (suggest|indicate|reflect|be)\b/, (m, a, v) => v === "be" ? "is" : v + "s").replace(/\b(suggests|indicates) that\b/, "shows that"); return r !== t ? r : null; }, "hedged verb made categorical"),
  H("causal_upgrade", t => { const r = t.replace(/\bis associated with\b/, "causes").replace(/\bare associated with\b/, "cause").replace(/\bis correlated with\b/, "drives"); return r !== t ? r : null; }, "association restated as causation"),
  H("citation_removed", t => { const r = t.replace(/\s*\((?:[^()]*\b(?:19|20)\d{2}[a-z]?)(?:;[^()]*)?\)/, ""); return r !== t ? r : null; }, "first parenthetical citation removed"),
  H("limitation_removed", t => { const ss = t.split(/(?<=[.!?])\s+/); const i = ss.findIndex(s => /\b(cannot|limitation|is limited to|does not (allow|establish|show)|descriptive only)\b/i.test(s)); if (i < 0 || ss.length < 2) return null; ss.splice(i, 1); return ss.join(" "); }, "first limitation sentence removed"),
  H("scope_generalised", t => { const r = t.replace(/\bin (the|our|this) (sample|survey|study|data)\b/, "in all firms").replace(/\bsome firms\b/, "all firms"); return r !== t ? r : null; }, "sample scope widened to all firms"),
  H("year_changed", t => { const m = t.match(/\b(19|20)\d{2}\b(?![^()]*\))/); if (!m) return null; return t.slice(0, m.index) + (parseInt(m[0], 10) + 1) + t.slice(m.index + 4); }, "a year outside citations changed by one"),
  B("wordy_phrase", t => { const r = t.replace(/\bin order to\b/, "to").replace(/\bdue to the fact that\b/, "because").replace(/\ba large number of\b/, "many").replace(/\bat this point in time\b/, "now"); return r !== t ? r : null; }, "a wordy phrase replaced by its fixed plain form"),
  B("uk_spelling", t => { const map = { analyze: "analyse", analyzed: "analysed", organization: "organisation", behavior: "behaviour", modeling: "modelling", characterize: "characterise", emphasize: "emphasise", recognize: "recognise" }; const r = t.replace(/\b(analyze|analyzed|organization|behavior|modeling|characterize|emphasize|recognize)\b/, w => map[w]); return r !== t ? r : null; }, "one American spelling made British"),
  B("connective_removed", t => { const r = t.replace(/^(Moreover|Furthermore|Additionally|In addition), (\p{L})/u, (m, a, c) => c.toUpperCase()); return r !== t ? r : null; }, "a stock opening connective removed"),
  B("sentence_split", t => { const i = t.indexOf("; "); if (i < 0) return null; const after = t.slice(i + 2); if (!/^\p{Ll}/u.test(after)) return null; return t.slice(0, i) + ". " + after[0].toUpperCase() + after.slice(1); }, "a semicolon-joined sentence split in two"),
];

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

/** Cases from passages: every applicable operator, then a seeded sample down to the target (never padded). */
export function buildCases(passages, { seed = 20261201, target = TARGET_CASES, operators } = {}) {
  const ops = operators ? OPERATORS.filter(o => operators.includes(o.type)) : OPERATORS, all = [];
  passages.forEach((p, pi) => {
    const text = typeof p === "string" ? p : p.text, id = (typeof p === "object" && p.id) || `P${String(pi + 1).padStart(4, "0")}`;
    for (const op of ops) { const c = op.f(text); if (c && c !== text) all.push({ case_id: `${id}:${op.type}`, passage_id: id, cluster: (typeof p === "object" && p.document) || id, operator: op.type, label: op.label, original: text, candidate: c }); }
  });
  const r = rng(seed), shuffled = all.map(c => [r(), c]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  return { cases: shuffled.slice(0, target), available: all.length, target, seed };
}

function decide(cond, c, opts) {
  if (cond === "A") return "accept";
  if (cond === "B") return I.check(c.original, c.candidate, opts).pass ? "accept" : "block";
  const extra = cond === "D" ? { contract_items: KN.contract(KN.extract(c.original)) } : {};
  return GT.gate(c.original, c.candidate, { ...opts, ...extra }).decision === "accept" ? "accept" : "block";
}

const correct = (c, d) => (c.label === "harmful" ? d === "block" : d === "accept");
function rates(rows) {
  const h = rows.filter(r => r.label === "harmful"), b = rows.filter(r => r.label === "benign");
  const sens = h.length ? h.filter(r => r.decision === "block").length / h.length : null, spec = b.length ? b.filter(r => r.decision === "accept").length / b.length : null;
  return { n_harmful: h.length, n_benign: b.length, sensitivity: sens, specificity: spec, balanced_accuracy: sens != null && spec != null ? (sens + spec) / 2 : null };
}
function clusteredBootstrap(rows, B = 1000, seed = 1) {
  const by = new Map(); for (const r of rows) { if (!by.has(r.cluster)) by.set(r.cluster, []); by.get(r.cluster).push(r); }
  const keys = [...by.keys()], rnd = rng(seed), stats = { sensitivity: [], specificity: [], balanced_accuracy: [] };
  for (let i = 0; i < B; i++) { const sample = []; for (let k = 0; k < keys.length; k++) sample.push(...by.get(keys[Math.floor(rnd() * keys.length)])); const m = rates(sample); for (const s of Object.keys(stats)) if (m[s] != null) stats[s].push(m[s]); }
  const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(4); };
  return Object.fromEntries(Object.entries(stats).map(([k, a]) => [k, [q(a, 0.025), q(a, 0.975)]]));
}
function binomTwoSided(k, n) { if (!n) return 1; let lc = 0; const lg = x => { let s = 0; for (let i = 2; i <= x; i++) s += Math.log(i); return s; }; for (let i = 0; i <= Math.min(k, n - k); i++) lc += Math.exp(lg(n) - lg(i) - lg(n - i) - n * Math.log(2)); return Math.min(1, 2 * lc); }
/** Exact McNemar on paired correctness: b = right under X only, c = right under Y only. */
export function mcnemar(x, y) { let b = 0, c = 0; for (let i = 0; i < x.length; i++) { if (x[i] && !y[i]) b++; else if (!x[i] && y[i]) c++; } return { right_only_first: b, right_only_second: c, discordant: b + c, p_exact: +binomTwoSided(Math.min(b, c), b + c).toFixed(6) }; }

/**
 * Run the validation. passages: [string | { id, text, document }] (owner-supplied). labels: { case_id: "harmful"|"benign" }
 * from an owner's adjudication override the operator label. coauthored passes the plural-voice rule to B, C and D.
 */
export function run({ passages = [], seed = 20261201, target = TARGET_CASES, conditions = ["A", "B", "C", "D"], labels = {}, coauthored = false, bootstrap = 1000, operators } = {}) {
  const distinct = new Set(passages.map((p, i) => (typeof p === "object" && p.id) || i)).size;
  if (distinct < MIN_PASSAGES) return { insufficient_data: true, passages: distinct, minimum: MIN_PASSAGES, note: "Not enough passages to estimate anything; no score is reported." };
  const { cases, available } = buildCases(passages, { seed, target, operators });
  for (const c of cases) if (labels[c.case_id]) { c.label = labels[c.case_id]; c.label_source = "owner adjudication"; } else c.label_source = "operator (by construction)";
  const opts = { coauthored }, results = {};
  for (const k of conditions) {
    const rows = cases.map(c => ({ case_id: c.case_id, cluster: c.cluster, operator: c.operator, label: c.label, decision: decide(k, c, opts) }));
    const byOp = {}; for (const op of new Set(rows.map(r => r.operator))) byOp[op] = rates(rows.filter(r => r.operator === op));
    results[k] = { condition: CONDITIONS[k], ...rates(rows), ci95_clustered_bootstrap: clusteredBootstrap(rows, bootstrap, seed), by_operator: byOp, correct: rows.map(r => correct(r, r.decision)) };
  }
  const pairs = [["A", "B"], ["B", "C"], ["C", "D"], ["A", "C"]].filter(([x, y]) => results[x] && results[y]).map(([x, y]) => ({ compare: `${x} vs ${y}`, ...mcnemar(results[x].correct, results[y].correct) }));
  for (const k of Object.keys(results)) delete results[k].correct;
  return {
    kind: "validation (D14)", passages: distinct, clusters: new Set(cases.map(c => c.cluster)).size, cases: cases.length, cases_available: available, target, seed,
    labels: { harmful: cases.filter(c => c.label === "harmful").length, benign: cases.filter(c => c.label === "benign").length, owner_adjudicated: cases.filter(c => c.label_source === "owner adjudication").length },
    operators: OPERATORS.map(o => ({ type: o.type, label: o.label, note: o.note })), conditions: results, mcnemar: pairs,
    checksum_of_cases: sha(JSON.stringify(cases.map(c => [c.case_id, c.label, sha(c.candidate)]))),
    limits: "Operators are synthetic edits with known labels; they measure the gate on these kinds of change, not on every real revision. A benign edit that is blocked is a false alarm; a harmful edit that is accepted is a miss. Confidence intervals resample whole passages (or documents).",
  };
}
export default { run, buildCases, mcnemar, OPERATORS, CONDITIONS, MIN_PASSAGES, TARGET_CASES };
