# Architecture: author identity and knowledge-first editorial engine (0.23.0)

Quartile never writes prose. Candidate text comes from the author, a human editor, the client assistant or a configured local model; Quartile records it, checks it, routes it for review and approval, and logs every step.

## Layers

| Layer | Modules (`core/…`) | Tools |
|---|---|---|
| Identity and storage | `author/auth.js` (OS-account binding, bearer tokens over HTTP, path containment), `author/store.js` (versioned profile, schema v2, 0600 files, lock, rollback, export, delete) | `author_profile_*` |
| Context | `author/context.js`, `author/precedence.js`, `author/adapt.js` (shrinkage towards Q1 reference values) | `author_context_select` |
| Learning | `author/tracked.js` (WordprocessingML reader), `author/learn.js` (observations per document, proposals, author feedback), `author/calibrate.js` | `author_style_*`, `calibrate_profile` |
| Knowledge and reasoning | `author/knowledge.js` (KnowledgeMap), `author/consistency.js`, `author/redundancy.js`, `author/graph.js`, `author/semantic.js` | `knowledge_extractor`, `argument_consistency`, `redundancy_detector`, `knowledge_graph`, `*_check` |
| Integrity gate | `author/gate.js` on top of `author/integrity.js` (which builds on `verify_rewrite`) | `scientific_integrity_check` |
| Revision workflow | `author/revise.js`, `author/review.js`, `docx/edit.js` | `academic_revision`, `revision_review`, `revision_approve`, `revision_rollback`, `revision_audit`, `authorship_provenance` |
| Review | `author/panel.js` on top of `committee_review` | `scientific_review_panel` |
| Validation | `validation/index.js` | `validation_run` |
| Detector research (isolated) | `detector/reliability.js`, `detector/reports.js`, `detector/aisignal.js` | `detector_reliability_audit` (alias `detector_reliability`), `ai_style_check` `signal` |

## Revision flow

1. **Plan** (`academic_revision`, action plan): passages with SHA-256 checksums; KnowledgeMap; consistency and redundancy findings; a decision per passage (KEEP, CLEAN, RECONSTRUCT, REVIEW, LOCK; headings and disclosure statements are LOCK). Without a bound profile the plan returns findings only and stores nothing.
2. **Apply**: each candidate names its passage, the passage checksum it was written against, a reason and its real contributor. Stale checksums, KEEP and LOCK passages are refused. The gate runs every check; a failure keeps the original, new content becomes a proposal.
3. **Independent review** (`revision_review`): RECONSTRUCT and REVIEW candidates go to a reviewer who is not the producer and who sees the original, the candidate and the KnowledgeMap items only. An objection returns the passage to REVIEW.
4. **Approval** (`revision_approve`): bound to the candidate checksum; recorded as "USER DECISION — date — approver: decision".
5. **Export, audit, rollback, provenance**: new files only; every unit auditable; exact rollback; per-passage provenance class from the audit.

Autonomous mode (D8) accepts only routine CLEAN changes that pass every check, and RECONSTRUCT clarity changes after an independent review. Substantive changes and REVIEW passages always wait for the author.

## Isolation rule (DET-00)

Nothing in the revision, author, proofreading or factory decision paths imports `core/detector/` or reads an AI-style score or band. `tests/author/g-detector.test.js` enforces this statically (T36) and at run time (T22).
