import { z } from "zod";
import V from "../core/author/revise.js";
import { needApproval } from "../core/governance/gatekeep.js";
import AP from "../core/governance/approval.js";

import { err, WR } from "./_author.js";
export default {
  name: "revision_approve",
  title: "Author decision on a candidate",
  description: "The author approves or rejects one candidate that is waiting for the author. The decision binds to the candidate's SHA-256 (from the plan or apply result); a different checksum, or a passage that changed after the candidate was made, is refused as stale. Recorded as USER DECISION — date — author: decision. Candidates that failed an integrity check cannot be approved. The decision is the author's: the first call creates an approval request; the author approves it with a one-time code (author_approve) or in a terminal; the second call with approval_request_id applies it. No name or flag counts as approval.",
  inputSchema: { revision_id: z.string().max(60), unit_id: z.string().max(20), candidate_sha256: z.string().length(64), decision: z.enum(["approve", "reject"]).default("approve"), approval_request_id: z.string().max(40).optional().describe("Id of the author-approved request (from the first call). Without it the call only creates the request.") },
  annotations: WR,
  async handler(a) { try {
    const payload = { revision_id: a.revision_id, unit_id: a.unit_id, candidate_sha256: a.candidate_sha256, decision: a.decision || "approve" };
    if (payload.decision === "reject") return V.approve(a.revision_id, { ...payload, approver: "rejection, no author code needed (original kept)" });
    const g = needApproval("revision_unit", payload, `${payload.decision} candidate ${a.unit_id} of ${a.revision_id} (SHA-256 ${a.candidate_sha256.slice(0, 12)}…)`, a.approval_request_id);
    if (g.needs_approval) return g;
    return { ...V.approve(a.revision_id, { ...payload, approver: g.approval.by }), approval: g.approval };
  } catch (e) { return err(e); } },
};
