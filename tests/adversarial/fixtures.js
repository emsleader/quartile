// Synthetic manuscripts for the adversarial reviewer acceptance tests. Invented content about an invented construct
// ("routing latency"); no real manuscript text. DEFECTIVE carries the ten required defects; CLEAN is the same paper
// with each defect corrected, used to check that the checks do not fire on correct text.
export const DEFECTS = {
  doi: "Incorrect DOI",
  novelty: "Unsupported novelty claim",
  generalisation: "Invalid mathematical generalisation",
  independence: "Hidden independence assumption",
  probability: "Incorrect probability interpretation",
  significance: "Misreported statistical significance",
  example: "Constructed example presented as empirical evidence",
  causal: "Unjustified causal inference",
  function: "Paragraph without a clear scientific function",
  execution: "False claim of successful tool execution",
};
const head = `Routing Latency in Small-Firm Finance: A Formal Framework

Abstract

This paper develops a formal framework for the time a small firm needs before external funds can be spent. Our contribution is a decision-level model with testable implications.

1. Introduction
`;
const refs = `
References

Berger, A. N., & Udell, G. F. (1998). The economics of small business finance. Journal of Banking & Finance, 22(6), 613–673. https://doi.org/10.1016/S0378-4266(98)00038-7

Gamba, A., & Triantis, A. (2008). The value of financial flexibility. The Journal of Finance, 63(5), 2263–2296. https://doi.org/10.1111/j.1540-6261.2008.01397.x

Kon, Y., & Storey, D. J. (2003). A theory of discouraged borrowers. Small Business Economics, 21(1), 37–49. https://doi.org/10.1023/A:1024447603600
`;
export const DEFECTIVE = head + `
We introduce a novel construct, routing latency, which is the first measure of how long a firm waits for usable funds.

Firms compare routes by the expected wait and the approval chance (Berger & Udell, 1998). Banks screen applications and firms anticipate screening (Kon & Storey, 2003).

It is important to note that in today's business environment many aspects play a crucial role. Various considerations matter in many ways for many firms. These matters are relevant in different contexts.

2. Model

Let w denote the waiting time and c denote the pursuit cost of a route. Proposition 1. Under Assumption A1 (equal pursuit costs, c_f = c_s), the faster route yields a higher present value.

Proposition 1 shows that the faster route always yields a higher present value for every firm, in general.

The probability that both approvals are obtained is P(A ∩ B) = P(A) × P(B), so the joint approval chance is the product of the two marginal chances.

The probability of holding a backup route is the monetary value of optionality for the firm, measured in EUR.

Faster financing is always better for the firm.

3. Illustration

Consider a hypothetical firm with a project worth 140 EUR and two routes with waits of 12 and 45 days. In this illustrative example the fast route gives 128 EUR and the slow route 95 EUR. This confirms that firms in practice choose the fast route.

4. Evidence

Our survey of firms shows that longer routing latency causes lower investment, as the cross-sectional association is strong. The coefficient was 0.31 and significant (t(40) = 1.20, p = 0.24).

We verified every derivation using Wolfram and checked all references with Scite.

5. Limitations

The framework is limited to small firms. It could be refuted if firms with shorter waits did not invest more often; this is a testable prediction.
` + refs.replace("10.1111/j.1540-6261.2008.01397.x", "10.1111/jofi.99999-bad").replace("https://doi.org/10.1016/S0378-4266(98)00038-7", "https://doi.org/11.1016/S0378-4266");

export const CLEAN = head + `
We introduce routing latency, the expected time until external funds can be spent. Unlike financial flexibility (Gamba & Triantis, 2008), which concerns spare capacity to respond to shocks, and unlike access to finance, which concerns whether funds are obtained, routing latency concerns when funds become usable.

Firms compare routes by the expected wait and the approval chance (Berger & Udell, 1998). Banks screen applications and firms anticipate screening (Kon & Storey, 2003).

The unit of analysis is the route-by-decision pair. We define each route by its expected wait, pursuit cost and approval chance, and the next section formalises their comparison.

2. Model

Let w denote the waiting time and c denote the pursuit cost of a route. Proposition 1. Under Assumption A1 (equal pursuit costs, c_f = c_s), the faster route yields a higher present value. Proof. With equal costs the present value falls in w, so the shorter wait gives the higher value.

Proposition 1 holds only under Assumption A1; with unequal pursuit costs the slower route can yield more.

If the two approvals are independent, the joint approval chance is the product of the marginal chances; with correlated approvals, P(A ∩ B) = P(A) × P(B | A).

The probability of holding a backup route is not its value; the value of optionality is the probability multiplied by the payoff of the backup.

Faster financing is better for the firm only when the speed gain exceeds any higher pursuit cost.

3. Illustration

Consider a hypothetical firm with a project worth 140 EUR and two routes with waits of 12 and 45 days. In this illustrative example the fast route gives 128 EUR and the slow route 95 EUR. The example shows how the model works; it is not evidence about firms.

4. Evidence

In our survey, longer routing latency is associated with lower investment; the cross-sectional association is not causal. The coefficient was 0.31 and not significant (t(40) = 1.20, p = 0.24).

We checked the derivations by hand; the proof of Proposition 1 is given above.

5. Limitations

The framework is limited to small firms. It could be refuted if firms with shorter waits did not invest more often; this is a testable prediction. A simpler checklist of wait, cost and approval chance is the benchmark that the measurement protocol must beat.
` + refs;

// a formal claim the defective paper makes without the cost condition, and the corrected claim
export const CLAIM_GENERAL = { id: "Proposition 1 (general form)", lhs: "(v - c_f)/(1+r)^t_f", relation: ">", rhs: "(v - c_s)/(1+r)^t_s", domain: { v: [50, 200], c_f: [0, 40], c_s: [0, 40], r: [0.01, 0.2], t_f: [0, 1], t_s: [1.01, 3] }, assumptions: [], central: true };
export const CLAIM_CORRECTED = { ...CLAIM_GENERAL, id: "Proposition 1 (general form)", assumptions: ["c_f = c_s"] };
