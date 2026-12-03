// Default-deny manuscript governance (SWGP 1.0).
// Every registered manuscript and every paragraph is locked. A change can be proposed only when all of these hold:
//   the manuscript version and paragraph hashes match the request (stale or mismatched requests are refused);
//   the paragraph has an active scientific contract approved by the author (paragraph_contract);
//   an author-approved revision scope names the paragraph and the operation (generation_guard);
//   the version is not frozen and the paragraph is not a protected whole (disclosure, caption).
// A proposal is then verified (operation limits, protected_content_lock, knowledge_gate, semantic_regression); only
// verified proposals can be put to the author; only author-approved proposals in the register can be applied
// (revision_guard); every application is followed by a whole-manuscript regression check, and a failure leaves the
// current version unchanged. Freeze locks a version for good. Everything is written to the hash-chained audit log.
// Contracts are governance metadata (what the paragraph is responsible for, what it may claim); they are never used
// as a sentence template.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { mdir } from "./paths.js";
import AU from "./audit.js";
import AP from "./approval.js";
import PR from "./protect.js";
import { parseText, parseFile } from "../text/parse.js";

const sha = t => crypto.createHash("sha256").update(typeof t === "string" ? t : JSON.stringify(t)).digest("hex");
const QE = AP.QE, now = () => new Date().toISOString();
const rd = (id, f, d) => { const p = path.join(mdir(id), f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : d; };
const wr = (id, f, v) => { const p = path.join(mdir(id), f), tmp = p + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(v, null, 1), { mode: 0o600 }); fs.renameSync(tmp, p); };
export const OPERATIONS = { grammar: 0.15, copyedit: 0.35, clarify: 0.6, restructure: 1 };
export const CONTRACT_FIELDS = ["responsibility", "knowledge_base", "author_reasoning", "central_claim", "evidence_boundary", "argumentative_function", "writing_strategy"];

// ---------- manuscripts and versions ----------
function split(text) {
  const doc = parseText(text);
  return doc.paragraphs.map((p, i) => ({ pid: `P${String(i + 1).padStart(3, "0")}`, sha256: sha(p.text), section: p.section, kind: p.isHeading ? "heading" : p.isRef ? "reference" : p.isTable ? "table" : "body", text: p.text }));
}
export async function register(manuscript_id, { text, path: file, label } = {}) {
  const t = text ?? (file ? (await parseFile(file)).paragraphs.map(p => p.text).join("\n\n") : null);
  if (!t) throw QE("E_INPUT", "Give the manuscript text or a local file path.");
  const m = rd(manuscript_id, "manuscript.json", { manuscript_id, versions: [], current: null });
  const s = sha(t), existing = m.versions.find(v => v.sha256 === s);
  if (existing) return { manuscript_id, version: existing.version, sha256: s, paragraphs: existing.paragraphs.length, note: "already registered" };
  const v = { version: m.versions.length + 1, sha256: s, label: label || null, created: now(), parent: m.current, status: "locked", origin: "registered", paragraphs: split(t).map(({ text: _, ...p }) => p) };
  fs.writeFileSync(path.join(mdir(manuscript_id), `v${v.version}.txt`), t, { mode: 0o600 });
  m.versions.push(v); m.current = v.version; wr(manuscript_id, "manuscript.json", m);
  AU.append("manuscript_registered", { manuscript_id, version: v.version, sha256: s, label: v.label });
  return { manuscript_id, version: v.version, sha256: s, paragraphs: v.paragraphs.length, status: "locked: nothing can change until the author approves a contract and a revision scope" };
}
export function manifest(manuscript_id) { const m = rd(manuscript_id, "manuscript.json", null); if (!m) throw QE("E_NOT_FOUND", `Manuscript ${manuscript_id} is not registered.`); return m; }
export function current(manuscript_id) { const m = manifest(manuscript_id), v = m.versions.find(x => x.version === m.current); return { m, v, text: fs.readFileSync(path.join(mdir(manuscript_id), `v${v.version}.txt`), "utf8") }; }
export function paragraphs(manuscript_id) { const { v, text } = current(manuscript_id), list = split(text); return { version: v.version, version_sha256: v.sha256, status: v.status, paragraphs: list }; }

