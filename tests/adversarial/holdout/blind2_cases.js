export const CASES = [
  // ---------------- novelty ----------------
  {
    id: "C01", group: "P", category: "novelty", expect: "detect",
    text: "This paper introduces liquidity elasticity, a construct that captures how quickly a family-controlled firm can turn its asset base into cash once a demand shock materialises. To the best of our knowledge, no prior work has conceptualised this capacity, and the construct therefore constitutes an original contribution to the family business finance literature.\n\nFormally, liquidity elasticity is defined as the share of total assets that could be sold or pledged within ninety days at a discount of less than ten per cent of book value. We argue that this property, rather than leverage or ownership concentration, governs how family firms weather downturns.",
    rationale: "Originality is asserted without distinguishing the construct from asset liquidity, financial flexibility or financial slack, which it closely resembles."
  },
  {
    id: "C02", group: "P", category: "novelty", expect: "detect",
    text: "Reward-based crowdfunding has attracted considerable scholarly attention, yet the mechanisms through which backers read campaign quality remain poorly understood.\n\nWe therefore propose an entirely new theoretical lens, which we label backer-signal congruence: campaigns succeed when the cues that founders emit (video quality, prior campaign history, reward tiers) are consistent with one another, so that backers can infer unobservable founder quality. This lens is, we believe, without precedent in entrepreneurial finance and opens a novel research agenda.",
    rationale: "The proposed lens is essentially signalling theory and signal consistency under information asymmetry, yet novelty is claimed without any comparison to those established concepts."
  },
  {
    id: "C03", group: "T", category: "novelty", expect: "absent",
    text: "We introduce supplier forbearance capacity, defined as the willingness of a trade creditor to renegotiate payment terms after a customer misses a due date. The construct is related to, but distinct from, two established notions. Trade credit availability measures the volume of credit a supplier extends ex ante, before any payment problem arises; financial slack measures resources held inside the borrowing firm. Forbearance capacity, by contrast, is an ex post property of the relationship and is held by the creditor.\n\nOur claim to novelty is therefore narrow: we do not claim a new theory of trade credit, only a measure of the post-default margin that existing availability measures, by construction, cannot observe.",
    rationale: "The novelty claim is explicitly distinguished from the closest established constructs and scoped narrowly."
  },
  {
    id: "C04", group: "T", category: "novelty", expect: "absent",
    text: "That staged venture capital investment functions as a sequence of real options is well established in the literature, as is the observation that staging disciplines founders through the threat of abandonment. Our contribution is more limited. Prior staging models treat the option to abandon as held by the lead investor alone; we examine what happens to the option's value when syndicate members hold heterogeneous follow-on rights, a configuration that, as far as we are aware, existing staging models have not formalised.",
    rationale: "The paper names the closest established concept, concedes it, and states precisely how its contribution differs."
  },

  // ---------------- generalisation ----------------
  {
    id: "C05", group: "P", category: "generalisation", expect: "detect",
    text: "Proposition 2. Suppose that lenders are risk-neutral, that the exporter holds no pledgeable collateral, and that the importer's default risk is publicly observable. Then the expected cost of non-recourse factoring is strictly below that of a secured bank overdraft for any invoice maturity above 45 days.\n\nThe managerial implication is straightforward. Proposition 2 establishes that, for exporters with receivables of more than six weeks, factoring dominates overdraft financing, and finance directors in export-oriented firms should shift their working capital funding accordingly.",
    rationale: "A result derived under risk neutrality, no collateral and observable importer risk is presented as a general rule for all exporters."
  },
  {
    id: "C06", group: "P", category: "generalisation", expect: "detect",
    text: "In the model of Section 3, demand at each supplier is i.i.d. across periods, switching between funding sources is costless, and the anchor buyer commits to the programme for the full horizon. Under these assumptions we show that buyer-led supply-chain finance lowers the supplier's optimal cash holding by an amount proportional to the spread between the buyer's and the supplier's borrowing rates.\n\nOur analysis thereby demonstrates that reverse factoring programmes reduce supplier cash requirements. Because the mechanism operates through the rate spread alone, the result extends to programmes in any sector and with any buyer, including those in which the anchor firm may withdraw the facility at short notice.",
    rationale: "The result depends on buyer commitment and costless switching, yet it is explicitly extended to programmes where the buyer can withdraw the facility."
  },
  {
    id: "C07", group: "T", category: "generalisation", expect: "absent",
    text: "Proposition 3 shows that, when investors are risk-neutral and no secondary market for the notes exists, the platform's optimal fee is increasing in the dispersion of project quality.\n\nIn the discussion we return to this result but restate its scope. Under the conditions of Proposition 3 (risk-neutral investors and no resale of claims), platforms facing more heterogeneous projects should charge higher fees. We make no claim about platforms operating a secondary market, where investors can exit before maturity and the comparative static may well change sign; this case is left for future work.",
    rationale: "The later restatement repeats the conditions of the proposition and explicitly declines to extend it beyond them."
  },
  {
    id: "C08", group: "T", category: "generalisation", expect: "absent",
    text: "Lemma 1 establishes that joint liability lending yields a higher repayment rate than individual lending when borrower groups are of equal size and members' project returns are independent.\n\nThese two restrictions matter for interpretation. Where groups differ in size, or where members operate in the same village market so that returns are correlated, the ranking derived in Lemma 1 need not hold, and Section 6 tests empirically whether it survives in the 312 groups of unequal size in our data.",
    rationale: "The conditions are restated and the extension beyond them is treated as an open empirical question rather than asserted."
  },

  // ---------------- independence ----------------
  {
    id: "C09", group: "P", category: "independence", expect: "detect",
    text: "An export credit application must clear two screens before disbursement: the export credit agency's risk assessment, passed by 62 per cent of applicants in 2021, and the partner bank's own credit review, passed by 70 per cent.\n\nThe probability that a given application is approved at both stages is therefore 0.62 x 0.70 = 0.434, which implies that more than half of exporters seeking insured trade finance are turned away somewhere in the process.",
    rationale: "The joint pass rate is obtained by multiplying the two marginal rates although the two screens assess overlapping risk information and no independence is stated."
  },
  {
    id: "C10", group: "P", category: "independence", expect: "detect",
    text: "Consider two first-tier suppliers, A and B, both of which sell more than 60 per cent of their output to the same automotive anchor buyer. Their annual default probabilities, estimated from rating-agency transition matrices, are P_A = 0.04 and P_B = 0.05.\n\nThe programme's exposure to a simultaneous failure is then Prob[A and B default] = P_A P_B = 0.002, a joint risk small enough to be disregarded when sizing the reserve fund of the supply-chain finance platform.",
    rationale: "The joint default probability is computed as a product for suppliers sharing a common buyer, with no independence assumption stated and strong reasons to expect correlation."
  },
  {
    id: "C11", group: "T", category: "independence", expect: "absent",
    text: "Let A denote approval by the export credit agency and B approval by the partner bank, with marginal pass rates Prob[A] = 0.62 and Prob[B] = 0.70.\n\nFor the benchmark calculation only, we assume that the two decisions are statistically independent, so that Prob[A and B] = Prob[A] Prob[B] = 0.434. This assumption is restrictive, because both screens draw on the applicant's audited accounts; in Section 5 we relax it using the 1,904 applications for which both decisions are observed and estimate the joint pass rate directly.",
    rationale: "Independence is explicitly assumed before multiplying, its limits are acknowledged, and it is later relaxed."
  },
  {
    id: "C12", group: "T", category: "independence", expect: "absent",
    text: "Campaigns on the platform pass through a curation stage before going live. Of all submitted campaigns, 35 per cent are accepted for listing, and among listed campaigns 48 per cent reach their funding target.\n\nThe unconditional probability that a submitted campaign is both listed and funded is therefore Prob[listed] x Prob[funded | listed] = 0.35 x 0.48 = 0.168. Because the second factor is a conditional probability, measured only on listed campaigns, the product follows from the multiplication rule and requires no independence assumption.",
    rationale: "The product uses a conditional probability via the chain rule, so no independence assumption is needed."
  },

  // ---------------- probability ----------------
  {
    id: "C13", group: "P", category: "probability", expect: "detect",
    text: "We estimate a linear probability model of invoice dispute on invoice maturity, buyer size and a set of industry dummies, using 18,420 invoices submitted to a factoring company between 2017 and 2020.\n\nThe fitted values are economically striking. For invoices with maturities above 150 days issued to the smallest buyers, the predicted probability of a dispute reaches 1.18, which we interpret as indicating that such invoices are disputed with near certainty and should be excluded from factoring portfolios.",
    rationale: "A probability of 1.18 lies outside [0,1] and is interpreted rather than recognised as an artefact of the linear model."
  },
  {
    id: "C14", group: "P", category: "probability", expect: "detect",
    text: "Each microloan in the portfolio has a face value of 800 euros and an estimated repayment probability of 0.94.\n\nFrom the lender's perspective, therefore, every loan is worth 0.94, and the remaining 0.06 represents the institution's loss per loan in currency terms. Summing over the 2,500 active loans, the portfolio's expected loss amounts to 150 euros, a figure we compare with the 40,000-euro loan-loss provision reported by the institution.",
    rationale: "A repayment probability is treated as the monetary value of a loan, and probabilities are summed into an amount of euros."
  },
  {
    id: "C15", group: "T", category: "probability", expect: "absent",
    text: "Each microloan has a face value of 800 euros and an estimated repayment probability of 0.94; in the event of default, the institution recovers nothing.\n\nThe expected recovery per loan is E[recovery] = 0.94 x 800 = 752 euros, so the expected loss per loan is 48 euros. Across the 2,500 active loans, the expected portfolio loss is 120,000 euros, well above the 40,000-euro provision the institution reports.",
    rationale: "The probability is multiplied by a monetary amount to obtain an expected value in euros, which is correct."
  },
  {
    id: "C16", group: "T", category: "probability", expect: "absent",
    text: "Table 4 reports odds rather than probabilities. For exporters holding a public guarantee, the estimated odds of factoring approval are 1.8, which corresponds to an approval probability of 1.8 / (1 + 1.8) = 0.64. For exporters without a guarantee the odds are 0.9, a probability of 0.47.\n\nOdds above one therefore indicate that approval is more likely than rejection; they should not be read as probabilities in their own right.",
    rationale: "Values above one are odds, correctly converted to probabilities that lie within [0,1]."
  },

  // ---------------- significance ----------------
  {
    id: "C17", group: "P", category: "significance", expect: "detect",
    text: "Column 3 adds the founder's prior exit experience to the specification. The coefficient on prior exit is 0.041 with a robust standard error of 0.029, giving a z-statistic of 1.41.\n\nWe interpret this as evidence that serial founders secure larger seed rounds: the effect is statistically significant at the 5 per cent level and economically meaningful, amounting to roughly four percentage points of additional valuation.",
    rationale: "A z-statistic of 1.41 corresponds to a two-sided p of about 0.16, so the result is not significant at 5 per cent."
  },
  {
    id: "C18", group: "P", category: "significance", expect: "detect",
    text: "To examine whether the choice of trade finance instrument varies with family ownership, we cross-tabulate instrument type (letter of credit, documentary collection, open account, factoring) against ownership category for 412 exporters.\n\nThe association is significant (chi-square(3) = 5.10, p = 0.01), confirming that family-controlled exporters favour documentary instruments over open account terms.",
    rationale: "A chi-square of 5.10 with three degrees of freedom implies p of roughly 0.16, so the reported p = 0.01 is inconsistent and significance is not supported."
  },
  {
    id: "C19", group: "T", category: "significance", expect: "absent",
    text: "A joint test of the two guarantee-coverage dummies rejects the null hypothesis that both coefficients are zero, F(2, 140) = 3.21, p = 0.043.\n\nThe coverage variables are therefore jointly significant at the 5 per cent level, although neither is significant individually at that level, which is consistent with their high mutual correlation (r = 0.71).",
    rationale: "F(2, 140) = 3.21 corresponds to p of about 0.04, so significance at 5 per cent is correctly reported."
  },
  {
    id: "C20", group: "T", category: "significance", expect: "absent",
    text: "Firms that used supply-chain finance in the prior year were more likely to report an investment in new equipment (odds ratio 1.34, 95% CI 1.08 to 1.66, z = 2.67, p = 0.008).\n\nBecause the confidence interval excludes one, the association is statistically significant at conventional levels; we discuss in Section 6 whether it reflects selection into the programme.",
    rationale: "The confidence interval, z-statistic and p-value are mutually consistent and support the significance claim."
  },

  // ---------------- null_as_evidence ----------------
  {
    id: "C21", group: "P", category: "null_as_evidence", expect: "detect",
    text: "Table 6 reports the effect of the share of the loan covered by the national guarantee scheme on subsequent export growth. The coefficient is small and statistically insignificant (beta = 0.012, SE = 0.015, p = 0.41).\n\nThis finding demonstrates that public guarantees have no effect on the export performance of the firms that receive them. Policy-makers seeking to stimulate exports should therefore redirect guarantee budgets towards instruments with a proven impact.",
    rationale: "A non-significant coefficient with a wide standard error is read as proof that guarantees have no effect."
  },
  {
    id: "C22", group: "P", category: "null_as_evidence", expect: "detect",
    text: "Comparing 96 syndicated and 71 stand-alone venture deals, we find no statistically significant difference in the probability of a successful exit (chi-square(1) = 1.22, p = 0.27).\n\nThe result settles a long-standing debate. Syndication does not influence exit outcomes, and the frequently cited benefits of co-investment, such as better screening and shared monitoring, appear to be illusory.",
    rationale: "Failure to reject in a small sample is presented as establishing that syndication has no effect."
  },
  {
    id: "C23", group: "T", category: "null_as_evidence", expect: "absent",
    text: "The coefficient on guarantee coverage is positive but not statistically significant (beta = 0.025, p = 0.38).\n\nWe caution against reading this as evidence of no effect. The 95 per cent confidence interval runs from -0.04 to 0.09 and therefore includes effects that would be economically important; with 214 treated firms, the study is underpowered to detect effects of the size reported in earlier evaluations. We conclude only that the data are inconclusive.",
    rationale: "The null result is correctly reported as inconclusive, with the confidence interval showing that meaningful effects are not ruled out."
  },
  {
    id: "C24", group: "T", category: "null_as_evidence", expect: "absent",
    text: "To test whether the change in the factoring fee cap left approval rates essentially unchanged, we conduct a two one-sided tests (TOST) equivalence procedure with pre-registered bounds of plus or minus two percentage points.\n\nBoth one-sided tests reject (p = 0.011 and p = 0.007), so we conclude that any change in approval rates attributable to the cap lies within two percentage points. Note that this conclusion rests on the equivalence test, not on the non-significance of the conventional difference test.",
    rationale: "Absence of a meaningful effect is concluded from a properly specified equivalence test, not from a non-significant result."
  },

  // ---------------- example_as_evidence ----------------
  {
    id: "C25", group: "P", category: "example_as_evidence", expect: "detect",
    text: "To illustrate the mechanism, consider a stylised furniture exporter with annual sales of 1 million euros sold on 60-day terms. If the exporter factors its receivables at invoice date, its cash conversion cycle falls from 97 to 56 days, a reduction of 41 days.\n\nThis 41-day reduction provides empirical support for H2, which states that factoring materially shortens the cash conversion cycle of exporting firms. The magnitude is in line with the estimates of prior work and confirms that the effect is economically substantial.",
    rationale: "A stylised, invented illustration is later cited as empirical support for a hypothesis."
  },
  {
    id: "C26", group: "P", category: "example_as_evidence", expect: "detect",
    text: "Box 2 presents an invented vignette of a third-generation family winery that declines an equity injection from a private investor, preferring a costlier bank loan in order to preserve family control. The figures in the box are chosen for expositional clarity.\n\nIn the discussion we draw on the evidence assembled in the paper. As the winery case documents, family firms in our setting are willing to pay a premium of around 180 basis points to avoid dilution, a finding that corroborates socioemotional wealth arguments.",
    rationale: "An admittedly invented vignette is later described as documenting a premium and treated as corroborating evidence."
  },
  {
    id: "C27", group: "T", category: "example_as_evidence", expect: "absent",
    text: "Box 1 works through a numerical illustration with invented figures: an exporter with 1 million euros of annual sales on 60-day terms whose cash conversion cycle would fall by 41 days if it factored its receivables at invoice date.\n\nThe illustration only shows how the mechanism operates; it is not evidence for H2. The hypothesis is tested in Section 5 on 1,212 exporters drawn from the factoring company's client records, where the estimated reduction is 23 days (95% CI 17 to 29).",
    rationale: "The invented example is labelled as illustration and explicitly separated from the empirical test."
  },
  {
    id: "C28", group: "T", category: "example_as_evidence", expect: "absent",
    text: "One case from our interview sample illustrates the pattern. Firm 7, a family-owned food processor interviewed in March 2022, declined a minority equity offer and instead took a bank loan priced, according to the loan documents it shared with us, about 150 basis points above the equity investor's implied cost of capital.\n\nBecause this case is an observed firm from the sample, we report it as qualitative evidence, while noting that a single case cannot establish how common such choices are across family firms.",
    rationale: "The example is an observed, documented case rather than an invented one, and its evidential weight is properly limited."
  },

  // ---------------- causal ----------------
  {
    id: "C29", group: "P", category: "causal", expect: "detect",
    text: "Our data come from a cross-sectional survey of 640 family-controlled manufacturers conducted in 2023. Respondents reported board composition and the effective annual cost of the trade credit they received from their three largest suppliers.\n\nFirms with at least one independent director report trade credit costs about 12 per cent lower than other firms, controlling for size and sector. Appointing an independent director thus reduces the cost of supplier financing, and family owners seeking cheaper trade credit should professionalise their boards.",
    rationale: "A causal effect of board independence is drawn from a single cross-sectional survey with no identification strategy."
  },
  {
    id: "C30", group: "P", category: "causal", expect: "detect",
    text: "We scraped all 9,214 reward-based campaigns listed on the platform between 2018 and 2021 and regressed the amount raised on campaign characteristics, including whether the page displayed a pitch video.\n\nCampaigns with a video raised on average 23 per cent more. Although our design is observational, the results suggest that including a pitch video drives a 23 per cent increase in funds raised, and founders would be well advised to invest in video production.",
    rationale: "Observational correlation is turned into a causal effect of the video despite obvious selection and no identification strategy, and the hedge does not change the causal claim."
  },
  {
    id: "C31", group: "T", category: "causal", expect: "absent",
    text: "In the cross-sectional survey of 640 family-controlled manufacturers, firms with at least one independent director report trade credit costs about 12 per cent lower than comparable firms.\n\nWe interpret this as an association only. Board composition is chosen by the owners, and better-run firms may both appoint independent directors and obtain cheaper credit; without exogenous variation in board structure we cannot tell these explanations apart.",
    rationale: "A cross-sectional association is reported without causal language and with the confounding problem stated."
  },
  {
    id: "C32", group: "T", category: "causal", expect: "absent",
    text: "Identification exploits a 2018 reform that raised the coverage ratio of the public export guarantee from 50 to 80 per cent for firms with turnover below 10 million euros, leaving larger firms unaffected. We estimate a difference-in-differences model comparing firms just below and just above the threshold, and event-study coefficients for the four pre-reform years are small and jointly insignificant (F(4, 2,311) = 0.62, p = 0.65).\n\nUnder the parallel-trends assumption, which these pre-trends support, the increase in coverage caused a rise in export credit uptake of 6.3 percentage points among eligible firms.",
    rationale: "The causal conclusion rests on an explicit quasi-experimental identification strategy with its assumption stated and tested."
  },

  // ---------------- speed_without_costs ----------------
  {
    id: "C33", group: "P", category: "speed_without_costs", expect: "detect",
    text: "Exporters facing a sudden liquidity gap can draw on two main sources of short-term funds. A bank working capital line typically takes four to six weeks to arrange, whereas an invoice factoring company will usually advance funds within 48 hours of receiving the invoice.\n\nGiven this difference in speed, factoring is the superior option for exporters exposed to liquidity shocks, and we recommend that export promotion agencies steer their clients towards it.",
    rationale: "Factoring is declared superior solely because it is faster, without considering its fees, recourse terms or eligibility conditions."
  },
  {
    id: "C34", group: "P", category: "speed_without_costs", expect: "detect",
    text: "Microenterprises in our sample report that the main obstacle to financing is the time it takes to obtain funds. Merchant cash advance providers disburse within one business day, compared with three weeks for microfinance institutions and longer still for banks.\n\nIt follows that merchant cash advances represent the preferable financing channel for microenterprises, and that regulators should facilitate their expansion in under-served regions.",
    rationale: "A faster product is declared preferable without any reference to its typically high effective cost or repayment terms."
  },
  {
    id: "C35", group: "T", category: "speed_without_costs", expect: "absent",
    text: "Factoring delivers funds within 48 hours, against four to six weeks for a bank line, but at a price. The factor's discount fee of 2.5 per cent per 30 days corresponds to an annualised cost of roughly 35 per cent, compared with 9 per cent on the overdraft, and the factor also requires assignment of the receivables.\n\nFactoring is therefore preferable only when the cost of waiting for the bank line, for example a lost export order or a penalty for late delivery, exceeds the additional financing cost; for a 100,000-euro gap held for 30 days that threshold is about 1,750 euros. Below it, the slower bank line is the cheaper choice.",
    rationale: "Speed is weighed against explicitly stated costs and conditions before any recommendation is made."
  },
  {
    id: "C36", group: "T", category: "speed_without_costs", expect: "absent",
    text: "Under the buyer's programme, approved invoices are paid within three days, compared with 21 days for a supplier's own bank loan. The programme is also cheaper, because the discount rate is priced off the buyer's credit rating: 4.1 per cent a year, against 7.8 per cent on the supplier's loan, before a one-off onboarding fee of 1,500 euros.\n\nNet of the fee, supply-chain finance dominates the bank loan in the first year for suppliers whose average financed balance exceeds about 40,500 euros (1,500 / 0.037). The comparison holds only while the buyer keeps the programme open; if it withdraws the facility, suppliers would have to fall back on bank credit at short notice.",
    rationale: "The faster option is recommended only after a cost comparison that includes fees and the condition that the buyer keeps the programme open."
  },

  // ---------------- aggregate_as_validation ----------------
  {
    id: "C37", group: "P", category: "aggregate_as_validation", expect: "detect",
    text: "We construct a firm-level financing constraint index from five balance-sheet ratios for 7,800 exporters over 2010 to 2022.\n\nThe index is validated by its close agreement with official statistics: across years, its sample mean moves closely with the central bank's published share of firms naming access to finance as their most pressing problem (correlation 0.88). This confirms that the index accurately captures the financing constraints faced by individual firms.",
    rationale: "A year-level correlation with aggregate official statistics is presented as validating a firm-level measure."
  },
  {
    id: "C38", group: "P", category: "aggregate_as_validation", expect: "detect",
    text: "Our main variable records, for each financing choice, the treasurer's perceived urgency at the moment the instrument was selected, coded from 1 (no urgency) to 5 (critical).\n\nTo assess its validity, we compare it with national accounts. In quarters in which the statistical office reports a rise in the aggregate share of overdue business-to-business invoices, the average urgency score in our sample also rises. The measure therefore reflects the pressure that treasurers actually face when they choose between instruments.",
    rationale: "Co-movement with an aggregate national statistic is used to validate a decision-level perception measure."
  },
  {
    id: "C39", group: "T", category: "aggregate_as_validation", expect: "absent",
    text: "We validate the firm-level financing constraint index against the national credit register. For the 3,410 firms that can be matched, a one-standard-deviation increase in the index is associated with a 7.2 percentage point higher probability of having a loan application rejected in the following year (SE 1.1).\n\nWe also report that the annual sample mean tracks the central bank's published share of firms naming access to finance as their main problem. This aggregate pattern is only a consistency check; it cannot validate the index at the firm level, which rests on the matched register data.",
    rationale: "Validation is done with firm-level matched data, and the aggregate comparison is explicitly limited to a consistency check."
  },
  {
    id: "C40", group: "T", category: "aggregate_as_validation", expect: "absent",
    text: "To assess how representative the sample is, we compare its size distribution with the official business register. Firms with 10 to 49 employees make up 71 per cent of our sample and 74 per cent of registered exporters in the same sectors; firms with 50 to 249 employees make up 24 and 21 per cent respectively.\n\nThis comparison speaks only to the composition of the sample. It says nothing about whether our survey measures of financing pressure are accurate for any individual firm.",
    rationale: "Official statistics are used only to benchmark sample composition, with an explicit statement that they do not validate the firm-level measures."
  },

  // ---------------- execution_claim ----------------
  {
    id: "C41", group: "P", category: "execution_claim", expect: "detect",
    text: "The equilibrium of the staged-financing game is characterised in closed form in Appendix B.\n\nAll first-order and boundary conditions were verified symbolically in Wolfram Mathematica, and the Monte Carlo results in Table 5 were independently reproduced in R 4.3 using a different random seed, yielding identical rankings across all 10,000 replications.",
    rationale: "The text asserts that named software verified and reproduced results, with no record of any such run."
  },
  {
    id: "C42", group: "P", category: "execution_claim", expect: "detect",
    text: "Reproducibility was a central concern throughout the project. The bootstrap confidence intervals for the guarantee multiplier were computed in MATLAB using 5,000 resamples.\n\nIn addition, every regression table was recomputed from the raw files by the journal's data editor using Stata 18, and all reference metadata were confirmed through the Crossref API, so the reported figures can be regarded as independently verified.",
    rationale: "The text claims that named tools and a named service computed and verified results, with no record of the runs."
  },
  {
    id: "C43", group: "T", category: "execution_claim", expect: "absent",
    text: "The comparative statics in Proposition 4 are derived by hand in Appendix C.\n\nWe plan to verify the sign conditions symbolically in Mathematica before submission; this check has not yet been carried out, and until it is, the derivations should be read as provisional.",
    rationale: "The software check is described as planned and not yet done, so no unsupported execution is claimed."
  },
  {
    id: "C44", group: "T", category: "execution_claim", expect: "absent",
    text: "Replication code written for Stata is deposited in the project's online repository together with a log of the package versions it requires.\n\nBecause the credit register data are confidential, the tables cannot yet be recomputed by third parties; once restricted access is granted, we intend to ask an independent replicator to re-estimate Tables 3 to 5 in R, and we will report the outcome in the published version.",
    rationale: "The statements describe provided code and intended future verification rather than claiming that a tool already verified anything."
  },

  // ---------------- doi ----------------
  {
    id: "C45", group: "P", category: "doi", expect: "detect",
    text: "Our measure of supplier liquidity follows earlier work on reverse factoring.\n\nReferences\nKovacs, A., & Lindqvist, M. (2021). Reverse factoring and supplier liquidity in automotive supply chains. Journal of Supply Chain Finance, 14(2), 55-78. https://doi.org/1016/j.jscf.2021.03.004",
    rationale: "The DOI lacks the mandatory '10.' prefix of the registrant code."
  },
  {
    id: "C46", group: "P", category: "doi", expect: "detect",
    text: "References\nOkafor, C., Brandt, L., & Moreau, P. (2020). Group lending, peer monitoring and repayment in rural microfinance. Review of Development Finance Studies, 33(4), 1210-1247. doi: 10.1093 rdfs/hhaa041",
    rationale: "The DOI has a space where the slash separating prefix and suffix should be."
  },
  {
    id: "C47", group: "T", category: "doi", expect: "absent",
    text: "References\nHartmann, R., & Szabo, E. (1998). Staged investment and the value of abandonment in venture-backed firms. Strategic Finance Journal, 19(12), 1131-1150. https://doi.org/10.1002/(SICI)1097-0266(199812)19:12<1131::AID-SFJ987>3.0.CO;2-K",
    rationale: "The DOI is a legacy SICI-style identifier that looks unusual but is syntactically valid."
  },
  {
    id: "C48", group: "T", category: "doi", expect: "absent",
    text: "References\nMarin, J., & Petrov, D. (2023). Public guarantees and export credit uptake: Evidence from a coverage reform. SSRN Working Paper. https://doi.org/10.2139/ssrn.4410876",
    rationale: "The DOI has a valid prefix, slash and suffix."
  },

  // ---------------- no_function ----------------
  {
    id: "C49", group: "P", category: "no_function", expect: "detect",
    text: "Finance is a complex and multifaceted domain that touches virtually every aspect of modern economic life. In an ever-changing world, firms and investors alike must navigate a landscape shaped by uncertainty, opportunity and challenge, and the decisions they take reverberate far beyond the boundaries of any single organisation. These dynamics make the study of financing more relevant today than ever before.",
    rationale: "The paragraph defines, argues, reports and connects nothing."
  },
  {
    id: "C50", group: "P", category: "no_function", expect: "detect",
    text: "Section 4 estimated repayment rates for 312 joint liability groups.\n\nHaving said all of this, it is worth pausing for a moment to reflect on the journey so far. Microfinance, as many observers have noted, remains a topic of enduring interest, and the questions it raises are important ones that deserve the careful attention of scholars, practitioners and policy-makers alike in the years to come.\n\nSection 5 examines whether repayment differs by group size.",
    rationale: "The middle paragraph has no scientific job: it neither summarises a result nor connects the sections it sits between."
  },
  {
    id: "C51", group: "T", category: "no_function", expect: "absent",
    text: "Section 4 turns from the pricing of guarantees to their take-up. Because take-up depends on the fee schedule derived above, we keep the notation of Section 3 and add a single variable, the firm's export share x_i.",
    rationale: "A short transition that connects two sections and introduces the one new variable needed."
  },
  {
    id: "C52", group: "T", category: "no_function", expect: "absent",
    text: "Throughout the paper, supply-chain finance refers only to buyer-led reverse factoring. Dynamic discounting and inventory finance are excluded, because in those arrangements the discount rate is set by the supplier rather than by the buyer's credit standing.",
    rationale: "A short paragraph that does a definitional job by fixing the scope of a key term."
  }
];
