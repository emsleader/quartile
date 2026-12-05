import { z } from "zod";
import V from "../core/author/revise.js";
import { err, WR } from "./_author.js";
export default {
  name: "revision_rollback",
  title: "Roll back a revision exactly",
  description: "Restores the exact previous text, never a regenerated approximation: one accepted unit (only if its text is still in place), or the whole revision (the original text, checked against its SHA-256).",
  inputSchema: { revision_id: z.string().max(60), unit_id: z.string().max(20).optional() },
  annotations: WR,
  async handler(a) { try { return V.rollback(a.revision_id, { unit_id: a.unit_id }); } catch (e) { return err(e); } },
};
