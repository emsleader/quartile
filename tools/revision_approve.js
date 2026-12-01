import { z } from "zod";
import V from "../core/author/revise.js";
import { err, WR } from "./_author.js";
export default {
  name: "revision_approve",
  title: "Author decision on a candidate",
  description: "The author approves or rejects one candidate that is waiting for the author. The decision binds to the candidate's SHA-256 (from the plan or apply result); a different checksum, or a passage that changed after the candidate was made, is refused as stale. Recorded as USER DECISION — date — author: decision. Candidates that failed an integrity check cannot be approved.",
  inputSchema: { revision_id: z.string().max(60), unit_id: z.string().max(20), candidate_sha256: z.string().length(64), decision: z.enum(["approve", "reject"]).default("approve"), approver: z.string().max(200) },
  annotations: WR,
  async handler(a) { try { return V.approve(a.revision_id, a); } catch (e) { return err(e); } },
};