// ---------- paragraph contracts ----------
export function draftContract(manuscript_id, { pid, contract, drafted_by = "assistant" }) {
  const { v } = current(manuscript_id), p = v.paragraphs.find(x => x.pid === pid); if (!p) throw QE("E_NOT_FOUND", `No paragraph ${pid}.`);
  const missing = CONTRACT_FIELDS.filter(f => contract?.[f] == null || (typeof contract[f] === "string" && !contract[f].trim()));
  if (missing.length) throw QE("E_CONTRACT_INCOMPLETE", `The contract needs: ${missing.join(", ")}.`);
  const eb = contract.evidence_boundary; if (typeof eb !== "object" || !Array.isArray(eb.citations || []) || !Array.isArray(eb.numbers || [])) throw QE("E_CONTRACT_INCOMPLETE", "evidence_boundary needs citations and numbers arrays (may be empty) and a claim_strength.");
  const rec = { pid, paragraph_sha256: p.sha256, version_sha256: v.sha256, contract: { ...contract, evidence_boundary: { citations: eb.citations || [], numbers: eb.numbers || [], claim_strength: eb.claim_strength || "no stronger than the original" } }, drafted_by, drafted_at: now(), status: "draft" };
  const req = AP.request("paragraph_contract", { manuscript_id, summary: `Contract for ${pid} (${p.section || "body"}): responsibility "${String(contract.responsibility).slice(0, 120)}"; central claim "${String(contract.central_claim).slice(0, 120)}"; evidence: ${rec.contract.evidence_boundary.citations.length} citation(s), ${rec.contract.evidence_boundary.numbers.length} number(s)`, payload: rec });
  const all = rd(manuscript_id, "contracts.json", {}); all[pid + ":" + p.sha256] = { ...rec, request_id: req.request_id }; wr(manuscript_id, "contracts.json", all);
  AU.append("contract_drafted", { manuscript_id, pid, paragraph_sha256: p.sha256, request_id: req.request_id, drafted_by });
  return { pid, status: "draft", approval: req };
}
export function activateContract(manuscript_id, { pid, request_id }) {
  const { v } = current(manuscript_id), p = v.paragraphs.find(x => x.pid === pid), all = rd(manuscript_id, "contracts.json", {}), k = pid + ":" + p?.sha256, c = all[k];
  if (!c) throw QE("E_NOT_FOUND", `No draft contract for ${pid} at the current version.`);
  const { request_id: _, status: __, ...payload } = c; payload.status = "draft";
  const ok = AP.consume(request_id, "paragraph_contract", payload);
  all[k] = { ...c, status: "active", approved: ok }; wr(manuscript_id, "contracts.json", all);
  AU.append("contract_activated", { manuscript_id, pid, request_id });
  return { pid, status: "active", record: ok.record };
}
export function contractFor(manuscript_id, pid, paragraph_sha256) { const c = rd(manuscript_id, "contracts.json", {})[pid + ":" + paragraph_sha256]; return c && c.status === "active" ? c : null; }

// ---------- revision scope (generation_guard authorisation) ----------
export function requestScope(manuscript_id, { version_sha256, items, note }) {
  const { v } = current(manuscript_id);
  if (version_sha256 !== v.sha256) throw QE("E_STALE_VERSION", "The scope names a different manuscript version than the current one.");
  if (v.status === "frozen") throw QE("E_FROZEN", "This version is frozen.");
  for (const it of items) { const p = v.paragraphs.find(x => x.pid === it.pid); if (!p) throw QE("E_NOT_FOUND", `No paragraph ${it.pid}.`); if (it.paragraph_sha256 && it.paragraph_sha256 !== p.sha256) throw QE("E_STALE_PARAGRAPH", `${it.pid} has changed.`); for (const op of it.operations) if (!(op in OPERATIONS)) throw QE("E_INPUT", `Unknown operation ${op}.`); it.paragraph_sha256 = p.sha256; }
  const scope = { manuscript_id, version_sha256, items: items.map(i => ({ pid: i.pid, paragraph_sha256: i.paragraph_sha256, operations: [...new Set(i.operations)].sort(), note: i.note || null })), note: note || null };
  const req = AP.request("revision_scope", { manuscript_id, summary: `Allow ${scope.items.map(i => `${i.pid}: ${i.operations.join("+")}`).join("; ")} on version ${v.version}${note ? " — " + note : ""}`, payload: scope });
  const all = rd(manuscript_id, "scopes.json", []); all.push({ ...scope, request_id: req.request_id, status: "requested", created: now() }); wr(manuscript_id, "scopes.json", all);
  return { status: "requested", approval: req };
}
export function activateScope(manuscript_id, { request_id }) {
  const all = rd(manuscript_id, "scopes.json", []), s = all.find(x => x.request_id === request_id); if (!s) throw QE("E_NOT_FOUND", `No scope request ${request_id}.`);
  const { request_id: _, status: __, created: ___, ...payload } = s; const ok = AP.consume(request_id, "revision_scope", payload);
  s.status = "active"; s.approved = ok; wr(manuscript_id, "scopes.json", all); AU.append("scope_activated", { manuscript_id, request_id });
  return { status: "active", record: ok.record };
}

