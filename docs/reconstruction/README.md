# Manuscript reconstruction workflow (RECON 1.0)

Tool: `manuscript_reconstruction`. Module: `core/reconstruction/index.js`. Tests: `npm run test:reconstruction`.

A controlled protocol for rebuilding a frozen manuscript into a new master version, for example to meet a new journal's length or structure, without changing its science. The tool gives structure and checks. It does not write the manuscript, and it never takes a scientific decision for the author.

## Generic in the repository, specific in a private profile

Everything specific to one paper stays in a private JSON profile **outside** the repository. That includes source files and their locators, the author's gate definitions, the formal core, interpretation limits, fixed corrections and the target journal. `profile_check` refuses a profile stored inside the Quartile folder. Unpublished manuscripts, author profiles, review outputs and decision records are never committed.

Profile fields (all optional except `paper_code`):

```json
{
  "paper_code": "PAPER",
  "target_journal": "Journal name (dated, author supplied; check the current guide)",
  "word_range": [9000, 10000],
  "sources": [{ "id": "S1", "name": "frozen original", "locator": "where to find it", "purpose": "..." }],
  "gates": [{ "id": "G1", "criterion": "exact wording from the author's gate document", "source": "document and location" }],
  "formal_core": [{ "id": "P1", "type": "identity | proposition | hypothesis | equation | assumption | boundary", "description": "...", "main_text": true }],
  "interpretation_ceiling": ["what the evidence can and cannot support"],
  "fixed_corrections": [{ "id": "C1", "text": "...", "authorised": "date and scope" }]
}
```

A gate whose criterion has not been retrieved is entered as `{ "id": "G3", "criterion_status": "to_retrieve" }`. The gate report then shows it as NOT RUN. Quartile never fills in a guessed criterion.

## Actions

| Action | What it does |
|---|---|
| `protocol` | Seven steps (sources → lock and inventory → reconstruct → formal and computational integrity → numbers and references → voice, counts, anonymisation, gates → hand-over), hard boundaries and fixed deliverable names. |
| `registers` | Writes empty CSV registers into a new dated folder: source inventory, claim register, paragraph and sentence roles, change log, mathematics, execution log, number registry, reference register and gate report. It also writes a decision-package template. Existing files are never overwritten. |
| `voice_scan` | Automated part of the voice rules: stock words (*delve, underscore, showcase, intricate, meticulous, commendable, realm, landscape, tapestry, pivotal, nuanced, multifaceted, boast, notably, crucial*), stock phrases, and items that need a reading (*significant*, *potential*, *findings*, priority claims, unspecified "further research", "not X but Y", dash chains, rhetorical questions, routine closing sentences). It also reports sentence-length median, CV and share over 35 words; opener types and adjacent repeats; first-person research actions; and the share of sentences with a number. Quoted text is reported apart. References, declarations and appendices are excluded. |
| `word_count` | Abstract, main-text prose, main-text tables, headings, declarations, appendices, references, and keywords/highlights, each counted apart, with the counting method. Office Math equations are not counted. |
| `gate_report` | Reports the author's own gates, from `gates` or the profile. A PASS without evidence is recorded as NOT RUN. Results for unknown gate ids are refused. With no definitions the report is BLOCKED. |
| `profile_check` | Reads and hashes the private profile, and lists missing fields, sources without locators and gates not yet retrieved. |
| `decision_draft` | Stores a complete decision package (question, current position, evidence, analysis, at least two options, recommendation, risks) as pending and returns it as Markdown labelled DECISION REQUIRED. |
| `decision_record` | Records the author's choice only through an approval request bound to the exact paper, decision, option and scope (0.24.0 approval gate). Approval of one option cannot record another, and a decided package is not overwritten. |
| `decision_list` | Pending and decided packages. |

## What the voice scan is and is not

The scan gives diagnostics for the author's writing rules: one strategy per paragraph, one role per sentence, no predictable next sentence, no cliché, every claim anchored, no stock markers, and no fake humanity. Only part of this can be checked automatically. The output has no score and no targets. It is not a detector score and not evidence of authorship. Each `review` item needs a human reading, because the flagged word may be used correctly. Reference exemplars help with structure only: never copy their wording, and never treat their statistics as targets.

## Boundaries

- Never edit the frozen original or the supplementary package. Work on copies and keep earlier versions.
- Never submit, pay, upload to or e-mail a journal. Draft a cover letter only, and mention editorial encouragement only with a documentary record and the author's approval.
- Never invent data, references, gate definitions, editor statements, decisions or results. Not run means NOT RUN.
- Scientific results are recomputed only with the archived scripts in their locked environment.
- Integrity, author decisions, source evidence and interpretation limits come before word count, style and journal format. If essentials need more words, report the count and the reason.
