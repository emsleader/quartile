import { z } from "zod";
import { err } from "./_author.js";
import V from "../core/author/revise.js";
export default {
  name: "revision_audit",
  title: "Audit a revision",
  description: "Shows one revision made with academic_revision: for every unit the original and revised passage, the reason, the kind, who proposed it, the profile version, the verification outcome and the approval status, plus the text checksums and the history of approvals and rollbacks.",
  inputSchema: { revision_id: z.string().max(60) },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async handler({ revision_id }) { try { return V.audit(revision_id); } catch (e) { return err(e); } },
};
