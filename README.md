<p align="center"><img src="assets/logo.svg" width="96" alt="Quartile logo"></p>

<h1 align="center">Quartile</h1>
<p align="center"><a href="https://doi.org/10.5281/zenodo.24443341"><img src="https://zenodo.org/badge/DOI/10.5281/zenodo.24443341.svg" alt="DOI 10.5281/zenodo.24443341"></a></p>
<p align="center"><b>Write at Q1. Keep every number.</b><br>Meaning-preserving academic editing, a simulated review committee and statistics checks for business, management, finance and economics research.</p>

---

Most AI editors make a manuscript sound fluent, and some of them quietly change it along the way: a number drifts, a citation disappears, "is associated with" becomes "causes". Quartile is built around the opposite rule. Every revision is checked against the original by a deterministic guard, and the original is kept whenever a number, citation, protected construct, name or causal claim would change.

## What it does

| Module | What you get | Needs AI? |
|---|---|---|
| Hallucination guard | Blocks revisions that add or change numbers, citations, protected terms, new names or causal wording, or add sentences | No |
| Desk-rejection screen | The five usual desk-rejection reasons (contribution, structure, writing, literature, fit), each with a fix | No |
| Statistics check | GRIM test of means against N (Brown & Heathers, 2017); statcheck-style recomputation of p from t, F, r, χ² and z; coefficient ÷ SE vs reported t, p and stars; impossible R², adjusted R², alpha, AVE, r and p; p-values clustered below .05; last-digit test; output fingerprints of Stata, R, SPSS, EViews, statsmodels, SmartPLS, AMOS/Mplus | No |
| Integrity screen (COPE-aligned) | Overlap with your earlier papers, sources and the local corpus, graded none / minor / substantial following the logic of the COPE flowchart on plagiarism in a submitted manuscript (doi:10.24318/cope.2019.2.1), with fixes and a cover-letter disclosure | No |
| References | Cited-but-missing, listed-but-uncited, recency, APA 7 style | No |
| Live reference check | Every DOI checked against Crossref: it resolves, title, year and first author match, no retraction, withdrawal or correction notice; DOIs suggested for references without one | No (internet) |
| Number registry | Every reported estimate, statistic and percentage matched to the R, Stata, SPSS, Python or EViews output you supply (rounding, dropped leading zeros, percentages, sign); untraced numbers, truncation and abstract numbers missing from the results are flagged | No |
| AI-style signal | A 0-100 score of surface patterns common in unedited AI prose, with the formula, each feature's share, paragraph hotspots and safe sentence-level fixes (see [docs/AI-STYLE.md](docs/AI-STYLE.md)) | No |
| Prose lint and readability | Redundancy, wordy phrases, needless variants, clichés, intensifiers, repeated words; Flesch, Flesch-Kincaid and Gunning fog. Word lists from proselint (BSD-3-Clause) and too-wordy, no-cliches, weasel-words (MIT), see [data/THIRD-PARTY.md](data/THIRD-PARTY.md) | No |
| Grammar | Open-source LanguageTool rules; each fix is a whole-phrase edit that passes the guard | No (internet) |
| Literature overlap | Exact 10-word phrases from your most distinctive sentences searched in the OpenAlex full-text index of published works | No (internet) |
| Statistics in R | SPSS-style procedures run in R: descriptives, frequencies, crosstabs (χ², Fisher, Cramér's V), t-tests (Welch, Student, Levene, Mann-Whitney, Cohen's d), one-way ANOVA (Welch, Kruskal-Wallis, Tukey), correlations with CIs, OLS (robust or firm-clustered SEs, fixed effects, weights, ANCOVA, β, VIF), logistic regression (OR, Nagelkerke R²), Cronbach's α, EFA (KMO, Bartlett), Shapiro-Wilk, survival (Kaplan-Meier, log-rank, Cox), EGBA evidence-graded bounds (paired cost difference, breakdown frontier, evidence ladder, related-party rerun), and a chart builder (error-bar, stacked, line with CI band, scatter/bubble, violin, density, coefficient, interaction, Kaplan-Meier, waterfall). CSV or SPSS .sav input; returns APA sentences, the R script and a reproducibility record that feeds the number registry | No (needs R) |
| Bounds and survey planning | `egba_bounds`: evidence-graded bounds for any arithmetic target, with survey (S) and interview (I) grades that can narrow but never overrule documentary evidence, conflicts reported, breakdown value. `egba_time`: bounds on financing-route activation times against the action window, with censoring and Manski bounds on the share usable in time. `survey_plan`: sample size per planned analysis (conjoint, t test, CFA per group, regression f², logistic EPV, correlation), finite population correction, invitations, survey length and k-anonymity. Each returns the R script and a reproducibility record | No (needs R) |
| Evidence ledger | One row per material claim with source, observation unit, period, value, unit and currency; evidence grade A-E and a separate status (OBSERVED, DERIVED, CONDITIONAL, NOT_IDENTIFIED); checks grade-source mismatches, missing calculations, assumptions marked observed, snapshots used as share or growth, service profit from company accounts, discontinuation from missing archive snapshots, related-party sources | No |
| Claim audit | Flags sentences that claim more than the evidence named in them can carry (snapshot as market share, preregistration after data exploration, service profit from company accounts, survival without a population at risk, asking prices as transactions, causal wording on descriptive data, model results as findings) | No |
| Data audit and power | Types, missing values, duplicate rows and ids, extreme values and non-numeric entries per column; sample size or power for t-tests, correlation, ANOVA, regression (f²), two proportions and survival (events by Schoenfeld) | No (needs R) |
| Submission readiness | A 0-100 score with every penalty and the formula listed; counts fixable problems, does not predict acceptance | No |
| Journal bank | Quartile, SJR, H-index and a 0-100 difficulty score within the subject category, from your own SCImago export | No |
| Issues list | Every problem listed first, each with a ready replacement; apply, ignore or comment per item | For language issues |
| Q1-Q4 style tiers | Argument, framing and rigor moves of papers at each tier, applied to edits without inventing content | Yes |
| Journal editor | Desk decision plus three reviewer reports (theory, methods, field) for a named journal; or a desk screen by the editor of each suggested journal | Yes |
| Idea → paper | Puzzle, claim, theory lens, hypotheses, identification, rival explanations, contribution and an introduction skeleton, citing only retrieved papers | Yes |

