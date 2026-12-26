import { z } from "zod";
import { wsLib, WRITE } from "./_library.js";
import W from "../core/library/workspace.js";
import { needApproval } from "../core/governance/gatekeep.js";
import { deliverToken } from "../core/library/screening_guard.js";

export default {
  name: "screening_conflicts",
  title: "Screening workspace: conflicts and consensus",
  description: "list: records where two or more reviewers disagree on the decision, or on the exclusion code (optionally only inside a named sample, e.g. the calibration set). resolve: records the agreed decision as reviewer 'consensus', with the name of the author who approved it (through the tools this needs the author's approval; on the screening page the owner or adjudicator resolves with their own token) and a note; the original reviewer decisions stay unchanged. Agreement (Cohen's kappa) is computed in R from library_screening export with scripts/screening-agreement.R.",
  inputSchema: {
    action: z.enum(["list", "resolve"]), review: z.string().min(1).max(200), stage: z.enum(["title_abstract", "full_text"]).default("title_abstract"), sample_name: z.string().max(100).optional(),
    item_id: z.string().max(40).optional(), decision: z.enum(["include", "exclude", "maybe"]).optional(), code: z.string().max(10).optional(), note: z.string().max(2000).optional(), resolved_by: z.string().max(100).optional(), approval_request_id: z.string().max(40).optional().describe("Author-approved request (the first call creates it)"),
  },
  annotations: WRITE,
  async handler(a) {
    const L = await wsLib();
    if (a.action === "list") return W.conflicts(L, a.review, { stage: a.stage, sample: a.sample_name });
    const pl = { review: a.review, item_id: a.item_id, stage: a.stage, decision: a.decision, code: a.code || null, note: a.note || null };
    const g = needApproval("screening_consensus", pl, `Consensus for ${a.item_id} in ${a.review}: ${a.decision}${a.code ? " (" + a.code + ")" : ""}`, a.approval_request_id); if (g.needs_approval) return g;
    return { ...W.resolve(L, { ...pl, resolved_by: g.approval.by }), approval: g.approval };
  },
};
