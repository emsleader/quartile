import { z } from "zod";
import V from "../core/author/revise.js";
import { err, RO } from "./_author.js";
export default {
  name: "revision_audit",
  title: "Audit a revision",
  description: "The full audit record of a revision: for every attempted edit the original, candidate and accepted passage, justification, checksums, kind, actual contributor and tools, KnowledgeMap items, findings, every Integrity Gate check with its result, independent review, approval (USER DECISION record) and status; plus the passages with their decisions, the rules applied, the software and profile versions and the history.",
  inputSchema: { revision_id: z.string().max(60) },
  annotations: RO,
  async handler({ revision_id }) { try { return V.audit(revision_id); } catch (e) { return err(e); } },
};
