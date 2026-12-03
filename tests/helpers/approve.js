// Test helper: an enrolled author with a fake clock, standing in for the person who reads the authenticator app.
// Uses the test-only hooks (QUARTILE_TEST_ENROL=1); the server never sets this variable.
process.env.QUARTILE_TEST_ENROL = "1";
const AP = (await import("../../core/governance/approval.js")).default;
let secret = null, home = null, t = Date.now();
export function enrolAuthor(name = "Synthetic Author") { secret = AP.enrol({ author_name: name, _test: true }).secret; home = process.env.QUARTILE_HOME; AP._setClock(() => t); return secret; }
export function nextCode() { t += 30000; return AP.totp(secret, Math.floor(t / 30000)); }
/** Approve the pending request in a tool result (or a request id) as the author would; returns the request id. */
export function authorApproves(resOrId, decision = "approve") { const id = typeof resOrId === "string" ? resOrId : (resOrId.approval?.request_id || resOrId.request_id); if (!secret || home !== process.env.QUARTILE_HOME || !AP.enrolled()) enrolAuthor(); AP.decideWithCode(id, nextCode(), decision); return id; }
/** Call a tool twice: first creates the request, the author approves, second call applies. */
export async function withApproval(tool, args) { const first = await tool.handler(args); if (!first.needs_approval) return first; const id = authorApproves(first); return tool.handler({ ...args, approval_request_id: id }); }
export default { enrolAuthor, nextCode, authorApproves, withApproval };
