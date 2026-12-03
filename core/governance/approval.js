// author_approval_gate. An approval is valid only if a person produced it through a channel the assistant does not
// control:
//   - a one-time code (RFC 6238 TOTP) from the author's authenticator app, typed by the author into the chat and
//     passed to author_approve with the id of a pending request; each code works once and only for one request; or
//   - the terminal command `node scripts/quartile-approve.js approve <request_id>`, which refuses to run without an
//     interactive terminal and asks the author to retype the request's check code shown on screen.
// No tool accepts an "approved" flag, an approver name or a confirmation boolean as approval. Every operation that
// needs approval first creates a pending request describing exactly what will change (bound by SHA-256); the
// operation later consumes the approved request, and only if the payload is byte-for-byte what was approved.
// Enrolment happens only in a terminal; no tool can enrol, read or return the secret.
// Limit: an agent with shell access to the author's own account could read the secret file. Run Quartile under an
// account the assistant cannot read, or set QUARTILE_APPROVAL_MODE=cli and approve from a terminal only.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { home } from "./paths.js";
import AU from "./audit.js";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const sha = t => crypto.createHash("sha256").update(typeof t === "string" ? t : JSON.stringify(t)).digest("hex");
export const QE = (code, msg) => Object.assign(new Error(msg), { code });
export function b32encode(buf) { let bits = 0, val = 0, out = ""; for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += B32[(val << (5 - bits)) & 31]; return out; }
export function b32decode(s) { const c = s.replace(/=+$/, "").toUpperCase().replace(/\s/g, ""); let bits = 0, val = 0; const out = []; for (const ch of c) { const i = B32.indexOf(ch); if (i < 0) throw new Error("bad base32"); val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); }
export function totp(secret, counter) { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(counter)); const h = crypto.createHmac("sha1", b32decode(secret)).update(b).digest(), o = h[h.length - 1] & 15; return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, "0"); }
let clock = () => Date.now();
/** Test hook: a fake clock, honoured only when QUARTILE_TEST_ENROL=1 (never set by the server). */
export function _setClock(fn) { if (process.env.QUARTILE_TEST_ENROL !== "1") throw new Error("test hook disabled"); clock = fn; }
const counterNow = () => Math.floor(clock() / 30000);
const secretFile = () => path.join(home(), "approval-secret.json");
const reqDir = () => { const d = path.join(home(), "approval-requests"); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); return d; };
const mode = () => (process.env.QUARTILE_APPROVAL_MODE || "totp").toLowerCase();
export const enrolled = () => fs.existsSync(secretFile());

/** Terminal-only enrolment. Returns the secret once, for the authenticator app. */
export function enrol({ author_name, _test = false } = {}) {
  const testAllowed = _test && process.env.QUARTILE_TEST_ENROL === "1";
  if (!testAllowed && !(process.stdin.isTTY && process.stdout.isTTY)) throw QE("E_TTY_REQUIRED", "Enrolment runs only in an interactive terminal: node scripts/quartile-approve.js enrol");
  if (process.env.QUARTILE_TRANSPORT === "http" && !testAllowed) throw QE("E_TTY_REQUIRED", "Enrolment is not possible through the server.");
  if (!String(author_name || "").trim()) throw QE("E_INPUT", "Give the author's name.");
  const secret = b32encode(crypto.randomBytes(20));
  fs.writeFileSync(secretFile(), JSON.stringify({ secret, author_name: author_name.trim(), created: new Date().toISOString(), last_counter: 0 }), { mode: 0o600 });
  AU.append("approval_enrolled", { author_name: author_name.trim() });
  return { secret, otpauth: `otpauth://totp/Quartile:${encodeURIComponent(author_name.trim())}?secret=${secret}&issuer=Quartile&algorithm=SHA1&digits=6&period=30` };
}
function readSecret() { if (!enrolled()) throw QE("E_APPROVAL_NOT_ENROLLED", "No approval key is set up. The author runs, in a terminal: node scripts/quartile-approve.js enrol"); return JSON.parse(fs.readFileSync(secretFile(), "utf8")); }
export function authorName() { return enrolled() ? readSecret().author_name : null; }

