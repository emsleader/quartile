# Adversarial reviewer: validation record

The test sets are software tests on synthetic text, not scientific validation. Detection is heuristic: a flag is a reason for a person to look, and the absence of a flag shows nothing.

| Set | Written by | Cases | Role | Sensitivity | Specificity |
|---|---|---|---|---|---|
| Acceptance (`tests/adversarial/acceptance.test.js`) | check author | 10 defects + corrected paper | development | 10/10 | corrected paper: 0 defect checks |
| Holdout 0 (`holdout/cases.js`) | check author, frozen before first run | 40 scored + 5 ambiguous | not independent | 22/22 | 18/18 |
| Blind 1 (`holdout/blind_cases.js`) | separate agent, no access to the checks | 45 | first run, then **used for tuning** | first run 10/28 (0.357); after tuning 23/28 | 17/17 |
| **Blind 2** (`holdout/blind2_cases.js`) | separate agent, no access to checks or earlier cases | 52 | **holdout, run once, not used for tuning** | **16/26 (0.615; 95% Wilson 0.425–0.776)** | **25/26 (0.962; 0.811–0.993)** |

On blind 2, the following were missed. Generalisations of results derived under conditions (2/2). Probability outside [0, 1] stated as a model output, and probabilities summed into euros (2/2). Independence assumed for suppliers sharing a buyer (1/2). Significance from a z-statistic (1/2). An invented vignette described as "documenting" a premium (1/2). A causal effect from observational correlation (1/2). A faster product declared preferable (1/2). Aggregate co-movement used as validation (1/2). One false positive: an aggregate consistency check stated together with firm-level validation.

Blind 1 shows the main limitation. On text written without sight of the rules, the first run found about one defect in three, and tuning on that set raised its own score without showing better performance on new text. Blind 2 is the only unbiased estimate so far. A new blind set is needed after any further change to the checks.
