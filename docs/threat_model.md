# Threat model: author identity, revision and detector modules (draft, PRV-08)

Draft for owner review with the implementation plan. Each threat lists the asset, the mitigation and the test that must cover it. Tests marked *planned* are in the commit order of `docs/author_identity/implementation_plan.md`.

| # | Threat | Asset | Mitigation | Test |
|---|---|---|---|---|
| 1 | Data at rest read by another local user or process | profile, samples, revisions, provenance | storage under `$QUARTILE_HOME/author/<author>`, outside any repository; files 0600, folders 0700; no sample text stored, only measures and checksums | planned: permissions test |
| 2 | Data at rest on a shared or hosted server | same | identity tools refused unless stdio or a bearer token bound to one author (`E_AUTH_REQUIRED`) | T12 (partial today: `RENDER` refusal) |
| 3 | Data in transit to external services | manuscript text, profile | external processing off by default; per-destination authorisation recorded in the profile; tools that use the network (`verify_references_live`, `grammar_check`, `literature_overlap`) check the register | T20 (planned) |
| 4 | Cross-author access, forged `author_id` | other authors' profiles | caller-supplied `author_id` ignored unless it equals the bound author (`E_CROSS_AUTHOR`) | T13 (planned) |
| 5 | Path traversal, arbitrary file reads | file system | ids restricted by pattern; every path resolved and contained; `import_path` and manuscript paths limited to allowed folders | adversarial path test (planned; id patterns tested today) |
| 6 | Prompt or profile injection: text in a profile or manuscript that tries to act as an instruction | assistant behaviour, profile integrity | profile and manuscript text treated as data; never concatenated into server instructions; only `effective_rules` values are returned, labelled with their level and source | adversarial injection test (planned) |
| 7 | Concurrent updates corrupt the profile | profile versions | atomic write (tmp + rename, today); lock file with stale timeout (planned) | concurrency test (planned) |
| 8 | Malicious manuscripts: zip bombs, macros, symlinks, oversized XML | process, file system | DOCX read with size limits; macros never executed; archives extracted without following symlinks; entries outside the target folder refused | adversarial archive test (planned) |
| 9 | Dependency supply chain | everything | licence and lock-file checks in CI (today); no new runtime dependency planned; optional local model only when the author installs it; `c8` dev dependency only | `check:licences` (today) |
| 10 | The real profile or manuscripts enter Git, fixtures, packages or logs | author privacy | synthetic fixtures; pre-commit hook for the owner's identifiers outside the credit allow-list; bundle build copies no `$QUARTILE_HOME` content | T11 (today for manuscript leaks); hook test (planned) |
| 11 | Misuse for authorship misrepresentation: presenting assisted or generated text as original | research integrity | provenance never upgrades generated or AI-assisted text to `original_author`; unknown stays unknown; disclosure report never understates recorded assistance; file metadata never written | T34, T35, T39, T40 (planned; T39 is met today by `file_check` being read-only) |
| 12 | Detector evasion: using detector output to steer rewriting | research integrity | Module 13 isolated by folder; static import check and runtime guard; no feature attribution; no score-driven loop | T22 (today), T36 (static today, runtime planned) |
| 13 | Silent change to disclosure, ethics, funding or conflict-of-interest statements | integrity | those sections are always LOCKED; any candidate there returns `E_LOCKED` | T23 (planned; LOCK heuristics today) |
| 14 | Stale or replayed approvals | manuscript integrity | approvals bound to the candidate SHA-256 and the source checksum; mismatch → `E_STALE_CHECKSUM` | T16 (planned) |
| 15 | Rollback that regenerates text instead of restoring it | manuscript integrity | the audit stores the exact original; rollback returns it and verifies its SHA-256 | T15 (today) |