/** generation_guard: may this operation run on this paragraph of this version? Throws with the reason, otherwise returns the authorisation. */
export function authorise(manuscript_id, { version_sha256, pid, paragraph_sha256, operation }) {
  let cur; try { cur = current(manuscript_id); } catch { throw QE("E_DENIED_UNREGISTERED", `Manuscript ${manuscript_id} is not registered; nothing can be edited.`); }
  const { v, text } = cur;
  if (version_sha256 !== v.sha256) throw QE("E_STALE_VERSION", "The request names a manuscript version that is not current.");
  if (v.status === "frozen") throw QE("E_FROZEN", "This version is frozen; no changes.");
  const p = v.paragraphs.find(x => x.pid === pid); if (!p) throw QE("E_DENIED_SCOPE", `No paragraph ${pid}.`);
  if (paragraph_sha256 !== p.sha256) throw QE("E_STALE_PARAGRAPH", `${pid} is not the text the request was made for.`);
  const ptext = split(text).find(x => x.pid === pid).text;
  if (p.kind !== "body" || PR.protectedSpans(ptext).some(s => s.whole)) throw QE("E_PROTECTED", `${pid} is protected as a whole (${p.kind !== "body" ? p.kind : PR.protectedSpans(ptext).find(s => s.whole).kind}).`);
  const contract = contractFor(manuscript_id, pid, p.sha256); if (!contract) throw QE("E_NO_CONTRACT", `${pid} has no active scientific contract approved by the author.`);
  if (!(operation in OPERATIONS)) throw QE("E_INPUT", `Unknown operation ${operation}.`);
  const scope = rd(manuscript_id, "scopes.json", []).find(s => s.status === "active" && s.version_sha256 === v.sha256 && s.items.some(i => i.pid === pid && i.paragraph_sha256 === p.sha256 && i.operations.includes(operation)));
  if (!scope) throw QE("E_DENIED_SCOPE", `No approved scope allows ${operation} on ${pid} of this version.`);
  return { contract, scope_request: scope.request_id, paragraph: p, text: ptext, version: v };
}