**What it cannot do.** It does not predict editorial decisions; the readiness score counts avoidable problems only. It cannot tell whether a person or an AI wrote a text: the AI-style signal measures patterns, and people trigger it too. A number's origin is shown only by matching it to the output you supply (number registry); without your log, the statistics check can only show whether numbers fit together. The overlap check covers the OpenAlex full-text index of scholarly works, not the whole web; journals run Crossref Similarity Check (iThenticate), which Quartile does not replace.

## OpenAlex key
Since 13 February 2026 OpenAlex requires a free API key; without one only a few requests a day are answered. Create an account at openalex.org, copy the key from openalex.org/settings/api and set it as `OPENALEX_API_KEY` (Render: Environment; local: an environment variable). The corpus build, the literature-overlap check and the style-profile script use it. Crossref (reference checks) needs no key.

## Benchmark
`node scripts/benchmark.js <folder>` runs on your own 30-50 papers (Markdown, text, PDF or Word). It injects a known error into each paper (a decision error in a test, a citation missing from the reference list, an abstract number with no source in the results, a generic AI-style paragraph), then reports for each module the share of injected errors found (recall) and the share of clean papers where the same alarm fires. The papers stay in the folder; only counts are written. It also reports the AI-style score distribution on your clean papers, for recalibrating the reference values.

## Three ways to use it

### 1. The web app (`app/index.html`)
The full interface. It runs as a claude.ai artifact, where it can ask Claude and search Q1 papers through the Elicit connector. Opened as a plain file in a browser, the deterministic checks work and the AI steps are disabled.

### 2. The MCP server (`mcp/`) for Claude, ChatGPT and other clients

