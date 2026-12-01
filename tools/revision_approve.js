import { z } from "zod";
import { err } from "./_author.js";
import V from "../core/author/revise.js";
export default {
  name: "revision_approve",
  title: "Approve or reject proposed edits",
  description: "The author approves or rejects proposals left pending by academic_revision (new claims, examples, citations or substantive changes), by unit number. Edits that failed an integrity check cannot be approved. The approver's name is recorded.",
  inputSchema: { revision_id: z.string().max(60), approver: z.string().max(200), units: z.array(z.number().int().min(1)).max(2000).default([]), reject: z.array(z.number().int().min(1)).max(2000).default([]) },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  async handler(a) { try { return V.approve(a.revision_id, a); } catch (e) { return err(e); } },
};
