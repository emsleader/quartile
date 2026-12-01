import { z } from "zod";
import { err } from "./_author.js";
import { parseFile } from "../core/text/parse.js";
import V from "../core/author/revise.js";
export default {
  name: "academic_revision",
  title: "Academic revision with integrity checks and an edit log",
  description: "Revises a text in the author's voice under his profile, with every change checked and logged. Modes: diagnostic (notes only), copyedit (Quartile's own deterministic fixes: UK spelling when that rule applies, wordy phrases with a fixed plain form), assisted (applies the edits you supply as quote → replacement with a reason), full_manuscript (both). Quartile writes no prose itself. Each edit passes the integrity layer (numbers, units, dates, equations, citations and their order, named entities, protected terms, negation, hedges, claim strength, 'we' in co-authored work, private profile details) or the original is kept; new claims, examples, citations and edits of kind substantive wait for the author's approval (revision_approve). Every paragraph gets a decision (KEEP, CLEAN, RECONSTRUCT, REVIEW, LOCK); edits inside LOCKED paragraphs are refused unless unlock is set. Returns the revised text, the edit log, unresolved issues and a revision_id for revision_audit and revision_rollback.",
  inputSchema: {
    text: z.string().max(2000000).optional(), path: z.string().max(1000).optional(), author_id: z.string().max(61).optional(),
    mode: z.enum(["diagnostic", "assisted", "copyedit", "full_manuscript"]).default("diagnostic"), genre: z.enum(["academic", "business", "correspondence", "spoken"]).default("academic"), language: z.string().max(10).default("en"),
    section: z.string().max(40).optional(), paper_id: z.string().max(61).optional(), coauthored: z.boolean().default(false), document: z.string().max(300).optional(),
    edits: z.array(z.object({ quote: z.string().max(20000), replacement: z.string().max(20000), reason: z.string().max(1000).optional(), kind: z.enum(["copyedit", "clarity", "structure", "substantive", "new_claim", "new_example", "new_citation"]).optional(), occurrence: z.number().int().min(1).optional() })).max(2000).optional(),
    instructions: z.array(z.string().max(2000)).max(50).optional(), journal_rules: z.array(z.string().max(2000)).max(100).optional(), protected_terms: z.array(z.string().max(120)).max(200).optional(), unlock: z.boolean().default(false).describe("Allow edits in LOCKED paragraphs (equations, definitions, quotations, numerical results)"),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  async handler(a) { try { const text = a.text || (a.path ? (await parseFile(a.path)).text : null); if (!text) return { error: "Give text or path." }; return V.revise({ ...a, text }); } catch (e) { return err(e); } },
};
