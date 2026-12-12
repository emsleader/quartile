// One pattern for every decision that belongs to the author: without approval_request_id the tool creates a pending
// request (and changes nothing); with it, the tool consumes the approved request and proceeds only if the payload is
// exactly what the author approved. No boolean, name or flag in a tool call counts as approval.
import AP from "./approval.js";
export function needApproval(kind, payload, summary, approval_request_id, manuscript_id = null) {
  if (!approval_request_id) return { needs_approval: true, approval: AP.request(kind, { summary, payload, manuscript_id }), changed: false, note: "Nothing was changed. The author approves the request (one-time code with author_approve, or the terminal command), then call again with approval_request_id." };
  return { needs_approval: false, approval: AP.consume(approval_request_id, kind, payload) };
}
export default { needApproval };