// ---------- proposals (revision_guard register) ----------
const W = t => String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
function changeRatio(a, b) { const x = W(a), y = W(b), m = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0)); for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) m[i][j] = x[i - 1] === y[j - 1] ? m[i - 1][j - 1] + 1 : Math.max(m[i - 1][j], m[i][j - 1]); return +(1 - m[x.length][y.length] / Math.max(1, Math.max(x.length, y.length))).toFixed(3); }
export function propose(manuscript_id, { version_sha256, pid, paragraph_sha256, operation, candidate, origin = "assistant", reason = null }) {
  const reg = rd(manuscript_id, "proposals.json", []), id = `PR-${String(reg.length + 1).padStart(4, "0")}`;
  const base = { proposal_id: id, manuscript_id, version_sha256, pid, paragraph_sha256, operation, origin, reason, candidate, candidate_sha256: sha(candidate || ""), created: now() };
  let auth;
  try {
    if (!candidate || !String(candidate).trim()) throw QE("E_INPUT", "Empty candidate.");
    if (/\n\s*\n/.test(candidate)) throw QE("E_GLOBAL_REWRITE", "A proposal covers one paragraph; multi-paragraph or whole-document rewriting is refused.");
    auth = authorise(manuscript_id, { version_sha256, pid, paragraph_sha256, operation });
  } catch (e) { const rec = { ...base, status: "refused", refusal: { code: e.code, reason: e.message } }; reg.push(rec); wr(manuscript_id, "proposals.json", reg); AU.append("proposal_refused", { manuscript_id, proposal_id: id, pid, code: e.code, origin }); return rec; }
  reg.push({ ...base, status: "proposed", original_sha256: auth.paragraph.sha256 }); wr(manuscript_id, "proposals.json", reg);
  AU.append("proposal_registered", { manuscript_id, proposal_id: id, pid, operation, origin, candidate_sha256: base.candidate_sha256 });
  return verify(manuscript_id, id);
}
/** VERIFY: operation limits, protected content, knowledge gate, semantic regression. Failure keeps the original. */
export function verify(manuscript_id, proposal_id) {
  const reg = rd(manuscript_id, "proposals.json", []), pr = reg.find(x => x.proposal_id === proposal_id); if (!pr) throw QE("E_NOT_FOUND", `No proposal ${proposal_id}.`);
  if (!["proposed", "verified", "review_required"].includes(pr.status)) return pr;
  let auth; try { auth = authorise(manuscript_id, pr); } catch (e) { pr.status = "refused"; pr.refusal = { code: e.code, reason: e.message }; wr(manuscript_id, "proposals.json", reg); return pr; }
  const o = auth.text, c = pr.candidate, eb = auth.contract.contract.evidence_boundary, checks = {};
  const ratio = changeRatio(o, c); checks.operation_scope = ratio <= OPERATIONS[pr.operation] ? { result: "pass", detail: `${Math.round(ratio * 100)}% of words changed; ${pr.operation} allows ${Math.round(OPERATIONS[pr.operation] * 100)}%` } : { result: "fail", detail: `${Math.round(ratio * 100)}% of words changed; ${pr.operation} allows ${Math.round(OPERATIONS[pr.operation] * 100)}%: outside the approved scope` };
  // knowledge_gate: new citations or numbers must be inside the contract's evidence boundary
  const cites = t => (t.match(/\([^()]*\b(?:19|20)\d{2}[a-z]?[^()]*\)/g) || []).flatMap(x => x.slice(1, -1).split(/;\s*/)).map(x => x.trim());
  const nums = t => (t.match(/(?<![\p{L}\d.])\d+(?:[.,]\d+)?%?/gu) || []);
  const newC = cites(c).filter(x => !cites(o).includes(x) && !eb.citations.some(e => x.includes(e))), newN = nums(c).filter(x => !nums(o).includes(x) && !eb.numbers.map(String).includes(x));
  checks.knowledge_gate = newC.length || newN.length ? { result: "fail", detail: `outside the evidence boundary: ${[...newC.map(x => "citation " + x), ...newN.map(x => "number " + x)].join(", ")}` } : { result: "pass", detail: "no citation or number outside the original and the contract's evidence boundary" };
  const reg2 = PR.regression(o, c, { protected_terms: auth.contract.contract.protected_terms || [], coauthored: auth.contract.contract.coauthored });
  checks.protected_content = reg2.protected_content.pass ? { result: "pass" } : { result: "fail", detail: reg2.protected_content.violations.map(v => v.detail).join("; ") };
  checks.semantic_regression = { result: reg2.decision, categories: reg2.categories };
  const failed = Object.values(checks).some(x => x.result === "fail" || x.result === "keep_original");
  pr.checks = checks; pr.verified_at = now();
  pr.status = failed ? "failed_original_kept" : reg2.decision === "scientific_review_required" ? "review_required" : "verified";
  pr.note = pr.status === "verified" ? "Deterministic checks found no regression. This does not establish that the meaning is the same; the author decides." : pr.status === "review_required" ? "Equivalence could not be established; the original stays unless a scientific review and the author approve." : "A check failed; the original is kept.";
  wr(manuscript_id, "proposals.json", reg); AU.append("proposal_verified", { manuscript_id, proposal_id, status: pr.status });
  return pr;
}
export function listProposals(manuscript_id, status) { return rd(manuscript_id, "proposals.json", []).filter(p => !status || p.status === status); }

