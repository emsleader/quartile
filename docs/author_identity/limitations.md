# Limitations and items not implemented (0.23.0)

## Blocked by missing inputs

| Item | What is missing | What exists now |
|---|---|---|
| D10 on further editor files | Only one tracked editor file exists so far | Run locally on the SLR1 tracked revision (1 December 2026): 198 before/after pairs (40 grammatical, 24 lexical, 10 conceptual clarification, 9 substantive, 115 reference), 3 comments. No preference can be proposed until 3 independent documents agree; the held-out check needs at least 2. The run found that a deleted positionality sentence was classified as lexical; the classifier now treats removed sentences and disclosure, positionality, limitation and funding changes as substantive. |
| D7 GBER detector case | The original detector reports are not available | `detector_reliability_audit` (compare_versions, ingest_report) can recompute matched, kept and changed sentences and label changes once both reports are supplied. The figures 707 / 395 / 312 / 44.13% were **not** recomputed and are not confirmed. |
| Detector benchmark | No labelled corpus of texts of known origin | The accuracy, stability and agreement code is tested on constructed tables only. No detector has been benchmarked. |
| AI-signal model | No labelled corpus | No coefficients are fitted or shipped. The fitting script now splits by author and document. |
| D14 on real manuscripts | ORBIT, GBER, SLR1 and SLR2 are private and were not used in this workspace (D3) | `validation_run` has been run on synthetic passages only (see the validation record). Run it locally on the private manuscripts; the results stay on your computer. |
| Semantic engine with a model | No NLI or embedding model is installed | Semantic checks are deterministic rules plus optional recorded assessments; without an assessment the result is `review_required`, never a pass. |

## Known limits of what is implemented

- The integrity gate checks textual invariants. Passing it is not proof that the meaning is unchanged (INT-19); RECONSTRUCT and REVIEW candidates still need an independent review.
- The validation operators are synthetic edits with known labels. The gate was fixed after the first synthetic run found three defects, so the synthetic results are **in-sample** for those defects and overstate performance on new kinds of edit.
- The KnowledgeMap is cue-based. It misses claims stated without the usual cue words and can misclassify a sentence; candidate maps from an assistant are accepted only when every span and citation is found in the text.
- PDF report ingestion reads text colour only. Reports that mark words with background rectangles are not read; the tool says so when no coloured text is found, and unknown colours are never guessed.
- The simulated review panel is deterministic role checks. It is not a group of independent experts and not a journal decision.
- DOCX export edits whole paragraphs and keeps the first run's formatting; mixed formatting inside one changed paragraph (italic words, footnote references) is flattened to the first run's style, and paragraphs that already contain tracked changes are skipped.
- Identity over HTTP needs bearer tokens configured in `QUARTILE_AUTHOR_TOKENS`; the hosted Render server refuses the author tools.

## Not done (needs your approval)

Nothing was pushed, merged, released or deployed. PRs #23, #24 and #25 remain open; the 0.23.0 work is in local commits on `author-identity`.
