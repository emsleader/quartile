// Semantic reasoning checks (D11), neuro-symbolic in the sense of the specification: deterministic rules decide
// what they can; a semantic judgement (natural language inference) is accepted only as a supplied assessment from
// an authorised reviewer process or a configured local model, and is recorded as such. When the two disagree, or a
// needed judgement is missing, the original text is kept and review is requested. Nothing here claims to prove that
// two texts mean the same (NG-06, INT-19).
import I from "./integrity.js";
import K from "./knowledge.js";
import C from "./consistency.js";

const STRENGTH = [
  [4, "causal", /\b(causes?|caused|leads? to|led to|drives?|results? in|determines?|the effect of)\b/i],
  [3, "certain", /\b(shows?|demonstrates?|proves?|establish(es|ed)?|confirms?|clearly|always|must|will)\b/i],
  [2, "reported", /\b(finds?|found|observe[sd]?|report(s|ed)?|support(s|ed)?)\b/i],
  [1, "associative", /\b(is|are|was|were) (positively |negatively )?(associated|correlated) with\b|\brelated to\b/i],
  [0, "tentative", /\b(may|might|could|suggests?|appears?|possibly|likely|tentative|preliminary)\b/i],
];
/** Strength of each sentence's claim: the strongest cue present, lowered by any tentative cue. */
export function strengthOf(sentence) {
  const hits = STRENGTH.filter(([, , re]) => re.test(sentence)); if (!hits.length) return { level: 2, label: "plain statement" };
  const top = hits[0], tentative = hits.some(h => h[1] === "tentative");
  return tentative && top[0] > 0 ? { level: Math.max(0, top[0] - 2), label: top[1] + " (hedged)" } : { level: top[0], label: top[1] };
}
export function claimStrength({ text, original, revised }) {
  if (original != null && revised != null) {
    const a = K.sentencesWithOffsets(original).map(s => strengthOf(s.text)), b = K.sentencesWithOffsets(revised).map(s => strengthOf(s.text));
    const maxA = Math.max(...a.map(x => x.level), 0), maxB = Math.max(...b.map(x => x.level), 0);
    return { kind: "claim_strength", original: a, revised: b, change: maxB > maxA ? "stronger" : maxB < maxA ? "weaker" : "same", blocking: maxB !== maxA, note: "Any change of claim strength blocks automatic acceptance (INT-13, INT-14)." };
  }
  return { kind: "claim_strength", sentences: K.sentencesWithOffsets(text).map(s => ({ text: s.text, ...strengthOf(s.text) })) };
}

/** assessment: { forward_entails: bool, backward_entails: bool, assessor, method } from an authorised reviewer process. */
export function semanticEquivalence({ original, revised, protected_terms = [], coauthored = false, assessment = null }) {
  const det = I.check(original, revised, { protected_terms, coauthored }), cs = claimStrength({ original, revised });
  const detOk = det.status === "accept" && !cs.blocking;
  const sem = assessment ? (assessment.forward_entails && assessment.backward_entails ? "equivalent" : "not equivalent") : "not assessed";
  let decision, why;
  if (!detOk) { decision = "keep_original"; why = "a deterministic check failed"; }
  else if (sem === "not assessed") { decision = "review_required"; why = "deterministic checks passed, but no semantic assessment was supplied; deterministic checks do not prove equivalence"; }
  else if (sem === "not equivalent") { decision = "keep_original"; why = "the semantic assessment disagrees with the deterministic result"; }
  else { decision = "equivalent_by_both"; why = "deterministic checks passed and the supplied assessment found mutual entailment"; }
  return { kind: "semantic_equivalence", decision, why, deterministic: { status: det.status, failures: det.failures, proposals: det.proposals, claim_strength: cs.change }, semantic: assessment ? { result: sem, assessor: assessment.assessor || "unnamed", method: assessment.method || "not stated", independent_human: !!assessment.independent_human } : null,
    note: "No check proves that two texts mean the same. An automated assessment is recorded as automated, never as independent human validation (IER-03)." };
}

/** Does the cited evidence carry the claim? Deterministic: coverage of content terms, numbers, and strength. */
export function evidenceEntailment({ claim, evidence = [], assessment = null }) {
  const cw = new Set((claim.toLowerCase().match(/\p{L}[\p{L}-]{3,}/gu) || [])), ev = evidence.join(" ").toLowerCase(), cover = [...cw].filter(w => ev.includes(w)).length / (cw.size || 1);
  const numsC = claim.match(/\d+(?:[.,]\d+)?/g) || [], missingNums = numsC.filter(n => !ev.includes(n));
  const sc = strengthOf(claim), se = Math.max(0, ...evidence.map(e => strengthOf(e).level));
  const issues = []; if (missingNums.length) issues.push("numbers in the claim not in the evidence: " + missingNums.join(", ")); if (sc.level > se) issues.push(`the claim (${sc.label}) is stronger than the evidence (${STRENGTH.find(x => x[0] === se)?.[1] || "plain"})`); if (cover < 0.4) issues.push("few of the claim's terms appear in the evidence");
  const verdict = issues.length ? (cover >= 0.4 ? "partly supported" : "not shown") : assessment?.entails === false ? "not shown" : "consistent with the evidence (deterministic)";
  return { kind: "evidence_entailment", verdict, term_coverage: +cover.toFixed(2), issues, semantic: assessment ? { entails: !!assessment.entails, assessor: assessment.assessor || "unnamed" } : "not assessed", requires_judgement: !assessment || issues.length > 0 };
}

export function assumptionConsistency(text) {
  const r = C.check(text), keep = r.findings.filter(f => /assumption presented as observation|expected outcome presented as realised outcome|approval confused|availability confused/.test(f.type));
  const assumptions = K.extract(text).items.filter(i => i.class === "ASSUMPTION").map(i => ({ text: i.original_text, location: i.source_location }));
  return { kind: "assumption_consistency", assumptions, findings: keep, note: "Assumptions are listed; later passages that treat an assumed or expected state as observed are flagged for the author." };
}
export default { strengthOf, claimStrength, semanticEquivalence, evidenceEntailment, assumptionConsistency };
