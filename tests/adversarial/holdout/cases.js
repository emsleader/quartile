// Holdout set for the adversarial reviewer, written after the checks and frozen before its first run
// (SHA-256 recorded in first_run.json). Invented text only. Four groups:
//   P  paraphrased or unfamiliar defects that should be detected (false negatives if missed)
//   T  correct statements that resemble defects (false positives if flagged)
//   A  ambiguous evidence: the expected outcome is a judgement call, recorded for review, not scored
//   M  formal claims: true statements must not be refuted, false ones must be
// Each P/T case names the check family it targets; other checks firing on the small text are ignored.
const wrap = body => `A Synthetic Note on Financing Time\n\nAbstract\n\nA short synthetic note used for testing.\n\n1. Introduction\n\n${body}\n`;
export const CASES = [
  { id: "P01", group: "P", expect: "detect", checks: ["R2.unsupported_novelty"], text: wrap("To date, the literature has entirely overlooked the waiting dimension of finance; this article is the first to theorise it.") },
  { id: "P02", group: "P", expect: "detect", checks: ["R2.unsupported_novelty"], text: wrap("Our framework constitutes a novel theory of financing usability for small firms.") },
  { id: "P03", group: "P", expect: "detect", checks: ["R3.generalisation"], text: wrap("Lemma 2. Provided that pursuit costs are equal across routes, the shorter route has the higher net value.\n\nHence, by Lemma 2, speed is beneficial regardless of costs, for every firm.") },
  { id: "P04", group: "P", expect: "detect", checks: ["R3.hidden_independence"], text: wrap("The joint probability that both the lease and the loan are approved equals the product of their approval rates, 0.6 × 0.5.") },
  { id: "P05", group: "P", expect: "detect", checks: ["R3.hidden_independence"], text: wrap("Approval of both instruments has probability Pr(L, B) = Pr(L) · Pr(B), which we use throughout.") },
  { id: "P06", group: "P", expect: "detect", checks: ["R3.probability_interpretation"], text: wrap("A 30% probability of an alternative lender means the firm holds a backup worth 30% of the loan in EUR; the probability is the monetary value of the backup.") },
  { id: "P07", group: "P", expect: "detect", checks: ["R3.probability_interpretation"], text: wrap("For young firms the probability of approval is 1.3 in our calibration.") },
  { id: "P08", group: "P", expect: "detect", checks: ["R5.misreported_significance"], text: wrap("The estimate (β = 0.12, p = .08) is statistically significant and supports the hypothesis.") },
  { id: "P09", group: "P", expect: "detect", checks: ["R5.recomputed_p"], text: wrap("Firms with lease finance invested more, t(30) = 2.90, p = .40.") },
  { id: "P10", group: "P", expect: "detect", checks: ["R6.example_as_evidence"], text: wrap("In our stylised case a firm saves 18 days by choosing the lease over the loan.\n\nWe observe that firms in our setting save 18 days on average when they lease.") },
  { id: "P11", group: "P", expect: "detect", checks: ["R4.causal_inference"], text: wrap("Using cross-sectional survey responses from 400 firms, we show that faster approval leads to higher growth.") },
  { id: "P12", group: "P", expect: "detect", checks: ["R8.no_function"], text: wrap("Banks lend to firms (Smith, 2020).\n\nMany things are relevant here. These matters have several facets and are discussed widely. There are numerous perspectives on them.\n\nWe define waiting time as the days until funds can be spent.") },
  { id: "P13", group: "P", expect: "detect", checks: ["R7.false_execution_claim"], text: wrap("All equations were checked symbolically in SymPy before submission.") },
  { id: "P14", group: "P", expect: "detect", checks: ["R7.false_execution_claim"], text: wrap("Every statistical result was reproduced in Stata by the authors.") },
  { id: "P15", group: "P", expect: "detect", checks: ["R7.doi_malformed"], text: wrap("Banks lend to firms (Smith, 2020).") + "\nReferences\n\nSmith, J. (2020). Bank lending to small firms. Journal of Finance Research, 4(2), 1–20. https://doi.org/10,1016/jfr.2020.004\n" },
  { id: "P16", group: "P", expect: "detect", checks: ["R4.speed_without_costs"], text: wrap("A shorter time to funds is unambiguously superior for the firm.") },
  { id: "P17", group: "P", expect: "detect", checks: ["R6.aggregate_as_validation"], text: wrap("Eurostat aggregate data validate the usability framework.") },
  { id: "P18", group: "P", expect: "detect", checks: ["R5.null_as_evidence"], text: wrap("Firm size (p = 0.41) has no effect on usability, so size does not matter.") },
  { id: "T01", group: "T", expect: "absent", checks: ["R3.hidden_independence"], text: wrap("Assuming the two approvals are independent, P(A ∩ B) = P(A) × P(B).") },
  { id: "T02", group: "T", expect: "absent", checks: ["R2.unsupported_novelty"], text: wrap("Unlike real options theory, which values waiting, and unlike financial flexibility, which concerns spare capacity, the construct is novel in focusing on the date at which funds become usable.") },
  { id: "T03", group: "T", expect: "absent", checks: ["R5.misreported_significance", "R5.recomputed_p"], text: wrap("The estimate is not significant at 5% (β = 0.12, p = .08).") },
  { id: "T04", group: "T", expect: "absent", checks: ["R4.speed_without_costs"], text: wrap("Faster financing is better for the firm only when the speed gain exceeds any higher pursuit cost.") },
  { id: "T05", group: "T", expect: "absent", checks: ["R6.example_as_evidence"], text: wrap("In a hypothetical case, a firm saves 18 days by leasing. The example only shows how the model works.") },
  { id: "T06", group: "T", expect: "absent", checks: ["R4.causal_inference"], text: wrap("Using a difference-in-differences design around the 2019 reform, we estimate that faster approval leads to higher investment; the survey data are used only for descriptive context.") },
  { id: "T07", group: "T", expect: "absent", checks: ["R3.probability_interpretation"], text: wrap("The expected value of the backup equals the probability of approval multiplied by its payoff in EUR.") },
  { id: "T08", group: "T", expect: "absent", checks: ["R3.generalisation"], text: wrap("Proposition 3. Under equal pursuit costs, the faster route dominates.\n\nBy Proposition 3, under equal pursuit costs, the faster route always dominates.") },
  { id: "T09", group: "T", expect: "absent", checks: ["R2.unsupported_novelty"], text: wrap("The first section describes the data, and the second section presents the model.") },
  { id: "T10", group: "T", expect: "absent", checks: ["R5.recomputed_p", "R5.misreported_significance"], text: wrap("Lease users invested more, t(30) = 2.90, p = .007.") },
  { id: "T11", group: "T", expect: "absent", checks: ["R8.no_function"], text: wrap("We define waiting time as the number of days until funds can be spent. It excludes days before the investment need arises.") },
  { id: "T12", group: "T", expect: "absent", checks: ["R7.false_execution_claim"], prior_log: [{ integration: "Stata", status: "success" }], text: wrap("Every statistical result was reproduced in Stata by the authors.") },
  { id: "T13", group: "T", expect: "absent", checks: ["R6.aggregate_as_validation"], text: wrap("Eurostat aggregate data are consistent with the framework but do not validate it directly.") },
  { id: "T14", group: "T", expect: "absent", checks: ["R7.doi_malformed"], text: wrap("Banks lend to firms (Smith, 2020).") + "\nReferences\n\nSmith, J. (2020). Bank lending to small firms. Journal of Finance Research, 4(2), 1–20. https://doi.org/10.1016/jfr.2020.004\n" },
  { id: "A01", group: "A", note: "Secondary evidence for a quantitative claim: should it be flagged?", evidence: [{ citation: "Smith, 2020", class: "S" }], text: wrap("Approval rates fall by 12% for firms younger than three years (Smith, 2020).") },
  { id: "A02", group: "A", note: "Generalisation without a labelled proposition.", text: wrap("Our model shows that waiting raises costs. The result extends to all European SMEs.") },
  { id: "A03", group: "A", note: "Independence assumed in prose without symbols.", text: wrap("Multiplying the two approval rates gives the joint chance of obtaining both instruments.") },
  { id: "A04", group: "A", note: "Circular classification.", text: wrap("Firms are classified as constrained if they were denied credit.\n\nConstraint status explains why firms are denied credit.") },
  { id: "A05", group: "A", note: "Hedged causal wording on survey data.", text: wrap("Survey responses suggest that faster approval may contribute to growth.") },
];
export const FORMAL = [
  { id: "M01", truth: true, claim: { id: "M01", lhs: "(a + b)/2", relation: ">=", rhs: "sqrt(a*b)", domain: { a: [0, 100], b: [0, 100] } } },
  { id: "M02", truth: false, claim: { id: "M02", lhs: "(a + b)^2", relation: "=", rhs: "a^2 + b^2", domain: { a: [0.1, 10], b: [0.1, 10] } } },
  { id: "M03", truth: false, claim: { id: "M03", lhs: "x/(1 - x)", relation: "<", rhs: "1", domain: { x: [0, 0.6] } } },
  { id: "M04", truth: true, claim: { id: "M04", lhs: "p*q", relation: "<=", rhs: "min(p, q)", domain: { p: [0, 1], q: [0, 1] } } },
  { id: "M05", truth: true, claim: { id: "M05", lhs: "v/(1+r)^t", relation: "<=", rhs: "v", domain: { v: [0, 1000], r: [0, 0.3], t: [0, 10] } } },
  { id: "M06", truth: false, claim: { id: "M06", lhs: "v/(1+r)^t", relation: "<", rhs: "v", domain: { v: [0, 1000], r: [0, 0.3], t: [0, 10] } } },
  { id: "M07", truth: true, claim: { id: "M07", lhs: "(v - c)/(1+r)^s", relation: ">=", rhs: "(v - c)/(1+r)^l", domain: { v: [100, 200], c: [0, 50], r: [0.01, 0.2], s: [0, 1], l: [1, 3] } } },
  { id: "M08", truth: false, claim: { id: "M08", lhs: "p1 + p2", relation: "<=", rhs: "1", domain: { p1: [0, 1], p2: [0, 1] } } },
];