```bash
npm install
node mcp/server.js        # stdio (Claude Desktop, Claude Code)
node mcp/server.js --http # Streamable HTTP on http://localhost:8787/mcp
```

**Tools:** `q1_style_guide`, `compare_style`, `integrity_screen`, `corpus_*` (local), `analyze_manuscript`, `desk_screen`, `check_statistics`, `check_references`, `verify_rewrite`, `apply_replacements`, `journal_lookup`, `journal_suggest`. **Prompts:** `q1_edit`, `journal_editor`, `idea_to_paper`. All tools are read-only and stateless; nothing is stored.

**Claude Desktop** (`claude_desktop_config.json`):
```json
{ "mcpServers": { "quartile": { "command": "node", "args": ["/path/to/quartile/mcp/server.js"], "env": { "QUARTILE_BANK": "/path/to/quartile/data/bank.json" } } } }
```

**Claude Desktop, one click:** download `Quartile.mcpb` from the latest release and double-click it (or Settings → Extensions → Install extension). Claude Desktop runs it with its own Node.js, and everything stays on your computer. Build it yourself with `scripts/build-mcpb.sh`.

**Claude Code:** `claude mcp add quartile -- node /path/to/quartile/mcp/server.js`

**claude.ai (custom connector) and ChatGPT (developer mode):** both need a public HTTPS URL. Run `node server.js --http` on a server, or expose your local port with a tunnel (for example `cloudflared tunnel --url http://localhost:8787`), then add `https://<your-host>/mcp` as the connector URL. In ChatGPT: Settings → Apps & Connectors → Advanced → Developer mode, then create a connector with that URL. Set `QUARTILE_TOKEN` to require `Authorization: Bearer <token>` for clients that can send headers. ChatGPT connectors support no authentication or OAuth, so for ChatGPT keep the URL private and stop the tunnel when you are done. Manuscripts you send pass through that server.

### Interactive result card
In clients that support MCP Apps (Claude and ChatGPT), the audit, desk screen, statistics, guard, reference and journal tools show a Quartile result card inside the chat instead of raw JSON. The card is self-contained and makes no network requests.

