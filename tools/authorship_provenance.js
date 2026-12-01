import { z } from "zod";
import { err } from "./_author.js";
import PV from "../core/author/provenance.js";
import V from "../core/author/revise.js";
export default {
  name: "authorship_provenance",
  title: "Authorship provenance record",
  description: "With revision_id: provenance per passage (original and revision checksums, authorship status, actual contributor, tools, type of assistance, date, author approval, profile version) and a factual editorial-assistance report built only from the audit record; it never understates recorded assistance, and approval never turns generated or AI-assisted text into original author text. Without it: keeps a dated record of who did what to a document: the author's drafts, co-authors, supervisors, language editors, translators, AI-assisted steps, Quartile checks and reviewers, each with a SHA-256 of the version (from a local file or the text). action record adds a stage; action report lists every stage and the AI-assisted ones, to support the disclosure the journal requires. Quartile does not write or soften that statement. Local only.",
  inputSchema: { revision_id: z.string().max(60).optional().describe("Provenance per passage of a revision, and the editorial-assistance report"), source_provenance: z.string().max(80).optional(), action: z.enum(["record", "report"]).default("report"), document_id: z.string().max(81).optional(), actor: z.enum(["author", "co_author", "supervisor", "language_editor", "translator", "ai_assisted", "quartile_check", "reviewer"]).optional(), stage_action: z.string().max(500).optional(), path: z.string().max(1000).optional(), text: z.string().max(2000000).optional(), note: z.string().max(1000).optional(), revision_id: z.string().max(60).optional(), date: z.string().max(10).optional() },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  async handler(a) { try { if (a.revision_id) return V.provenance(a.revision_id, { source_provenance: a.source_provenance || "unknown provenance" }); return a.action === "record" ? PV.record(a.document_id, { ...a, action: a.stage_action, path: a.path }) : PV.report(a.document_id); } catch (e) { return err(e); } },
};
