import { z } from "zod";
import V from "../core/author/revise.js";
import { err, WR } from "./_author.js";
export default {
  name: "revision_review",
  title: "Independent editorial review of a candidate",
  description: "Independent review (no candidate grades itself). action packet returns what the reviewer may see: the original passage, the candidate and the relevant KnowledgeMap items, never the generator's reasoning, plus five fixed questions. action record stores the reviewer's answers (meaning preserved, claim strength changed, assumption stated as fact, anything lost, clearer) with the reviewer's name and kind (author, human editor, or configured reviewer process, which is labelled automated, never independent human validation). A reviewer may not review their own candidate. An objection returns the passage to REVIEW and is never overridden automatically.",
  inputSchema: { action: z.enum(["packet", "record"]).default("packet"), revision_id: z.string().max(60), unit_id: z.string().max(20), review: z.object({ unit_id: z.string().max(20), reviewer: z.string().max(200), reviewer_kind: z.enum(["author", "human_editor", "configured_process"]), answers: z.object({ meaning_preserved: z.boolean(), claim_strength_changed: z.boolean(), assumption_as_fact: z.boolean(), anything_lost: z.boolean(), clearer: z.boolean() }), notes: z.string().max(2000).optional() }).omit({ unit_id: true }).optional() },
  annotations: WR,
  async handler(a) { try { return (a.action || "packet") === "packet" ? V.reviewPacket(a.revision_id, a.unit_id) : V.review(a.revision_id, { ...a.review, unit_id: a.unit_id }); } catch (e) { return err(e); } },
};
