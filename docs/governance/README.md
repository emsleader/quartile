# Scientific Writing Governance (SWGP 1.0), Quartile 0.24.0

Quartile now governs edits to a manuscript instead of only checking finished prose. Scientific reasoning sets the writing strategy, evidence sets what may be claimed, and the author keeps the final decision.

Code: `core/governance/` · Tools: `writing_governance`, `author_approve`, `proofread_submission` (new workflow) · Terminal: `scripts/quartile-approve.js` · Tests: `tests/governance/acceptance.test.js`.

## Modules

| Module | File | What it enforces |
|---|---|---|
| generation_guard | `manuscript.js` `authorise()` | Default deny. A paragraph can change only if every one of these is true: the manuscript is registered; the version and paragraph hashes match; the version is not frozen; the paragraph is not protected as a whole; it has an active contract; and an approved scope names the paragraph and the operation. |
| paragraph_contract | `manuscript.js` | Seven fields: responsibility, knowledge base, author reasoning, central claim, evidence boundary (citations, numbers, claim strength), argumentative function and writing strategy. The author approves each contract, which is tied to the paragraph's hash. The fields are governance metadata; Quartile never turns them into sentences. |
| knowledge_gate | `manuscript.js` `verify()` | A new citation or number must be in the original or in the contract's evidence boundary. |
| protected_content_lock | `protect.js` | These are kept verbatim: disclosures and captions (whole paragraph), equations, quotations, citations, and table and figure references. Qualifying words (may, only, under, necessary, …) must not be removed. |
| semantic_regression | `protect.js` `regression()` | Checks definitions, mathematical assumptions, equations and symbols, numbers, citations, causal language, statistical interpretation, necessary and sufficient conditions, uncertainty and scope, and limitations. Results are `regression`, `not_established`, `no_change_detected` or `not_applicable`. The best possible result is "no regression detected", never "equivalent". A regression keeps the original; anything not established needs a scientific review note. |
| revision_guard | `manuscript.js` `propose()`/`apply()` | Each proposal covers one paragraph and is bound to its version and paragraph hash. Operation limits apply: grammar 15%, copyedit 35%, clarify 60% of words changed; restructure has no limit. Apply takes only an approval request created from the register, and it refuses any proposal changed since approval. After applying, a whole-manuscript regression check confirms that only the approved paragraphs changed; if it fails, the version is unchanged. |
| pattern_audit | `patterns.js` | Diagnostics at seven levels (lexical, syntactic, rhythmic, rhetorical, paragraph, section, manuscript) with locations, examples and explanations. Each finding is classed as unnecessary, review, or legitimate (defined terms, methods, mathematics, citations, parallel formal items, an abstract echoed in the conclusion). There are no targets and no score. |
| author_voice_check | `voice.js` | Private project profiles in `$QUARTILE_HOME/governance/voice/`, built only from samples labelled `original_author`. Assisted, edited, translated and co-authored samples are counted and excluded. Paragraphs are compared with the author's own spread (10th–90th percentile) as information only. |
| author_approval_gate | `approval.js` | See below. |
| audit_log | `audit.js` | An append-only, hash-chained log that stores identifiers and hashes only. `verify_log` reports the first broken link. |

## Author approval: who can approve

Every decision that belongs to the author starts as a pending request stating exactly what will change (SHA-256 of the payload). The request is approved in one of two ways.

- **One-time code.** The author reads a 6-digit code from an authenticator app and gives it in `author_approve` with the request id. Each code is valid for 30 seconds, works once, and approves one request.
- **Terminal.** The author runs `npm run approve -- approve <request_id>` and retypes the check code. This needs an interactive terminal.

The approval key is set up only in a terminal: `npm run approve -- enrol "Your Name"`. No tool can enrol, read the key, or accept a name, flag or boolean as approval. This applies equally to the earlier approval paths, which now use the same gate: `revision_approve`, `author_profile_update` (confirming entries), `author_style_feedback` (approving a learned preference), `knowledge_extractor` (approving a KnowledgeMap), `factory_run` (stage decisions) and `record_lessons` (approve or edit). Rejecting, disabling or retiring narrows what the system does, so those do not need a code.

Set `QUARTILE_APPROVAL_MODE=cli` to switch off codes in the chat entirely.

**Limit.** The gate protects the tool interface. An agent with shell access to the author's own account could read the key file. For full separation, run Quartile under an account the assistant cannot read, or use `cli` mode.

## proofread_submission workflow

ANALYSE → PROPOSE → VERIFY → AUTHOR APPROVAL → APPLY → REGRESSION CHECK → FREEZE.

| Mode | What happens |
|---|---|
| `analyse` (`plan` still works) | Paragraph issues, seven-level pattern audit; with `manuscript_id`, registers the manuscript (locked). |
| `verify` (with revisions) | `verify_rewrite`, copied-wording check, the usual whole-file reports; with `manuscript_id`, each revision becomes a proposal in the register (refused without an approved contract and scope). Nothing is applied. |
| `request_approval` | Verified proposals go to the author as one request. |
| `apply` (`approval_request_id`) | Applies exactly the approved proposals, then runs the regression check. |
| `regression` | Status of the current version and the pattern-audit summary. |
| `freeze` | Request, then freeze with the approved request. |

Grammar suggestions (LanguageTool) are listed per paragraph and never applied. `live: true` needs an author-approved network request, for both LanguageTool and Crossref. Output from Grammarly, Paperpal or other editors comes in through `writing_governance` `import_external`. Each changed paragraph becomes an unapproved proposal and goes through the same checks.

## Backward compatibility

| Change | Effect |
|---|---|
| `proofread_submission` with revisions | Before: revisions that passed `verify_rewrite` were written into the output text. Now: they are reported as `verified: awaiting author approval` and the text is unchanged. To apply them, use a `manuscript_id` and the approval workflow. |
| `proofread_submission` `live: true` | Before: LanguageTool fixes were applied to the whole document and Crossref was queried. Now: the first call returns a network approval request; grammar is listed and never applied. |
| `revision_approve`, `author_profile_update`, `author_style_feedback`, `knowledge_extractor`, `factory_run`, `record_lessons` | `approver`, `confirmed_by_author` and `owner_confirm` are no longer accepted as approval. The first call returns `needs_approval` with a request; after the author approves, the second call passes `approval_request_id`. |
| `academic_revision` export | Needs an author-approved request bound to the exact set of accepted changes. |
| `readiness` and the other analysis tools | Unchanged. |

All existing tests were updated where they relied on applying without approval, and all pass.

## What is deterministic and what is not

The checks compare text, numbers, citations, spans and word lists. They do not understand meaning. A proposal marked `verified` only passed these checks, and the author still decides. Where a category cannot be established (for example a citation moved to another clause), the original is kept until a scientific review note and the author's approval are given.
