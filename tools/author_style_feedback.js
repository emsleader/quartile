import { z } from "zod";
import A from "../core/author/auth.js";
import T from "../core/author/tracked.js";
import LE from "../core/author/learn.js";
import { needApproval } from "../core/governance/gatekeep.js";
import AP from "../core/governance/approval.js";

import { err, RO, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_style_feedback",
  title: "Approve, reject or disable a learned preference",
  description: "The author's decision on a learned candidate (by key from author_style_learn_preferences). approve adds it to the profile as a confirmed editorial rule with its evidence (only after the author approves the request: one-time code or terminal) and records USER DECISION; reject and disable stop it from being proposed again. " + AUTH_NOTE,
  inputSchema: { key: z.string().max(500), decision: z.enum(["approve", "reject", "disable"]), reason: z.string().max(1000).optional(), approval_request_id: z.string().max(40).optional().describe("Id of the author-approved request (from the first call). Without it the call only creates the request."), value: z.string().max(2000).optional().describe("The rule in the author's own words (optional)") },
  annotations: WR,
  async handler(a) { try {
    const payload = { key: a.key, decision: a.decision, value: a.value || null, reason: a.reason || null };
    if (a.decision !== "approve") return LE.feedback({ ...a, confirmed_by_author: false }); // reject and disable only narrow the profile
    const g = needApproval("learned_preference", payload, `${a.decision} learned preference '${a.key}'${a.value ? `: "${a.value}"` : ""}`, a.approval_request_id);
    if (g.needs_approval) return g;
    return { ...LE.feedback({ ...a, confirmed_by_author: true }), approval: g.approval };
  } catch (e) { return err(e); } },
};
