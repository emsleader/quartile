# Adversarial Scientific Reviewer (1.0.0)

Tool: `adversarial_scientific_reviewer` · Code: `core/adversarial/` (`math.js`, `reviewers.js`, `index.js`) · Schema: `schemas/adversarial_issue.schema.json` · Tests: `tests/adversarial/`

A hostile but fair review committee. Its job is to find every defensible reason a qualified reviewer could reject or substantially revise a manuscript. It does not defend the author's theory, and it does not look for reasons to publish. Earlier internal approvals are not evidence.

It builds on existing Quartile code: the editor's contribution and novelty detectors, `check_statistics` (p-value recomputation), `number_registry` (matching reported numbers to output), `verify_references_live` and `literature_overlap` (Crossref, OpenAlex), and the redundancy detector. It adds its own formal-math engine and the reviewer passes.

## Reviewer passes

Each pass sees only the manuscript and its own inputs. No pass sees author defences, earlier scores, approvals or another pass's findings. Findings are aggregated after all eight have run.

| Pass | Checks (check id) |
|---|---|
| R1 Handling Editor | contribution statement; publication justified only by future research; length; abstract length; empirical results without a methods section |
| R2 Theoretical Originality | novelty claims without the closest established concepts named and contrasted (critical when the central construct is claimed new); definitions that reuse an established concept's vocabulary without naming or citing it (possible renaming); theory development vs integration; profile key references not engaged; live OpenAlex search for the closest literature |
| R3 Mathematical and Formal Theory | propositions generalised beyond their stated conditions; joint probabilities written as products with no independence assumption; probabilities outside [0, 1] or read as money; mixed units; results without proofs; undefined symbols; numerical counterexample search on supplied formal claims |
| R4 Economics and Financial Theory | "faster is better" without pursuit or financing costs; preference conflated with optimal participation; no outside option; causal claims on associational evidence without identification |
| R5 Econometrics and Reproducibility | recomputed p-values and decision errors; "significant" at p ≥ .05; non-significant results read as no effect; small samples; multiple testing; reproduction of reported numbers by running supplied R or Python scripts; numbers reported but not reproduced |
| R6 Methodology and Measurement | constructed examples reported as empirical evidence (critical); no falsification criterion; no comparison with a simpler, equally informed method; unit of analysis; aggregate surveys presented as validation; circular classification |
| R7 Citation and Scientific Integrity | malformed DOIs; DOIs not found, metadata mismatch, retractions (Crossref); claim-level register with evidence classes F, AM, WP, A, T, S, N, C; contradicted or unaddressed claims; quantitative claims supported at abstract level only; statements that a tool was run with no successful run in the execution log |
| R8 Academic Writing and Argumentation | a table of every paragraph (functions, central claim, evidence, links to neighbours); paragraphs without a scientific function; acronyms before definition; repetition that loses little if cut |

## Rules the code enforces

- **Mathematics.** A statement is never "verified" by the search. A counterexample refutes it and is labelled an *analytical demonstration (constructed parameter values), not an empirical observation*. Finding no counterexample is reported as such, with the region and the number of points tested. Only a proof verifies.
- **Evidence classes.** F, AM or WP require a supplied passage. Without an evidence register, cited claims are class N, or T when only Crossref metadata matched. Abstract-level support is never counted as full-text verification.
- **Integrations.** Every call is logged with its status. Only entries with status `success` count as used. Services without a connection from the server (Scite, Consensus, Elicit, SciSpace, Semantic Scholar, Unpaywall, Paperpal, Zotero, Wolfram, SymPy) are logged as `not_available` when requested, never as used.
- **Scores.** The score is type-specific (theoretical and methodological weights: originality 20, coherence 20, validity 20, measurement 15, literature 10, empirical 10, writing 5). Each criterion is 100 minus listed penalties (critical 50, major 20, moderate 7, minor 2), and each penalty names its issue id. Readiness is reported separately. The score is not a probability of acceptance, and `requested_score` is ignored.
- **Second review.** Pass the earlier issues as `previous`. The check behind each issue is rerun on the revised text, and each issue is classed as follows:
  - `resolved`: the check no longer fires.
  - `acknowledged`: the passage remains, with an explicit limitation.
  - `not_resolved`: the same passage still fails.
  - `reworded_not_resolved`: the wording changed but the check still fires.
  - `not_retested`: a mathematical claim was not supplied again for re-testing.
- **Outputs.** `out_dir` gets a new folder `<version_id>_<timestamp>` holding the fourteen required files plus `Claim_Level_Citation_Register.csv`. Files are created with exclusive flags and never overwritten.

## Profiles for a specific manuscript

A profile adds competing concepts, key references that must be engaged, and stress questions with search patterns. The located passages and related issues are reported for reviewer judgement. Keep profiles for unpublished work outside the repository, for example `$QUARTILE_HOME/adversarial/<name>.json`, and pass them with `profile_path`.

```json
{ "name": "example", "key_references": ["Gatchev"], "competing_concepts": [{ "name": "temporal fit", "terms": ["timely"], "refs": ["Ojong"] }],
  "stress_questions": [{ "id": "Q1", "question": "Is the construct distinct from financial flexibility?", "look_for": "flexib" }] }
```

## Acceptance tests

`npm run test:adversarial` builds a synthetic paper with the ten required defects and a corrected version, then checks:

- Each defect is detected, with an objection, evidence, correction, consequence and verification procedure.
- The corrected paper triggers none of the defect checks.
- Real fixes are resolved, while rewording and untested mathematical fixes are not.
- The score cannot be requested.
- Only integrations that ran are reported as used.
- Replication output is compared with the reported numbers.
- Outputs are never overwritten.
- Every issue matches the schema.

Crossref and OpenAlex are stubbed in the tests.

## Limits

The checks are rule-based. They find the defects they are written for and miss problems that need subject expertise, so the absence of an issue is not evidence of correctness. Formal claims must be supplied as expressions with domains: the tool does not read equations from prose into testable form. The DTU stress questions are kept as a private profile, and the questions that need judgement are listed, not answered.
