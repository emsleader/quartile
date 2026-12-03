# Apache screening workspace — install and use

## Install
1. Copy the new and changed files into the Quartile repository (see the list at the end), then run `npm ci` and `npm test`.
2. Hosted server: nothing else to do. `node mcp/server.js --http` now also serves the reviewer page at `https://<server>/screen/`.
   Set `QUARTILE_SCREENING=0` to switch the page off.
3. Local only: `node scripts/screening-web.js --port 8790`, then open `http://localhost:8790/screen/`.

## Workflow (example: SLR2)
1. Import the records: `library_import` with the RIS file and `collection: "SLR2"`.
2. Create the project: `screening_project` action `create`, review `SLR2`, preset `slr2`.
3. Add reviewers: `screening_project` action `add_reviewer` (reviewer `SMA`, role `owner`; reviewer `R2`, role `reviewer`, `show_suggestions: false`).
   Each call returns a token once. Send each reviewer the link `https://<server>/screen/?t=<token>`.
4. Calibration: `screening_project` action `sample`, name `calibration`, n 48, seed 20261203. Both reviewers screen this sample blind
   (type `calibration` in the sample box on the page). Export with `library_screening` action `export` and run
   `Rscript scripts/screening-agreement.R file.csv SMA R2` for Cohen's kappa (target ≥ 0.70).
5. Suggestions: `screening_auto` action `run`. Review `screening_auto` action `list`.
   Objective exclusions (conference, preprint, editorial, not English, retracted) can be confirmed by the owner:
   `screening_auto` action `apply_objective`, reviewer `SMA` (preview), then again with `confirm: true`.
   Judgement suggestions are never recorded as decisions.
6. Screening on the page: I = include, U = unclear (full text), E = exclude, 1–9 = exclusion code, Enter = save and next.
7. 10 % verification: `sample`, name `verification-10pct`, percent 10, seed 20261204. The second reviewer screens it blind.
8. Conflicts: `screening_conflicts` action `list`, then `resolve` with `resolved_by`. Or use the Conflicts tab on the page (owner/adjudicator).
9. Unblind after both reviewers have finished: `screening_project` action `unblind`.
10. Export: `screening_export` with a path (Excel), and `library_screening` action `prisma` for PRISMA 2020 counts.

## Rules
- Decisions are always made by a named human reviewer. Rule suggestions are stored separately and marked as suggestions.
- A record that cannot be judged from the abstract goes to full text (Unclear), as the protocol requires.
- One primary code per exclusion, the first rule the record fails in the protocol order.
- Every change is in the audit log (who, when, before, after).

## Files
New: core/library/workspace.js, tools/screening_project.js, tools/screening_decide.js, tools/screening_auto.js,
tools/screening_conflicts.js, tools/screening_export.js, mcp/screening_web.js, app/screening.html,
scripts/screening-web.js, tests/phases/phase14-screening-workspace.test.js, changelog.d/screening-workspace.md, docs/SCREENING.md.
Changed: core/library/index.js (export), tools/_library.js (wsLib helper), mcp/server.js (mounts /screen).
