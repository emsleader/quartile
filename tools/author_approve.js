import { z } from "zod";
import AP from "../core/governance/approval.js";
const err = e => ({ error: String(e.message || e), code: e.code || "E_APPROVAL" });
export default {
  name: "author_approve",
  title: "Author approval (one-time code)",
  description: "The only way an approval request becomes approved through the tools: the author reads a 6-digit one-time code from their authenticator app and gives it, together with the request id, in this call. Each code works once, for one request, and expires after 30 seconds; the request binds the exact content (SHA-256) that will change. An assistant cannot approve on the author's behalf: no flag, name or boolean counts as approval, and the approval key is set up only in a terminal (node scripts/quartile-approve.js enrol). Use action list to show pending requests and show to display one before the author decides. If QUARTILE_APPROVAL_MODE=cli, codes are refused and the author approves in the terminal instead.",
  inputSchema: {
    action: z.enum(["list", "show", "decide", "status"]).default("list"),
    request_id: z.string().max(40).optional(),
    code: z.string().regex(/^\d{6}$/).optional().describe("The 6-digit code from the author's authenticator app, typed by the author"),
    decision: z.enum(["approve", "reject"]).default("approve"),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  async handler(a) {
    try {
      if (a.action === "status") return { enrolled: AP.enrolled(), mode: (process.env.QUARTILE_APPROVAL_MODE || "totp").toLowerCase(), author: AP.authorName() };
      if (a.action === "list") return { pending: AP.listRequests("pending").map(r => ({ request_id: r.request_id, kind: r.kind, summary: r.summary, check: r.check, created: r.created })) };
      if (a.action === "show") { const r = AP.getRequest(a.request_id); return { request_id: r.request_id, kind: r.kind, summary: r.summary, status: r.status, payload_sha256: r.payload_sha256, record: r.record || null }; }
      if (!a.request_id || !a.code) return { error: "decide needs request_id and the author's one-time code.", code: "E_INPUT" };
      return AP.decideWithCode(a.request_id, a.code, a.decision);
    } catch (e) { return err(e); }
  },
};
