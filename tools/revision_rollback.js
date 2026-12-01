import { z } from "zod";
import { err } from "./_author.js";
import V from "../core/author/revise.js";
export default {
  name: "revision_rollback",
  title: "Roll back a revision",
  description: "Undoes a revision made with academic_revision: the whole revision (returns the original text, checked against its SHA-256) or only the units given.",
  inputSchema: { revision_id: z.string().max(60), units: z.array(z.number().int().min(1)).max(2000).optional() },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  async handler(a) { try { return V.rollback(a.revision_id, { units: a.units }); } catch (e) { return err(e); } },
};
