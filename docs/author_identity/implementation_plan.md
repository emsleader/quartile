# Implementation plan: Persistent Author Identity and Knowledge-First Editorial Engine

Phase 1 deliverable (ARC-05) for the Team Edition specification. Status: **awaiting owner approval**. No large refactor starts before approval.

## 1. Repository state (ARC-01)

| Item | Value |
|---|---|
| `main` | 0.20.0 (commit a69cba0) |
| Open, unmerged, stacked | #23 `factory_run` (0.21.0) → #24 `house_style` (0.22.0) → #25 author identity (0.23.0, this branch) |
| Tools on this branch | 81 (69 on `main` + 12 in #25) |
| Runtime | Node 22, ES modules; R 4.3.3 for statistics; no new dependency in #25 |

The specification says the repository was last inspected at 0.20.0. Since then #25 already builds a first version of Modules 1, 2, 3, 7, 8, 9, 11, 12 and 13. This plan treats #25 as the starting point and lists what must change to meet the specification.

## 2. Gap analysis against #25

Legend: **met** (requirement and test in #25), **partial** (built, but short of the requirement), **new** (not built).

| Area | Requirement | Status in #25 | Work |
|---|---|---|---|
| Store | STO-01, STO-02, STO-04 | met | — |
| Store | STO-03 (three observations may propose, never promote) | new | `proposals` queue in the store; promotion only by `author_profile_update` with author confirmation |
| Store | STO-05 (`author.yaml`) | partial: separate files, nothing overwritten | read-only bridge: ethics/disclosure keep reading `author.yaml`; migration guide; optional import of its organisations as private `confirmed_biography` entries |
| Schema | §6.1 (2020-12, `schema_version`, `confidence ∈ [0,1]` + method, `privacy_class`, `enabled`, top-level sections) | partial: draft-07, confidence high/medium/low, `private` boolean, `disabled` | schema v2 with migration of existing v1 files on load (no data loss); Zod mirrors |
| Privacy | PRV-01 | partial: no Markdown export, no explicit `approve` | add Markdown export and `approve` action |
| Privacy | PRV-02 (0600/0700, locks) | partial: atomic writes and validation only | `fs.chmod`, lock file with stale-lock timeout |
| Privacy | PRV-03 (pre-commit hook) | new | hook scanning staged files for the owner's identifiers; see Decision D2 |
| Privacy | PRV-04 (authenticated context; `author_id` is not authentication) | partial: refused only when `RENDER` is set | identity bound to the local OS account: tools work only in stdio mode, or in HTTP mode with a bearer token mapped to one author; otherwise error `E_AUTH_REQUIRED`. `author_id` from the caller is ignored unless it matches the bound author |
| Privacy | PRV-05 (path traversal, cross-author, arbitrary reads, injection) | partial: id regexes | resolve and contain every path under `$QUARTILE_HOME/author/<bound author>`; `import_path` restricted to allowed folders; profile text never interpolated into instructions |
| Privacy | PRV-06 (deletion with retention rule shown first) | partial: deletes profile folder only | delete also revisions, provenance and calibration records of that author; two-step: preview → confirm |
| Privacy | PRV-07 (external transfer per destination, logged) | partial: off by default, no register | `authorised_processing` register in the profile; every network-using tool checks it |
| Privacy | PRV-08 threat model | new | `docs/threat_model.md` (draft in this phase) |
| Activation | ACT-01…13 | partial: context selection without reasons per entry; no audit of activation | reason per selected entry; activation record in the audit; `insufficient_data` / no-profile report |
| Identity | IDN-01…03 | partial | entries tagged as argumentation guidance; IDN-03 enforced by the gate (new claims, experiences → proposal) |
| Knowledge | KNW-01…06 (Module 4) | new | `knowledge_extractor`: deterministic extraction (claims by cue words, citations, numbers bound to the nearest variable, equations, definitions, hypotheses/propositions, limitations) + accepted candidate maps marked `candidate_interpretation`; KnowledgeMap stored per paper and used by the gate |
| Consistency | ARG-01…06 (Module 5) | new | `argument_consistency`: deterministic types (numbers across sections, expected vs realised, approval vs execution, availability vs usability, association vs causation, conceptual vs empirical, definition drift, hypothesis vs conclusion) + `semantic_requires_judgement` for the rest; GBER Episode B regression test |
| Redundancy | RED-01…05 (Module 6) | new | `redundancy_detector`: exact and lexical similarity (shingles from `voice.js`, `prose.js`), KnowledgeMap overlap; protected repetition classes; never deletes |
| Diagnosis | DIA-01…03 | partial: decisions exist, reasons are text, not finding IDs | decisions cite finding IDs from Modules 5–6 and the gate |
| Calibration | CAL-01, CAL-02 | partial: no permission/confirmation fields | sample metadata fields |
| Calibration | CAL-04 (Persian, Turkish segmentation) | new | segmentation rules for `fa` (؟ . ! ؛ and ZWNJ-aware words) and `tr` (dotted/dotless i casing) |
| Calibration | CAL-05 (split by source document, near-duplicate check) | partial: hash split by sample | split by `source_document`; shingle near-duplicate check across train/test |
| Calibration | CAL-06 (`insufficient_data`) | partial: warning only | documented minimums (Section 4) and `insufficient_data` |
| Revision | ARC-03, REV-01, REV-02, MCP-03 (plan/apply on `proofread_submission`, checksums) | partial: `academic_revision` is a separate engine, no plan/apply checksums | rebuild `academic_revision` as a mode layer over `core/proofread` plan/apply: plan returns passage IDs and SHA-256; apply rejects a candidate whose source checksum differs |
| Revision | REV-03, REV-06, T38 (DOCX XML-level edits, tracked changes) | new | `core/docx/edit.js`: run-merging and in-place `w:t` edits (method used for SLR1 on 28 Nov), optional `w:ins`/`w:del` with the real contributor |
| Revision | REV-04, REV-05, T24, T39 | partial | new output files with fixed names; `docProps` copied untouched; checksum test of the original |
| Gate | INT-01, INT-03, INT-06 (values bound to variables, units to quantities, denominators) | partial: multiset only | position-aware binding: each number tied to its nearest variable/noun phrase; swap test T3 |
| Gate | INT-02 (signs, operators) | partial | explicit operator sequence check |
| Gate | INT-05 (equations byte-identical) | partial | byte comparison of equation spans |
| Gate | INT-08 (citation attached to the same claim) | partial: order only | citation → sentence binding; moved citation → review |
| Gate | INT-10, INT-11, INT-15 (evidence classes, hypotheses, limitations) | new | bound to KnowledgeMap items |
| Gate | INT-18…20 | partial | route to Module 10; list every check and result |
| Review | IER-01…04 (Module 10) | new | `revision_review` input: reviewer identity and kind (author, named editor, configured process), fixed five questions; RECONSTRUCT/REVIEW candidates cannot be applied without it; the reviewer packet contains only original, candidate and KnowledgeMap items (T41) |
| Approval | APP-01…04, T16, T23 | partial: approval by unit, no checksum binding, disclosure lock only via LOCK heuristics | approvals bound to candidate SHA-256; stale rejected; `USER DECISION — date — author: decision` format; disclosure sections always LOCKED |
| Provenance | PROV-01…07, T34, T35, T40 | partial: document stages, not passages | per-passage records with the eight classes; report generated from the audit log (T40) |
| Audit | §21 fields, AUD-01…03 | partial | add missing fields (KnowledgeMap IDs, findings, review outcome, software version, previous revision) |
| Detector | DET-10 (report ingestion, e.g. Paperpal PDF) | new | PDF word colours and coordinates via `pdfjs-dist` (already a dependency) |
| Detector | DET-11, DET-12, T31, T32 | partial: label-table metrics | duplicate classes; identical-text alignment at 10/25/40 words; transitions; segment-level uncertainty |
| Detector | DET-13 (historical GBER case) | blocker | needs the two original reports; recompute, otherwise document the blocker |
| Detector | DET-14, DET-15 | partial | controlled-run register; reproducible report generator |
| Detector | ARC-06, T36 | partial: static test | runtime guard (Module 13 objects tagged; revision code refuses them) |
| Local AI signal | LOC-01…05 | partial: hook and R script, no coefficients | split by author and document; ROC-AUC with CI, precision, recall; blocker documented |
| Precedence | §24, PRC-03 | partial: conflicts resolved silently by rank | report every conflict between levels; integrity/privacy/provenance not overridable |
| MCP | §25 names | partial | see Section 3 |
| Tests | T1–T41, adversarial, TST-01 | partial: about half covered | full table in Section 5; coverage with `c8` (ISC) as a dev dependency |

## 3. Interfaces (MCP)

| Specification name | In #25 | Plan |
|---|---|---|
| `author_profile_load` | yes | keep |
| `author_profile_history` | action of `author_profile_load` | separate read-only tool |
| `author_profile_import` | action of `author_profile_update` | separate write tool |
| `author_profile_update` | yes | keep (edits only) |
| `author_profile_control` | actions switch_off/on, delete, set_default | separate tool: enable, disable, export, delete (preview/confirm) |
| `author_profile_rollback` | action | separate tool |
| `author_context_select` | yes | add reasons per entry |
| `author_voice_review` | yes | keep |
| `calibrate_profile` | yes | extend metadata |
| `knowledge_extractor` | — | new |
| `argument_consistency` | — | new |
| `redundancy_detector` | — | new |
| `academic_revision` (plan / apply) | yes, single call | rebuild as plan/apply over `proofread_submission` |
| `revision_approve`, `revision_rollback`, `revision_audit` | yes | checksum binding, more fields |
| `authorship_provenance` | yes (record/report) | per passage; read-only report + write via the revision pipeline |
| `detector_reliability_audit` | `detector_reliability` | rename (keep old name as alias for one release) |
| `scientific_integrity_check` | yes (not in the specification) | keep as the public face of the gate; Decision D5 |

Error codes (MCP-01): `E_AUTH_REQUIRED`, `E_CROSS_AUTHOR`, `E_PATH`, `E_SCHEMA`, `E_STALE_CHECKSUM`, `E_LOCKED`, `E_REVIEW_REQUIRED`, `E_APPROVAL_REQUIRED`, `E_INSUFFICIENT_DATA`, `E_EXTERNAL_NOT_AUTHORISED`, `E_DETECTOR_ISOLATION`.

## 4. Files

New: `core/author/knowledge.js`, `core/author/consistency.js`, `core/author/redundancy.js`, `core/author/review_gate.js` (Module 10), `core/author/auth.js`, `core/author/lock.js`, `core/docx/edit.js`, `core/detector/ingest.js`, `core/detector/align.js`, `core/detector/report.js` (Module 13 moved out of `core/author/` so the import boundary is a folder), `schemas/*.schema.json` (author_profile v2, knowledge_map, consistency_finding, redundancy_finding, revision, audit_record, provenance, detector_report) with `schemas/examples/`, tools named in Section 3, `docs/threat_model.md`, `docs/author_identity/{architecture,calibration,verification,provenance,detector_methodology,author_yaml_migration}.md`, `.githooks/pre-commit`, `tests/author/*.test.js` (one file per test group T1–T41 plus adversarial).

Changed: `core/author/{store,context,calibrate,integrity,revise,provenance}.js`, `core/proofread/index.js` (plan/apply hooks for profile context and the gate; existing behaviour unchanged when no profile is active), `core/aistyle.js` (no change in behaviour; `scoreAfterFixes` documented as informational, Decision D4), `tools/index.js` (no change expected), `package.json` (dev dependency `c8`), CI workflow (coverage and the T22/T36 gate).

Calibration minimums (CAL-06), proposed: per language and genre at least 5 independent source documents and 300 sentences in the training part, and at least 1 held-out document; below that, `insufficient_data`.

## 5. Commit order (each small, citing requirement IDs)

1. Schemas v2 + migration of v1 profiles (§6, STO-01) — T14.
2. Auth binding, path containment, permissions, locks (PRV-02, PRV-04, PRV-05) — T12, T13, adversarial path/concurrency.
3. Control tools, Markdown export, deletion preview/confirm, external-processing register (PRV-01, PRV-06, PRV-07) — T19, T20.
4. Pre-commit hook (PRV-03) — T11 (manuscript leak) and a hook test.
5. Context reasons, activation record, `insufficient_data` (ACT, CAL-06) — T17, T18.
6. Calibration metadata, document split, near-duplicates, fa/tr segmentation (CAL-01…05) — T10, T18.
7. Knowledge extractor + KnowledgeMap store (KNW) — T25 on synthetic manuscripts; the three reference manuscripts stay local (Decision D3).
8. Argument consistency incl. GBER Episode B (ARG) — T26, T27, T28, T37.
9. Redundancy detector (RED) — T29, T30.
10. Diagnosis citing finding IDs (DIA) — T1.
11. Gate: binding of numbers, units, denominators, operators, equations, citations to claims; evidence classes, hypotheses, limitations (INT-01…20) — T2–T8, rule table 100%.
12. Independent review and checksum-bound approvals (IER, APP) — T16, T23, T41.
13. `academic_revision` as plan/apply over `proofread_submission`; DOCX XML edits and tracked changes (ARC-03, REV) — T21, T24, T38, T39.
14. Passage-level provenance and audit fields (PROV, AUD) — T15, T34, T35, T40.
15. Detector module moved and extended: ingestion, duplicates, alignment, report, runtime isolation (DET, ARC-06) — T31–T33, T36.
16. Local AI signal: split by author/document, metrics with CI; blockers documented (LOC) — T22.
17. Documentation, validation record, list of unmet requirements; coverage gate in CI (TST-01).

All of this stays on the #25 branch (or a stack of branches after it) until the owner approves merging. Nothing is released or published.

## 6. `author.yaml` migration (STO-05)

`author.yaml` stays the source for the ethics dual-role check and for blinding in `file_check`; nothing in it is moved or overwritten. The author identity store reads it read-only to offer an import of its affiliations and business interests as private `confirmed_biography` entries (author confirms each). A guide in `docs/author_identity/author_yaml_migration.md` explains both files and which tool reads which.

## 7. Risks

| Risk | Mitigation |
|---|---|
| Deterministic checks give false confidence about meaning | NG-06 and INT-19 wording in every output; unresolved cases routed to review (INT-18) |
| Knowledge extraction by cue words misclassifies claims | `origin`, `confidence`, `review_status`; author approval before a map becomes the protected contract |
| The real profile leaks into the public repository | storage outside the repo, pre-commit hook, synthetic fixtures only, test T11 |
| The detector module drifts into tuning text | folder boundary, static and runtime guards (T22, T36), no feature attribution |
| Rebuilding `academic_revision` on `proofread_submission` changes existing behaviour | T21 regression tests on `proofread_submission` outputs before and after |
| Scope: about 40 tests and 15 modules | phased commits; each phase reviewable on its own |

## 8. DECISION REQUIRED

- **D1 Authentication model.** Proposed: identity tools work only in a local stdio install (the OS account is the author) or behind a bearer token mapped to one author. Approve?
- **D2 Pre-commit hook vs. the software's own credits.** The repository must carry your name and ORCID as the software author (LICENSE, CITATION.cff, README, package.json). The hook can only block the identifiers outside an allow-list of those files. Approve the allow-list?
- **D3 Reference manuscripts for T25.** ORBIT, GBER and the hotel paper are unpublished; they cannot be fixtures in a public repository. Proposed: synthetic fixtures in the repo, plus a local test run on the three manuscripts recorded in the validation record without their text. Approve?
- **D4 `scoreAfterFixes`.** `ai_style_check` returns this field and the app shows it. DET-00 forbids using it as a target; it is not used by any revision code. Keep it (labelled informational), or remove it in a breaking change?
- **D5 Tool names.** Keep `scientific_integrity_check` as an extra tool, and keep `detector_reliability` as an alias of `detector_reliability_audit` for one release?
- **D6 Team workflow (§30).** This work is done by one engineer; "two reviewers per pull request" cannot be met by me. Who reviews: you, or a named second reviewer?
- **D7 GBER historical case (DET-13).** Upload the two original Paperpal reports to recompute it, or record it as a blocker.
- **D8 Autonomous mode (owner note of 1 Dec 2026).** Proposed fifth mode of `academic_revision`: `autonomous`. The candidate text comes from the client assistant or an explicitly configured local model (ARC-04); Quartile never generates it. Applied automatically only when the paragraph is CLEAN, the edit is language-only, every gate check passes and no new content is detected. RECONSTRUCT candidates still need the independent review (IER-01); scientific changes still need the author's approval (§19). Learning from feedback follows STO-03: repeated approved corrections may propose a new preference, never apply it. "Intellectual" and "decision" profile entries come only from the author's own statements (NG-03). A detector colour is never a success criterion or a stopping rule (DET-00). Approve?
