import { z } from "zod";
import { err } from "./_author.js";
import PV from "../core/author/provenance.js";
export default {
  name: "authorship_provenance",
  title: "Authorship provenance record",
  description: "Keeps a dated record of who did what to a document: the author's drafts, co-authors, supervisors, language editors, translators, AI-assisted steps, Quartile checks and reviewers, each with a SHA-256 of the version (from a local file or the text). action record adds a stage; action report lists every stage and the AI-assisted ones, to support the disclosure the journal requires. Quartile does not write or soften that statement. Local only.",
  inputSchema: { action: z.enum(["record", "report"]).default("report"), document_id: z.string().max(81), actor: z.enum(["author", "co_author", "supervisor", "language_editor", "translator", "ai_assisted", "quartile_check", "reviewer"]).optional(), stage_action: z.string().max(500).optional(), path: z.string().max(1000).optional(), text: z.string().max(2000000).optional(), note: z.string().max(1000).optional(), revision_id: z.string().max(60).optional(), date: z.string().max(10).optional() },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  async handler(a) { try { return a.action === "record" ? PV.record(a.document_id, { ...a, action: a.stage_action, path: a.path }) : PV.report(a.document_id); } catch (e) { return err(e); } },
};