/** AUTHOR APPROVAL: put verified (or reviewed) proposals to the author as one request bound to their exact text. */
export function requestApproval(manuscript_id, { proposal_ids, scientific_review = {} }) {
  const reg = rd(manuscript_id, "proposals.json", []), { v } = current(manuscript_id), items = [];
  for (const id of proposal_ids) {
    const p = reg.find(x => x.proposal_id === id); if (!p) throw QE("E_NOT_FOUND", `No proposal ${id}.`);
    if (p.status === "review_required" && !scientific_review[id]) throw QE("E_REVIEW_REQUIRED", `${id} needs a scientific review note before it can go to the author.`);
    if (!["verified", "review_required"].includes(p.status)) throw QE("E_NOT_VERIFIED", `${id} is ${p.status}; only verified proposals go to the author.`);
    if (p.version_sha256 !== v.sha256) throw QE("E_STALE_VERSION", `${id} was made for another version.`);
    items.push({ proposal_id: id, pid: p.pid, original_sha256: p.paragraph_sha256, candidate_sha256: p.candidate_sha256, scientific_review: scientific_review[id] || null });
  }
  const payload = { manuscript_id, version_sha256: v.sha256, items };
  const req = AP.request("proposals", { manuscript_id, summary: `Apply ${items.length} proposal(s) to version ${v.version}: ${items.map(i => `${i.proposal_id} (${i.pid}${i.scientific_review ? ", reviewed" : ""})`).join(", ")}`, payload });
  const all = rd(manuscript_id, "approval_payloads.json", {}); all[req.request_id] = payload; wr(manuscript_id, "approval_payloads.json", all);
  return req;
}

/** APPLY + REGRESSION CHECK. Only the proposals in the approved request; anything else is refused. */
export function apply(manuscript_id, { request_id }) {
  const r = AP.getRequest(request_id); if (r.kind !== "proposals") throw QE("E_APPROVAL_MISMATCH", `${request_id} does not approve proposals.`);
  const reg = rd(manuscript_id, "proposals.json", []), { m, v, text } = current(manuscript_id);
  if (v.status === "frozen") throw QE("E_FROZEN", "This version is frozen.");
  const payload = rd(manuscript_id, "approval_payloads.json", {})[request_id];
  if (!payload) throw QE("E_REVISION_NOT_REGISTERED", `${request_id} was not created from this manuscript's proposal register.`);
  if (payload.version_sha256 !== v.sha256) throw QE("E_STALE_VERSION", "The approval was given for another version of the manuscript.");
  // every approved item must still be in the register, unchanged
  const chosen = payload.items.map(it => { const p = reg.find(x => x.proposal_id === it.proposal_id); if (!p || !["verified", "review_required"].includes(p.status) || p.candidate_sha256 !== it.candidate_sha256 || p.paragraph_sha256 !== it.original_sha256) throw QE("E_REVISION_NOT_REGISTERED", `${it.proposal_id} is not in the register in the approved form.`); return p; });
  const ok = AP.consume(request_id, "proposals", payload);
  const paras = split(text), newParas = paras.map(p => { const pr = chosen.find(x => x.pid === p.pid); if (!pr) return p.text; if (p.sha256 !== pr.paragraph_sha256) throw QE("E_STALE_PARAGRAPH", `${p.pid} changed after approval.`); return pr.candidate; });
  const newText = newParas.join("\n\n");
  // REGRESSION CHECK over the whole manuscript: untouched paragraphs identical, protected content and numbers intact
  const after = split(newText), problems = [];
  if (after.length !== paras.length) problems.push("paragraph count changed");
  paras.forEach((p, i) => { if (!chosen.some(c => c.pid === p.pid) && after[i]?.sha256 !== p.sha256) problems.push(`${p.pid} changed although it was not approved`); });
  for (const c of chosen) { const o = paras.find(p => p.pid === c.pid).text, rg = PR.regression(o, c.candidate); if (rg.decision === "keep_original") problems.push(`${c.pid}: ${Object.entries(rg.categories).filter(([, x]) => x.result === "regression").map(([k]) => k).join(", ") || "protected content"}`); }
  const multiset = t => JSON.stringify((t.match(/(?<![\p{L}\d.])\d+(?:[.,]\d+)?%?/gu) || []).sort());
  if (multiset(text) !== multiset(newText) && chosen.every(c => multiset(paras.find(p => p.pid === c.pid).text) === multiset(c.candidate))) problems.push("numbers changed outside the approved proposals");
  if (problems.length) { for (const c of chosen) reg.find(x => x.proposal_id === c.proposal_id).status = "regression_failed_original_kept"; wr(manuscript_id, "proposals.json", reg); AU.append("apply_regression_failed", { manuscript_id, request_id, problems }); return { applied: false, problems, version: v.version, note: "The current version is unchanged." }; }
  const nv = { version: m.versions.length + 1, sha256: sha(newText), label: `applied ${request_id}`, created: now(), parent: v.version, status: "locked", origin: request_id, paragraphs: after.map(({ text: _, ...p }) => p) };
  fs.writeFileSync(path.join(mdir(manuscript_id), `v${nv.version}.txt`), newText, { mode: 0o600 });
  m.versions.push(nv); m.current = nv.version; wr(manuscript_id, "manuscript.json", m);
  for (const c of chosen) { const p = reg.find(x => x.proposal_id === c.proposal_id); p.status = "applied"; p.applied_in = nv.version; p.approval = ok; }
  for (const p of reg.filter(x => ["proposed", "verified", "review_required"].includes(x.status) && x.version_sha256 === v.sha256)) p.status = "stale";
  wr(manuscript_id, "proposals.json", reg);
  AU.append("proposals_applied", { manuscript_id, request_id, from_version: v.version, to_version: nv.version, sha256: nv.sha256, proposals: chosen.map(c => c.proposal_id) });
  return { applied: true, version: nv.version, sha256: nv.sha256, proposals: chosen.map(c => c.proposal_id), regression: "whole-manuscript regression check found no change outside the approved proposals", record: ok.record };
}