### Permanent hosting (one URL for Claude and ChatGPT)
Deploy the included `Dockerfile` to any container host. On Render: New → Blueprint → pick this repository (`render.yaml` is included). Render generates a random `QUARTILE_SECRET`, and the server then answers only at `https://quartile-mcp-xxxx.onrender.com/mcp/<QUARTILE_SECRET>` (copy the value from the service's Environment tab). Anyone without the full URL gets 404. Add that URL once:
- **ChatGPT:** Settings → Apps & Connectors → Advanced → Developer mode → Create, paste the URL, Authentication: No authentication.
- **Claude (claude.ai, desktop and mobile):** Settings → Connectors → Add custom connector, paste the URL.

The server stores no manuscripts, but they pass through the host you deploy to. The full-text corpus needs a persistent disk mounted exactly at `QUARTILE_CORPUS_DIR` (`render.yaml`: 5 GB at `/data/corpus`, Starter plan); attach the disk before setting the variable, or the container stops at start-up.

### 3. As a library
```js
const Q = require("./core/lib.js");
Q.verify(original, revised, ["financial flexibility"]);  // { pass, blocking, warnings }
Q.Stats.checkAll(text);                                   // statistics report
Q.analyze(text);                                          // full audit
```

## Q1 style profile
`data/style-profile.json` holds measurements of 501 abstracts from 76 Q1 journals (finance, small business and entrepreneurship, management; 2020 or later; the most-cited articles of each journal, at most 6-8 per journal), collected from OpenAlex by `scripts/build-style-brain.js` and the "Build Q1 style profile" GitHub Action. For each field and for 73 journals it stores the median and middle half of abstract length, sentence length and variety, active author voice ("we" or "I"), passive voice, hedges, causal verbs, stock words, numbers reported, how often the sample size is stated, and how often each rhetorical move (background, gap, aim, method, finding, implication) appears and opens or closes the abstract. No abstract text is stored, only these numbers and the DOIs of the measured papers. `compare_style` and the app's "Style compared with 500 Q1 papers" card compare a manuscript with this profile, and the AI edit, issue and idea prompts receive it as targets for the abstract.

## Private full-text corpus (local install)
With the Claude Desktop extension (or a local server), choose a **corpus folder**, for example a folder inside your Google Drive (Google Drive for desktop syncs it to your Mac). Then ask Claude to run `corpus_build`:
- Quartile downloads up to 500 open-access, Creative-Commons-licensed Q1 articles (finance, small business, management; 2019 or later; at most 6 per journal) as PDFs into that folder, in the background. You can also drop your own PDF, Word or Markdown papers into it.
- It extracts every section and writes `corpus-profile.json`: section shares, words per paragraph, citations per 1,000 words, sentence length, voice, hedging, causal verbs and how introductions open, by field.
- A **topic set** adds Q1 or Q2 articles on one subject or from chosen journals, for example `corpus_build` with `topic: franchising` and `query: franchising|franchisee|franchisor`, or with `issn`. Only open copies under a Creative Commons licence are taken, from a repository first; refusals are counted in `corpus_status`. The set has its own profile (`corpus_compare` with `field: franchising`) and never changes the general Q1 profile.
- `corpus_compare` compares a manuscript with it section by section; `corpus_search` finds the closest papers and passages (40-word snippets with DOIs); `corpus_originality` flags any sentence that repeats 8 or more consecutive words from a corpus paper.

The corpus is for **patterns only** (structure, proportions, moves, voice), never for wording. Full texts stay in your folder and are never uploaded; hosted connections cannot read your folder. The hosted server keeps its own temporary corpus, used only to publish the measured profile (`data/corpus-profile.json`) and the list of source papers (`data/corpus-sources.json`); `corpus_compare` uses that published profile everywhere. Text and data mining of lawfully accessible works for research is permitted in the EU (Directive 2019/790, Articles 3 and 4); respect each paper's licence for anything beyond private analysis.

## Journal bank
SCImago data are not stored in this repository. In HTTP mode the server downloads the public journal list from [scimagojr.com](https://www.scimagojr.com) at start-up and keeps the Business, Economics and Decision Sciences journals in memory (`QUARTILE_BANK_AREAS` changes the areas, `QUARTILE_FETCH_BANK=0` turns this off). Data: SCImago, SJR — SCImago Journal & Country Rank, https://www.scimagojr.com. To use your own export instead, build a file and set `QUARTILE_BANK`:
```bash
node scripts/build-bank.js scimagojr_2024.csv --areas "Business,Economics,Decision" --out data/bank.json
```
Difficulty = 0.45 × SJR percentile + 0.20 × H-index percentile + 0.20 × citations-per-document percentile + 0.15 × (100 − output percentile), within the journal's main category (×0.6 for conference proceedings). Very hard ≥ 80, Hard ≥ 60, Moderate ≥ 40, otherwise Accessible.

## Simulated review committee (0.17.0)

`committee_review` reviews a manuscript the way an editorial committee would: editor-in-chief, methods, finance and statistics, business administration, production and ethics, plus writing style. Every finding has a rule ID, the exact text span, the rule's source, a severity, a confidence and a fix. The report is labelled "Simulated pre-submission review — not a journal decision" and is returned as JSON, Markdown and Word.

| Area | Tools |
|---|---|
| Committee | `committee_review`, `contribution_test`, `reporting_checklist`, `grim_check`, `hypothesis_map`, `ethics_check`, `style_check`, `response_tracker`, `rulebook_status`, `rule_feedback` |
| Proofreading (0.20.0) | `proofread_submission`: plan (issues per paragraph, your voice profile, hard constraints) and apply (keeps a revision only if numbers, citations, locked terms and claims are unchanged and no wording is copied; then claims, references, numbers, file properties, readiness). Disclosure statements and file properties are never changed |
| Reference sets (0.20.0) | `reference_set`: list, show or load curated sets into your library. `alavi-core-2026`: 100 DOI-verified Q1 articles on financial flexibility, investment reversibility, SME finance and firm survival, curated by Seyed Mehdi Alavi (the papers are their authors' work); also as BibTeX in `data/reference-sets/` |
| Research Factory (0.21.0) | `factory_run`: one paper from brief to submission pack in ten stages, each with its checks and a human gate approved by a named person; hard gates before submission (numbers traced to output, references verified, low pattern score, ledger locked, no file_check FAIL). One status file per paper |
| House style (0.22.0) | `house_style`: opt-in style profile checks. `alavi-editor`: the editor's style from SLR1 (no stock connectives, serial comma, no spaced dashes, British spelling, APA '&'/'and', numbers in words, no prove/demonstrate), with sentence-length and semicolon measures |
| Author identity (0.23.0) | Profile: `author_profile_*`, `author_context_select`, `calibrate_profile`; learning from tracked changes: `author_style_*`; knowledge and reasoning: `knowledge_extractor`, `argument_consistency`, `redundancy_detector`, `knowledge_graph`, `semantic_equivalence_check`, `evidence_entailment_check`, `claim_strength_check`, `assumption_consistency_check`; revision: `academic_revision`, `revision_review`, `revision_approve`, `revision_rollback`, `revision_audit`, `authorship_provenance`, `scientific_integrity_check`; review and validation: `scientific_review_panel`, `validation_run`; detector research: `detector_reliability_audit`. See [Author identity](#author-identity) |
| File check (0.19.0) | `file_check`: reads a .docx and reports edit time, stale word count, same or impossible dates, default author fields, generator defaults, blinding leaks, hidden content and identical files. Read only: it never changes the file |
| Paper cards (0.18.0) | `paper_card`, `library_card_search`, `library_cards_export`: extractive summaries of published papers (question, data, methods, findings with evidence labels, limitations), kept in the local library |
| Quartile Library (local reference library) | `library_add`, `library_import`, `library_export`, `library_search`, `library_verify`, `library_match_manuscript`, `library_bibliography`, `library_dedupe`, `library_screening` |
| Quartile Record (paper history and learning) | `record_paper`, `record_event`, `record_letter`, `record_requests`, `record_lessons`, `record_timeline`, `record_stats` |

Rules live in `rulebook/*.yaml`; each has a source and positive and negative tests. Statistics functions are validated against R (`tests/validation/`). The Library and the Record are stored on your machine in `~/.quartile` (set `QUARTILE_HOME` to change it; the Render blueprint sets it to `/data/corpus/.quartile`, so the online server keeps these records on its disk through restarts and new versions). The dual-role check reads your own `~/.quartile/author.yaml` (example: `tests/fixtures/author.example.yaml`). Phase reports with open questions: `docs/reports/`.


## Author identity

Quartile can keep one author's approved writing profile on his own computer and apply it to every writing or editing request, so stable preferences are never typed again. The profile guides the assistant; Quartile checks and logs every change.

**What it does.** `author_profile_update` and `author_profile_import` create the profile (from a Markdown profile, or business details from `author.yaml`) and save every change as a new version. `author_context_select` returns only the entries that matter for a task. `author_style_*` learn from the author's tracked changes, one document at a time; a preference is only proposed after three documents agree, and only the author approves it.

**Revision workflow.** `academic_revision` plans first: each passage gets a checksum and a decision (KEEP, CLEAN, RECONSTRUCT, REVIEW, LOCK; disclosure statements are always locked). Candidate text comes from you or your assistant, never from Quartile. Every candidate runs the integrity gate (numbers bound to their variables, operators, units, dates, equations, denominators, names, citations attached to the same claim, protected terms, evidence classes, hypotheses, negation, claim strength and scope, causal wording, limitations, plural voice, argument order, approved KnowledgeMap items, private details). A failure keeps the original. Reconstructions are reviewed by someone other than their producer (`revision_review`); you approve with `revision_approve`, which is bound to the exact candidate. Export writes new files and never touches the original; `revision_audit`, `revision_rollback` and `authorship_provenance` show and undo every step. Modes: diagnostic, copyedit, assisted, autonomous (routine checked changes only), full_manuscript.

**Review and validation.** `scientific_review_panel` runs nine simulated roles independently, then groups their findings without voting: one blocker is enough. `validation_run` measures the gate on your own passages (not stored) against four conditions with clustered intervals and McNemar tests.

**Precedence.** Current explicit instruction > journal rules > scientific integrity rules > paper-specific overrides > permanent profile defaults. Paper-specific overrides never change the permanent profile.

**Calibration.** Give `calibrate_profile` samples labelled `original_author`, `co_authored`, `translated`, `edited` or `generated`. Only `original_author` samples define the baseline, per language and genre; 20% are held out to test it. Text that was generated or edited never counts as an original sample, even if the author approved it. Until there is a calibrated baseline, the profile's style statements are guidance, not measured statistics.

**Privacy.** Everything is stored in your local Quartile folder (`$QUARTILE_HOME/author/`); the hosted server refuses these tools. Biography and personal traits are private entries: they are never returned for manuscript work, and an edit that brings them into a manuscript is rejected. Quartile refuses inferred entries about health, religion, politics or similar characteristics. You can view (`author_profile_load`, `include_private`), export, switch off and delete the profile at any time. Nothing is sent to an external service unless you turn that on for a specific tool.

**Detectors.** Detector code is isolated in `core/detector/`. `detector_reliability_audit` measures detectors on texts of known origin and can read a detector's PDF report, align it with the manuscript and compare two versions; it never explains a detector and never changes text. Detector and AI-style scores never generate, select, accept, reject or stop a revision, and they no longer affect `readiness` or `factory_run` (tested). A detector score is never proof of authorship.

**Limits.** The integrity gate checks textual invariants and cannot prove that meaning is unchanged; unresolved cases go to the author. The validation so far is on synthetic passages only. See `docs/author_identity/` (architecture, `author.yaml` guide, calibration method, versions, limitations) and `docs/validation/author-module.md`.

## Limits

- Quartile checks consistency, reporting and wording. It cannot judge whether a theory is interesting or a contribution is important; it only shows the evidence for a person to judge.
- The contribution test depends on the literature it can search. A missing closest paper is possible.
- Simulated reviewer output is not a prediction of a journal decision.
- Commercial journal lists (ABS/AJG, Scopus, Web of Science) and similarity checkers (iThenticate/Turnitin) are not included because of their licences. Quartile uses open data (Crossref, OpenAlex, DOAJ, SCImago public data within its terms) and the user's own licensed access.
- Privacy: manuscripts are processed locally. Two tools send text out and say so in their results: `grammar_check` (LanguageTool) and `literature_overlap` (OpenAlex). Reference and journal lookups send only DOIs, reference strings, titles or ISSNs.

## Tests
```bash
npm install && node tests/run.js
```
Covers the p-value functions against known values, each statistics check, the guard, safe replacement, document parsing, the AI-style score and fixes, the number registry, the readiness score and an MCP round trip over stdio (32 tools). The live checks (Crossref, OpenAlex, LanguageTool) need internet and are not part of the offline tests.

## Method sources
The statistics recomputation follows the logic of statcheck (Nuijten et al., 2016, *Behavior Research Methods*; Epskamp & Nuijten, R package statcheck). The writing rules come from a profile of 80 Q1 abstracts in finance, small business, service and management research and from papers by faculty of 20 DBA-awarding schools.

## Citation
Alavi, S. M. (2026). *Quartile: a meaning-preserving Q1 academic writing engine with a simulated review committee and statistics checks* (Version 0.23.0) [Computer software]. EMS Leader. Zenodo. https://doi.org/10.5281/zenodo.24443341

See also `CITATION.cff`. Each GitHub release is archived on Zenodo.

## Licence
MIT © 2026 Seyed Mehdi Alavi, EMS Leader.