/** A pending request for the author's decision. summary is what the author sees; payload is what gets bound. */
export function request(kind, { summary, payload, manuscript_id = null }) {
  const id = "AR-" + crypto.randomBytes(5).toString("hex").toUpperCase(), payload_sha256 = sha(payload);
  const rec = { request_id: id, kind, summary, manuscript_id, payload_sha256, check: payload_sha256.slice(0, 6).toUpperCase(), created: new Date().toISOString(), status: "pending" };
  fs.writeFileSync(path.join(reqDir(), id + ".json"), JSON.stringify(rec, null, 1), { mode: 0o600 });
  AU.append("approval_requested", { request_id: id, kind, manuscript_id, payload_sha256 });
  return { request_id: id, kind, summary, check: rec.check, payload_sha256, how_to_approve: mode() === "cli" ? `The author runs: node scripts/quartile-approve.js approve ${id}` : `The author reads a code from the authenticator app and gives it with author_approve { request_id: "${id}", code }, or runs: node scripts/quartile-approve.js approve ${id}` };
}
export function getRequest(id) { const f = path.join(reqDir(), String(id).replace(/[^\w-]/g, "") + ".json"); if (!fs.existsSync(f)) throw QE("E_NOT_FOUND", `No approval request ${id}.`); return JSON.parse(fs.readFileSync(f, "utf8")); }
const saveRequest = r => fs.writeFileSync(path.join(reqDir(), r.request_id + ".json"), JSON.stringify(r, null, 1), { mode: 0o600 });
export function listRequests(status) { return fs.readdirSync(reqDir()).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(reqDir(), f), "utf8"))).filter(r => !status || r.status === status).sort((a, b) => a.created.localeCompare(b.created)); }

/** Decide with a one-time code (chat channel). decision: approve | reject. */
export function decideWithCode(request_id, code, decision = "approve") {
  if (mode() === "cli") throw QE("E_APPROVAL_CHANNEL", "Approvals by code are switched off (QUARTILE_APPROVAL_MODE=cli). The author approves in a terminal.");
  const s = readSecret(), r = getRequest(request_id);
  if (r.status !== "pending") throw QE("E_APPROVAL_STATE", `Request ${request_id} is ${r.status}.`);
  const c = counterNow(), hit = [c - 1, c, c + 1].find(k => totp(s.secret, k) === String(code || "").trim());
  if (hit == null) { AU.append("approval_code_rejected", { request_id }); throw QE("E_APPROVAL_CODE", "The code is not valid. Codes come from the author's authenticator app and expire after 30 seconds."); }
  if (hit <= s.last_counter) { AU.append("approval_code_replayed", { request_id }); throw QE("E_APPROVAL_REPLAY", "This code has already been used. Each code approves one request once."); }
  s.last_counter = hit; fs.writeFileSync(secretFile(), JSON.stringify(s), { mode: 0o600 });
  return finish(r, decision, "one-time code (authenticator app)", s.author_name);
}
/** Decide from the terminal (scripts/quartile-approve.js); requires an interactive terminal. */
export function decideInTerminal(request_id, typedCheck, decision = "approve", { _test = false } = {}) {
  const testAllowed = _test && process.env.QUARTILE_TEST_ENROL === "1";
  if (!testAllowed && !(process.stdin.isTTY && process.stdout.isTTY)) throw QE("E_TTY_REQUIRED", "Terminal approval needs an interactive terminal.");
  const s = readSecret(), r = getRequest(request_id);
  if (r.status !== "pending") throw QE("E_APPROVAL_STATE", `Request ${request_id} is ${r.status}.`);
  if (String(typedCheck || "").trim().toUpperCase() !== r.check) throw QE("E_APPROVAL_CODE", "The check code does not match the request.");
  return finish(r, decision, "terminal", s.author_name);
}
function finish(r, decision, method, who) {
  r.status = decision === "reject" ? "rejected" : "approved"; r.decided = { at: new Date().toISOString(), method, by: who };
  r.record = `USER DECISION — ${r.decided.at.slice(0, 10)} — ${who}: ${r.status} ${r.request_id} (${r.kind}; ${method})`;
  saveRequest(r); AU.append("approval_" + r.status, { request_id: r.request_id, kind: r.kind, manuscript_id: r.manuscript_id, method, payload_sha256: r.payload_sha256 });
  return { request_id: r.request_id, status: r.status, record: r.record };
}
/** Consume an approved request for exactly this kind and payload. Throws unless approved, unused and identical. */
export function consume(request_id, kind, payload) {
  if (!request_id) throw QE("E_APPROVAL_REQUIRED", "This change needs the author's approval: create the request, then the author approves it (one-time code or terminal).");
  const r = getRequest(request_id);
  if (r.kind !== kind) throw QE("E_APPROVAL_MISMATCH", `Request ${request_id} approves ${r.kind}, not ${kind}.`);
  if (r.status === "consumed") throw QE("E_APPROVAL_STATE", `Request ${request_id} has already been used.`);
  if (r.status !== "approved") throw QE("E_APPROVAL_REQUIRED", `Request ${request_id} is ${r.status}; the author has not approved it.`);
  if (sha(payload) !== r.payload_sha256) throw QE("E_APPROVAL_MISMATCH", `What is being applied differs from what the author approved in ${request_id}.`);
  r.status = "consumed"; r.consumed_at = new Date().toISOString(); saveRequest(r);
  AU.append("approval_consumed", { request_id, kind, manuscript_id: r.manuscript_id });
  return { request_id, record: r.record, by: r.decided.by, method: r.decided.method, at: r.decided.at };
}
export default { _setClock, enrol, enrolled, authorName, request, getRequest, listRequests, decideWithCode, decideInTerminal, consume, totp, b32encode, b32decode, QE };
