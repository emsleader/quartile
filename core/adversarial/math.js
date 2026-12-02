// Formal-theory engine for the adversarial reviewer (Reviewer 3). No dependency: a small, safe expression parser
// (numbers, variables, + − * / ^, unary minus, parentheses, min, max, exp, log, sqrt, abs), a deterministic
// counterexample search over a parameter box (grid corners, edges, centre and seeded random points), limiting
// cases, and text checks for hidden independence, probability ranges, generalisation beyond stated assumptions
// and dimensional mixing. A statement is "verified" only by a proof the author supplies; numerical search can
// refute a statement (one counterexample is enough) or report "no counterexample found in the tested region",
// which is never reported as verification.

// ---------- parser ----------
const FUN = { min: Math.min, max: Math.max, exp: Math.exp, log: Math.log, ln: Math.log, sqrt: Math.sqrt, abs: Math.abs };
export function parse(src) {
  const s = String(src).replace(/−/g, "-").replace(/×|·/g, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  let i = 0;
  const peek = () => s[i], eat = c => { if (s[i] === c) { i++; return true; } return false; };
  const expr = () => { let n = term(); for (;;) { if (eat("+")) n = { op: "+", a: n, b: term() }; else if (eat("-")) n = { op: "-", a: n, b: term() }; else return n; } };
  const term = () => { let n = power(); for (;;) { if (eat("*")) n = { op: "*", a: n, b: power() }; else if (eat("/")) n = { op: "/", a: n, b: power() }; else if (/[A-Za-z(\d.]/.test(peek() || "") ) n = { op: "*", a: n, b: power() }; else return n; } };
  const power = () => { const b = unary(); return eat("^") ? { op: "^", a: b, b: power() } : b; };
  const unary = () => eat("-") ? { op: "neg", a: unary() } : eat("+") ? unary() : atom();
  const atom = () => {
    if (eat("(")) { const n = expr(); if (!eat(")")) throw new Error(`missing ')' at ${i}`); return n; }
    const num = s.slice(i).match(/^\d+(?:\.\d+)?(?:e[-+]?\d+)?/i); if (num) { i += num[0].length; return { num: parseFloat(num[0]) }; }
    const id = s.slice(i).match(/^[A-Za-z][A-Za-z0-9_]*/); if (!id) throw new Error(`unexpected '${peek() ?? "end"}' at ${i}`);
    i += id[0].length; const name = id[0];
    if (FUN[name.toLowerCase()] && peek() === "(") { i++; const args = [expr()]; while (eat(",")) args.push(expr()); if (!eat(")")) throw new Error("missing ')'"); return { fn: name.toLowerCase(), args }; }
    return { v: name };
  };
  const tree = expr(); if (i < s.length) throw new Error(`unexpected '${s[i]}' at ${i}`); return tree;
}
export function evaluate(t, env) {
  if ("num" in t) return t.num; if ("v" in t) { if (!(t.v in env)) throw new Error(`no value for ${t.v}`); return env[t.v]; }
  if (t.fn) return FUN[t.fn](...t.args.map(a => evaluate(a, env)));
  if (t.op === "neg") return -evaluate(t.a, env);
  const a = evaluate(t.a, env), b = evaluate(t.b, env);
  return t.op === "+" ? a + b : t.op === "-" ? a - b : t.op === "*" ? a * b : t.op === "/" ? a / b : Math.pow(a, b);
}
export const variables = (t, out = new Set()) => { if ("v" in t) out.add(t.v); if (t.a) variables(t.a, out); if (t.b) variables(t.b, out); if (t.args) t.args.forEach(a => variables(a, out)); return out; };

// ---------- counterexample search ----------
function rng(seed) { let x = seed >>> 0 || 7; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const REL = { ">": (a, b) => a > b, ">=": (a, b) => a >= b - 1e-12, "<": (a, b) => a < b, "<=": (a, b) => a <= b + 1e-12, "=": (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)), "!=": (a, b) => Math.abs(a - b) > 1e-9 };

/**
 * A formal claim: { id, lhs, relation, rhs, domain: { var: [lo, hi] | { lo, hi, integer } }, assumptions: [expr relation expr] }.
 * Returns { status: "refuted" | "no_counterexample_found" | "untestable", counterexample, evaluated, region }.
 */
export function stressClaim(claim, { samples = 4000, seed = 1 } = {}) {
  let L, R, assum;
  try { L = parse(claim.lhs); R = parse(claim.rhs); assum = (claim.assumptions || []).map(a => { const m = String(a).match(/^(.*?)(>=|<=|!=|>|<|=)(.*)$/); if (!m) throw new Error(`assumption '${a}' has no relation`); return { l: parse(m[1]), rel: m[2], r: parse(m[3]), text: a }; }); }
  catch (e) { return { id: claim.id, status: "untestable", reason: `cannot parse: ${e.message}` }; }
  if (!REL[claim.relation]) return { id: claim.id, status: "untestable", reason: `unknown relation ${claim.relation}` };
  const vars = [...new Set([...variables(L), ...variables(R), ...assum.flatMap(a => [...variables(a.l), ...variables(a.r)])])];
  const dom = Object.fromEntries(vars.map(v => { const d = claim.domain?.[v]; const [lo, hi, integer] = Array.isArray(d) ? [d[0], d[1], false] : d ? [d.lo, d.hi, !!d.integer] : [null, null]; return [v, { lo, hi, integer }]; }));
  const missing = vars.filter(v => dom[v].lo == null || dom[v].hi == null);
  if (missing.length) return { id: claim.id, status: "untestable", reason: `no domain for ${missing.join(", ")}`, variables: vars };
  const pts = [], r = rng(seed), k = vars.length;
  const val = (v, u) => { const d = dom[v]; const x = d.lo + u * (d.hi - d.lo); return d.integer ? Math.round(x) : x; };
  // corners (all if few variables), centre, edge midpoints, then random points; near-boundary points probe limits
  if (k <= 10) for (let m = 0; m < 1 << k; m++) pts.push(Object.fromEntries(vars.map((v, j) => [v, val(v, (m >> j) & 1 ? 1 : 0)])));
  pts.push(Object.fromEntries(vars.map(v => [v, val(v, 0.5)])));
  for (const v of vars) for (const u of [1e-6, 0.25, 0.75, 1 - 1e-6]) pts.push(Object.fromEntries(vars.map(w => [w, val(w, w === v ? u : 0.5)])));
  while (pts.length < samples) pts.push(Object.fromEntries(vars.map(v => [v, val(v, r())])));
  let evaluated = 0, admissible = 0, best = null;
  for (const env of pts) {
    let ok = true;
    try { for (const a of assum) if (!REL[a.rel](evaluate(a.l, env), evaluate(a.r, env))) { ok = false; break; } } catch { ok = false; }
    if (!ok) continue; admissible++;
    let a, b; try { a = evaluate(L, env); b = evaluate(R, env); } catch { continue; }
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue; evaluated++;
    if (!REL[claim.relation](a, b)) { const gap = Math.abs(a - b); if (!best || gap > best.gap) best = { point: env, lhs: a, rhs: b, gap }; }
  }
  if (best) return { id: claim.id, status: "refuted", counterexample: { values: Object.fromEntries(Object.entries(best.point).map(([kk, v]) => [kk, +v.toPrecision(6)])), lhs: +best.lhs.toPrecision(6), rhs: +best.rhs.toPrecision(6) }, evaluated, admissible, region: claim.domain, kind: "analytical demonstration (constructed parameter values), not an empirical observation" };
  if (!evaluated) return { id: claim.id, status: "untestable", reason: admissible ? "expressions not finite in the region" : "no point satisfies the stated assumptions", evaluated, admissible };
  return { id: claim.id, status: "no_counterexample_found", evaluated, admissible, region: claim.domain, note: "Numerical search found no counterexample in the tested region. This is not a proof." };
}

/** Limiting cases: value of an expression as each variable goes to the edges of its domain (others at the centre). */
export function limitingCases(expr, domain) {
  let t; try { t = parse(expr); } catch (e) { return { status: "untestable", reason: e.message }; }
  const vars = [...variables(t)], centre = Object.fromEntries(vars.map(v => [v, domain?.[v] ? (domain[v][0] + domain[v][1]) / 2 : NaN]));
  if (vars.some(v => !domain?.[v])) return { status: "untestable", reason: "domain missing for " + vars.filter(v => !domain?.[v]).join(", ") };
  return { status: "computed", cases: vars.flatMap(v => [domain[v][0], domain[v][1]].map(x => { let y; try { y = evaluate(t, { ...centre, [v]: x }); } catch { y = NaN; } return { variable: v, at: x, value: Number.isFinite(y) ? +y.toPrecision(6) : String(y) }; })) };
}

// ---------- text checks ----------
const PROB_PRODUCT = /\b(?:P|Pr|p|π)\s*\(\s*([^()]{1,40}?)\s*(?:∩|,|and|\\cap)\s*([^()]{1,40}?)\s*\)\s*=\s*(?:P|Pr|p|π)\s*\(\s*\1\s*\)\s*(?:\*|·|×)?\s*(?:P|Pr|p|π)\s*\(\s*\2\s*\)/u;
const JOINT_PRODUCT = /\b(joint (?:probability|likelihood)|probability that (?:both|all)|(?:all|both) (?:conditions|requirements|approvals|events) (?:hold|are met|occur))\b[^.]{0,160}\b(product|multipl\w+|equals?\s+[^.]{0,40}(?:×|\*|·))/i;
const INDEP = /\bindependen(t|ce)\b|\buncorrelated\b|\bi\.i\.d\b|\biid\b|\bconditionally independent\b/i;
const JOINT_WORDS = /\b(both|joint(ly)?|together|simultaneous(ly)?|in the same (year|period|quarter|month)|all (three|four|of them)|each of the)\b/i;
const PROB_WORDS = /\b(probabilit\w*|likelihood|chance|odds|acceptance rate|approval rate|default (rate|probability)|rejection rate|success rate)\b/i;
const NUM_PRODUCT = /\b0?\.\d+\s*(?:x|×|\*|·|times)\s*0?\.\d+\b|\b\d{1,2}(?:\.\d+)?\s*%\s*(?:x|×|\*|·|times)\s*\d{1,2}(?:\.\d+)?\s*%/i;
const SYM_PRODUCT = /\b(?:Pr?|π|pi|p)\s*[({]\s*\w+\s*[)}]\s*(?:·|×|\*|x)?\s*(?:Pr?|π|pi|p)\s*[({]\s*\w+\s*[)}]|\b(?:π|pi|p)_?\w{1,3}\s*(?:·|×|\*)?\s*(?:π|pi|p)_\w{1,3}\b/;
const PRODUCT_WORDS = /\b(product of|multipl\w+)\b/i;
/** Product of probabilities with no independence assumption anywhere in the manuscript. */
export function hiddenIndependence(paragraphs) {
  const all = paragraphs.map(p => p.text).join("\n"), stated = INDEP.test(all), out = [];
  if (stated) return out;
  paragraphs.forEach(p => {
    if (PROB_PRODUCT.test(p.text) || JOINT_PRODUCT.test(p.text)) { out.push(p); return; }
    const sents = p.text.split(/(?<=[.!?])\s+/);
    if (sents.some(s => (NUM_PRODUCT.test(s) || SYM_PRODUCT.test(s) || PRODUCT_WORDS.test(s)) && (JOINT_WORDS.test(s) || /[({]\s*\w+\s*,\s*\w+\s*[)}]/.test(s))) && PROB_WORDS.test(p.text)) out.push(p);
  });
  return out;
}
/** Probabilities outside [0, 1] and probability language attached to money. */
export function probabilityMisuse(paragraphs) {
  const out = [];
  for (const p of paragraphs) {
    for (const m of p.text.matchAll(/\b(?:probability|likelihood|chance)\s+(?:of|that)[^.]{0,80}?\b(?:is|equals|=|of)\s+(-?\d+(?:\.\d+)?)(\s*%)?/gi)) { const v = parseFloat(m[1]) / (m[2] ? 100 : 1); if (v < 0 || v > 1) out.push({ p, kind: "probability outside [0, 1]", match: m[0] }); }
    if (/\b(probabilit\w+|likelihood)\b[^.]{0,80}\b(is|are|equals?|measures?|gives?|represents?)\b[^.]{0,40}\b(value|worth|benefit|payoff)\b[^.]{0,40}(€|EUR|\$|USD|HUF|monetary|in money)/i.test(p.text)
      || /\b(option|backup|optionality) value\b[^.]{0,80}\b(is|equals?|=)\b[^.]{0,30}\bprobabilit/i.test(p.text)
      || /\bprobabilit\w+[^.]{0,60}\b(is|are)\b[^.]{0,20}\b(the )?(monetary|economic) value\b/i.test(p.text)) { out.push({ p, kind: "probability read as monetary value", match: p.text.slice(0, 160) }); continue; }
    // a value introduced as a probability and then used as an amount of money
    for (const m of p.text.matchAll(/\b(?:probabilit\w*|likelihood|chance)\b[^.]{0,40}?\b(0?\.\d+)\b/gi)) {
      const v = m[1].replace(/^\./, "0."), money = new RegExp(`(?:€|EUR|USD|\\$|HUF)\\s*${v.replace(".", "\\.")}\\b|\\b${v.replace(".", "\\.")}\\s*(?:€|EUR|USD|euros?|dollars?|forints?)\\b|\\b(book|count|record|add|treat)\\w*\\b[^.]{0,30}\\b${v.replace(".", "\\.")}\\b[^.]{0,20}\\b(euros?|EUR|€|money|cash)`, "i");
      if (money.test(p.text)) { out.push({ p, kind: "probability read as monetary value", match: p.text.slice(0, 200) }); break; }
    }
  }
  return out;
}
const UNIVERSAL = /\b(for (?:all|every|any)\b|in all (cases|settings|markets|contexts|countries)|all (institutional|lending|market) (settings|markets|contexts)|always|in general|generally|holds universally|universally|regardless of|irrespective of|without exception|necessarily|across (all|every|\w+ markets))\b/i;
const CONDITIONAL = /\b(under (?:assumptions?|conditions?|the assumptions?|symmetric|constant|perfect|risk[- ]neutral)|assum(?:e|ing|ption)s? (?:A\d|\d|that)?|suppose|if and only if|provided that|when\b[^.]{0,40}\b(?:holds?|is satisfied)|given (?:assumptions?|that)|for (?:the )?case (?:of|where)|in a (one|single|two)[- ]period)\b/i;
/** A proposition stated under conditions and then generalised without them (within the next paragraphs). */
export function generalisationBeyondProof(paragraphs) {
  const out = [];
  paragraphs.forEach((p, i) => {
    const labelled = p.text.match(/\b(Proposition|Lemma|Theorem|Corollary|Result)\s+(\d+[a-z]?)/);
    if (!labelled || !CONDITIONAL.test(p.text)) return;
    const tag = labelled[0];
    for (let j = i; j < Math.min(paragraphs.length, i + 25); j++) {
      const q = paragraphs[j]; if (j === i && !UNIVERSAL.test(q.text.replace(CONDITIONAL, ""))) continue;
      const mentions = q.text.includes(tag) || (j === i);
      if (mentions && UNIVERSAL.test(q.text) && !CONDITIONAL.test(q.text)) { out.push({ source: p, generalised: q, tag }); break; }
    }
  });
  return out;
}
const UNIT = { money: /(€|\bEUR\b|\$|\bUSD\b|\bHUF\b|\bforint|\beuros?\b|\bdollars?\b)/i, time: /\b(days?|weeks?|months?|years?|hours?)\b/i, share: /(%|\bper ?cent\b|\bshare\b|\bratio\b)/i };
/** Sums or differences of quantities stated in different units in one expression. */
export function dimensionalMixing(paragraphs) {
  const out = [];
  for (const p of paragraphs) for (const m of p.text.matchAll(/(\d[\d.,]*\s*(?:€|EUR|USD|\$|days?|months?|weeks?|years?|%)?)\s*([+−-])\s*(\d[\d.,]*\s*(?:€|EUR|USD|\$|days?|months?|weeks?|years?|%)?)/g)) {
    const kind = s => Object.entries(UNIT).find(([, re]) => re.test(s))?.[0] || null, a = kind(m[1]), b = kind(m[3]);
    if (a && b && a !== b) out.push({ p, match: m[0], units: [a, b] });
  }
  return out;
}
/** Display or inline equations: lines with "=" between mathematical tokens. */
export function equations(paragraphs) {
  const out = [];
  for (const p of paragraphs) for (const m of p.text.matchAll(/(?:^|[\s(])([A-Za-zΑ-ω][\w′']*(?:\([^)]{0,30}\))?\s*(?:=|≤|≥|<|>)\s*[^.;]{1,120}?)(?=[.;]\s|$|\s\(\d+\))/gu)) {
    const eq = m[1].trim(); if (/[=≤≥<>]/.test(eq) && /[A-Za-z]/.test(eq) && !/^(n|N|p|r|t|F|z)\s*=\s*[\d.]+$/.test(eq) && eq.split(/\s+/).length <= 40) out.push({ p, eq });
  }
  return out;
}
export default { parse, evaluate, variables, stressClaim, limitingCases, hiddenIndependence, probabilityMisuse, generalisationBeyondProof, dimensionalMixing, equations };
