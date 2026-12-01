# Versions and dependencies (0.23.0)

Recorded on 1 December 2026 in the development workspace.

| Item | Version |
|---|---|
| Quartile | 0.23.0 (unreleased; local commits on branch `author-identity`) |
| Node.js | v22.23.4 |
| R (statistics validation, `scripts/aisignal-fit.R`) | 4.3.3 (2024-02-29), base R only |
| JSON Schema | draft 2020-12 for `schemas/author_profile.schema.json`, `knowledge_map`, `consistency_finding`, `redundancy_finding`, `knowledge_graph` |

The author identity module adds **no new dependency**. It uses packages already in `package.json`:

| Package | Version | Licence | Used for |
|---|---|---|---|
| ajv | 8.20.0 | MIT | profile and KnowledgeMap schema validation |
| fast-xml-parser | 5.12.1 | MIT | WordprocessingML (tracked changes) |
| jszip | 3.10.2 | MIT (dual MIT or GPL-3.0; used under MIT) | reading and writing .docx |
| diff | 9.0.0 | BSD-3-Clause | word-level comparison |
| pdfjs-dist | 3.11.174 | Apache-2.0 | detector report ingestion (text colour) |
| yaml | 2.9.1 | ISC | reading `author.yaml` |
| zod | 4.6.7 | MIT | tool input schemas |
| @modelcontextprotocol/sdk | 1.32.2 | MIT | MCP server |

Optional and not installed by default: `@huggingface/transformers` (Apache-2.0) for local perplexity in the `ai_style_check` signal. `npm run check:licences` confirms that all 348 bundled packages have allowed licences. No GPL or AGPL code or text was copied; where the specification referred to methods from such tools, only the published method was implemented in Quartile's own code.