/** FREEZE: lock the current version permanently and export it to a new file. */
export function requestFreeze(manuscript_id) { const { v } = current(manuscript_id); return AP.request("freeze", { manuscript_id, summary: `Freeze version ${v.version} (SHA-256 ${v.sha256.slice(0, 16)}…) as final; no further changes`, payload: { manuscript_id, version: v.version, sha256: v.sha256 } }); }
export function freeze(manuscript_id, { request_id, out_dir }) {
  const { m, v, text } = current(manuscript_id), ok = AP.consume(request_id, "freeze", { manuscript_id, version: v.version, sha256: v.sha256 });
  v.status = "frozen"; v.frozen = ok; wr(manuscript_id, "manuscript.json", m);
  let file = null; if (out_dir) { fs.mkdirSync(out_dir, { recursive: true }); file = path.join(out_dir, `${manuscript_id}.v${v.version}.frozen.txt`); fs.writeFileSync(file, text, { flag: "wx" }); }
  AU.append("version_frozen", { manuscript_id, version: v.version, sha256: v.sha256, request_id });
  return { frozen: v.version, sha256: v.sha256, file, record: ok.record };
}

/** External editors (Grammarly, Paperpal, …): their output becomes unapproved proposals, never applied directly. */
export function importExternal(manuscript_id, { source, revised_text, operation = "copyedit" }) {
  const { v, text } = current(manuscript_id), orig = split(text), rev = parseText(revised_text).paragraphs.map(p => p.text), out = [];
  if (!/^[\w .-]{2,40}$/.test(source || "")) throw QE("E_INPUT", "Name the external source (e.g. Grammarly, Paperpal).");
  orig.forEach((p, i) => { const c = rev[i]; if (c == null || c === p.text) return; out.push(propose(manuscript_id, { version_sha256: v.sha256, pid: p.pid, paragraph_sha256: p.sha256, operation, candidate: c, origin: `external:${source}`, reason: `suggestion imported from ${source}` })); });
  if (rev.length !== orig.length) AU.append("external_paragraph_mismatch", { manuscript_id, source, original: orig.length, revised: rev.length });
  return { source, compared: Math.min(orig.length, rev.length), paragraph_count_differs: rev.length !== orig.length, proposals: out.map(p => ({ proposal_id: p.proposal_id, pid: p.pid, status: p.status, refusal: p.refusal?.code || null })), note: "Imported suggestions are unapproved proposals. They were checked like any other proposal and nothing was applied." };
}
export default { register, manifest, current, paragraphs, draftContract, activateContract, contractFor, requestScope, activateScope, authorise, propose, verify, listProposals, requestApproval, apply, requestFreeze, freeze, importExternal, OPERATIONS, CONTRACT_FIELDS };
