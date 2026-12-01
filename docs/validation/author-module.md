# Validation record: author identity module (0.23.0)

Run on 1 December 2026 in the development workspace (Linux), Node.js v22.23.4, R version 4.3.3 (2024-02-29). Package versions are those in `package-lock.json` at this commit; the module adds no dependency.

## What was run

| Suite | Result |
|---|---|
| `node scripts/lint.js` | 237 files parse |
| `npm test` (all suites, including `tests/phases/phase16-author.test.js`) | passed (27 phase test files) |
| `check:changelog`, `check:licences` | 81 tools listed; 348 bundled packages, all allowed licences |
| `test:stats` (statistics against R) | 15 functions, 2,201 cases, max absolute difference 3.53e-11 |
| `test:gold` | 39 cases, targets met |

`phase16-author.test.js` covers, with an invented author: import, versioning, provisional default, confirmation, refusal of inferred sensitive entries, rollback, export, delete, hosted-server refusal; precedence (instruction > journal > integrity > paper override > profile) and paper overrides that leave the profile unchanged; private entries kept out of manuscript context; the unchanged-text test in three modes; numbers, citations, equations and protected terms surviving every mode; "is associated with" never becoming "causes" and hedges not removed; "we" kept in co-authored text; a biography detail rejected from a manuscript edit; audit, approval and rollback (whole and per unit); argument order kept in Persian and Turkish note translations; calibration from original-author samples only with 20% held out and no sample text stored; paragraph decisions KEEP, CLEAN, RECONSTRUCT, REVIEW, LOCK and refusal to edit LOCKED paragraphs; detector reliability metrics on a constructed table; provenance records; the optional AI signal reporting "not fitted"; and the no-evasion rule (no code path rewrites text against a detector score).

## What was not validated

- **Voice fidelity.** No author-rated fidelity, held-out author samples or comparison with ordinary copy-editing has been run: no calibration samples from the author have been labelled yet. No fidelity number is reported.
- **AI signal.** No coefficients are fitted. `scripts/aisignal-fit.R` was run once on a synthetic table to check that it runs; that output is not a result and is not shipped. AUC and the false-positive rate on human academic text by non-native authors will be reported only after a labelled corpus exists.
- **Local perplexity.** The optional transformers.js path was not run here (the package and model are not installed); the test confirms that Quartile reports it as unavailable.
- **Detector reliability.** The tool was tested on a constructed table only. No detector has been benchmarked.
