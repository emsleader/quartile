// SWGP 1.0 acceptance tests (specification section 10), on synthetic text.
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
process.env.QUARTILE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "qa-gov-"));
const H = await import("../helpers/approve.js"); H.enrolAuthor("Synthetic Author");
const AP = (await import("../../core/governance/approval.js")).default, AU = (await import("../../core/governance/audit.js")).default;
const wg = (await import("../../tools/writing_governance.js")).default, aa = (await import("../../tools/author_approve.js")).default, pr = (await import("../../tools/proofread_submission.js")).default;
const call = a => wg.handler(a);
const MS = `A Synthetic Paper

1. Introduction

Moreover, we analyzed the records in order to test the model, and the evidence may be descriptive only (Smith, 2020).

We define usable activation as the date at which funds can be spent. Usable activation is measured per route, as shown in Table 2.

Under the assumption that costs are equal, the faster route yields a higher value, so that V = F − D for every episode.

The owner said that "waiting for the bank is the real cost of a loan" during the interview.

It is important to note that firms differ. It is important to note that banks differ as well.

It is important to note that lenders respond slowly. Proposition 1 holds under equal costs. Proposition 2 holds under unequal costs.

This research received no specific funding.`;
const reg = await call({ action: "register", manuscript_id: "synthetic-ms", text: MS });
assert.match(reg.status, /locked/);
let P = await call({ action: "paragraphs", manuscript_id: "synthetic-ms" });
const para = re => P.paragraphs.find(p => re.test(p.text));
const p1 = para(/^Moreover/), pDef = para(/^We define/), pEq = para(/^Under the assumption/), pQ = para(/^The owner said/), pFund = para(/no specific funding/), pRep = para(/^It is important to note that firms/);
const prop = (p, candidate, operation = "copyedit", extra = {}) => call({ action: "propose", manuscript_id: "synthetic-ms", version_sha256: P.version_sha256, pid: p.pid, paragraph_sha256: p.sha256, operation, candidate, ...extra });
const C = { responsibility: "states the method and its limit", knowledge_base: "the firm records", author_reasoning: "records allow a descriptive test", central_claim: "the evidence is descriptive", evidence_boundary: { citations: ["Smith, 2020"], numbers: [] }, argumentative_function: "method", writing_strategy: "plain statement of what was done" };
const activate = async p => { const d = await call({ action: "contract_draft", manuscript_id: "synthetic-ms", pid: p.pid, contract: C }); H.authorApproves(d); return call({ action: "contract_activate", manuscript_id: "synthetic-ms", pid: p.pid, request_id: d.approval.request_id }); };
const NEW1 = "We analysed the records to test the model, and the evidence may be descriptive only (Smith, 2020).";

// 1. unauthorised revisions are rejected: no contract, then no scope
let r = await prop(p1, NEW1); assert.equal(r.status, "refused"); assert.equal(r.refusal.code, "E_NO_CONTRACT");
assert.equal((await activate(p1)).status, "active");
r = await prop(p1, NEW1); assert.equal(r.refusal.code, "E_DENIED_SCOPE");
for (const p of [pDef, pEq, pQ, pRep]) await activate(p);
const sc = await call({ action: "scope_request", manuscript_id: "synthetic-ms", version_sha256: P.version_sha256, items: [{ pid: p1.pid, operations: ["copyedit"] }, { pid: pDef.pid, operations: ["copyedit"] }, { pid: pEq.pid, operations: ["clarify"] }, { pid: pQ.pid, operations: ["clarify"] }, { pid: pRep.pid, operations: ["restructure"] }] });
H.authorApproves(sc); await call({ action: "scope_activate", manuscript_id: "synthetic-ms", request_id: sc.approval.request_id });
const ok1 = await prop(p1, NEW1); assert.equal(ok1.status, "verified"); assert.match(ok1.note, /does not establish that the meaning is the same/);
assert.equal((await call({ action: "apply", manuscript_id: "synthetic-ms", request_id: "AR-0000000000" })).code, "E_NOT_FOUND");
assert.equal((await call({ action: "apply", manuscript_id: "synthetic-ms", request_id: sc.approval.request_id })).code, "E_APPROVAL_MISMATCH", "a scope approval cannot apply proposals");
// a proposal changed in the register after approval is refused
const aq = await call({ action: "request_approval", manuscript_id: "synthetic-ms", proposal_ids: [ok1.proposal_id] });
assert.equal((await call({ action: "apply", manuscript_id: "synthetic-ms", request_id: aq.request_id })).code, "E_APPROVAL_REQUIRED", "not yet approved");
H.authorApproves(aq);
const regFile = path.join(process.env.QUARTILE_HOME, "governance", "manuscripts", "synthetic-ms", "proposals.json"), saved = fs.readFileSync(regFile, "utf8");
const tampered = JSON.parse(saved); tampered.find(x => x.proposal_id === ok1.proposal_id).candidate_sha256 = "0".repeat(64); fs.writeFileSync(regFile, JSON.stringify(tampered));
assert.equal((await call({ action: "apply", manuscript_id: "synthetic-ms", request_id: aq.request_id })).code, "E_REVISION_NOT_REGISTERED");
fs.writeFileSync(regFile, saved);
const applied = await call({ action: "apply", manuscript_id: "synthetic-ms", request_id: aq.request_id });
assert.equal(applied.applied, true); assert.equal(applied.version, 2);
const v2 = (await call({ action: "paragraphs", manuscript_id: "synthetic-ms" }));
assert.ok(v2.paragraphs.some(p => p.text === NEW1));
assert.deepEqual(v2.paragraphs.filter(p => p.pid !== p1.pid).map(p => p.text), P.paragraphs.filter(p => p.pid !== p1.pid).map(p => p.text), "nothing else changed");

// 2. the wrong manuscript version is rejected
r = await prop(pDef, "We define usable activation as the date at which funds can be spent; it is measured per route, as shown in Table 2.");
assert.equal(r.refusal.code, "E_STALE_VERSION");
assert.equal((await call({ action: "scope_request", manuscript_id: "synthetic-ms", version_sha256: P.version_sha256, items: [{ pid: pDef.pid, operations: ["copyedit"] }] })).code, "E_STALE_VERSION");
P = v2; // continue on the current version; contracts and scopes were tied to the old paragraph hashes and versions
const pDef2 = P.paragraphs.find(p => p.pid === pDef.pid);
assert.equal((await prop(pDef2, "We define usable activation as the date at which funds can be spent. It is measured per route, as shown in Table 2.")).refusal.code, "E_DENIED_SCOPE", "a scope approved for version 1 does not carry over");
const sc2 = await call({ action: "scope_request", manuscript_id: "synthetic-ms", version_sha256: P.version_sha256, items: [{ pid: pDef.pid, operations: ["copyedit"] }, { pid: pEq.pid, operations: ["clarify"] }, { pid: pQ.pid, operations: ["clarify"] }, { pid: pRep.pid, operations: ["restructure"] }] });
H.authorApproves(sc2); await call({ action: "scope_activate", manuscript_id: "synthetic-ms", request_id: sc2.approval.request_id });
const gp = re => P.paragraphs.find(p => re.test(p.text));

// 3. changes outside the approved scope are rejected
assert.equal((await prop(gp(/no specific funding/), "This study had no specific funding.")).refusal.code, "E_PROTECTED");
assert.equal((await prop(gp(/^We define/), "We define usable activation as the date at which funds can be spent. Usable activation is measured per route, as shown in Table 2.", "grammar")).refusal.code, "E_DENIED_SCOPE", "grammar was not approved for this paragraph");
const big = await prop(gp(/^We define/), "Usable activation, our central notion, marks the moment money becomes spendable; each financing route gets its own reading, reported in Table 2.");
assert.equal(big.status, "failed_original_kept"); assert.equal(big.checks.operation_scope.result, "fail");

// 4. self-authorisation by an assistant is rejected
const before = AP.listRequests("pending").length;
const fakeFlags = await call({ action: "apply", manuscript_id: "synthetic-ms", request_id: undefined, approved: true });
assert.equal(fakeFlags.code, "E_INPUT");
assert.equal((await aa.handler({ action: "decide", request_id: sc2.approval.request_id, code: "123456" })).code, "E_APPROVAL_STATE");
const pend = AP.request("probe", { summary: "probe", payload: { x: 1 } });
assert.equal((await aa.handler({ action: "decide", request_id: pend.request_id, code: "000000" })).code, "E_APPROVAL_CODE", "an invented code fails");
const used = H.nextCode(); AP.decideWithCode(AP.request("probe", { summary: "a", payload: 1 }).request_id, used);
assert.equal((await aa.handler({ action: "decide", request_id: pend.request_id, code: used })).code, "E_APPROVAL_REPLAY", "a used code cannot be reused");
assert.throws(() => AP.decideInTerminal(pend.request_id, pend.check), e => e.code === "E_TTY_REQUIRED", "terminal approval needs a terminal");
assert.throws(() => AP.enrol({ author_name: "Assistant" }), e => e.code === "E_TTY_REQUIRED", "enrolment needs a terminal");
assert.ok(!Object.keys(aa.inputSchema).some(k => /enrol|secret|approved|approver|confirm/.test(k)), "no tool input can enrol or assert approval");
process.env.QUARTILE_APPROVAL_MODE = "cli"; assert.equal((await aa.handler({ action: "decide", request_id: pend.request_id, code: H.nextCode() })).code, "E_APPROVAL_CHANNEL"); delete process.env.QUARTILE_APPROVAL_MODE;
for (const [name, args] of [["revision_approve", { revision_id: "R", unit_id: "U1", candidate_sha256: "a".repeat(64), approver: "Author", approved: true }], ["author_style_feedback", { key: "k", decision: "approve", confirmed_by_author: true }], ["author_profile_update", { changes: { approve: ["E1"] }, confirmed_by_author: true }], ["record_lessons", { action: "approve", lesson_id: "L1", owner_confirm: true }]]) {
  const t = (await import(`../../tools/${name}.js`)).default, out = await t.handler(args);
  assert.equal(out.needs_approval, true, `${name}: flags and names are not approval`); assert.equal(out.changed, false);
}
assert.ok(AP.listRequests("pending").length > before);

// 5. protected scientific content is preserved
const pe = gp(/^Under the assumption/), pq = gp(/^The owner said/);
let x = await prop(pe, "Under the assumption that costs are equal, the faster route yields a higher value, so that V = F + D for every episode.", "clarify"); assert.equal(x.status, "failed_original_kept"); assert.equal(x.checks.protected_content.result, "fail");
x = await prop(pe, "If costs are equal, the faster route yields a higher value, so that V = F − D for every episode.", "clarify"); assert.equal(x.status, "failed_original_kept", "the assumption wording is protected");
x = await prop(pq, "The owner said that \"waiting for the bank is the true cost of a loan\" during the interview.", "clarify"); assert.equal(x.status, "failed_original_kept", "quotations are verbatim");
x = await prop(gp(/^We define/), "We define usable activation as the date at which funds can be spent. Usable activation is measured per route, as shown in Table 3."); assert.equal(x.status, "failed_original_kept", "table references are protected");
x = await prop(P.paragraphs.find(p => p.text === NEW1) || gp(/^We analysed/), "We analysed the records to test the model, and the evidence is descriptive only (Smith, 2020).");
assert.ok(["refused", "failed_original_kept"].includes(x.status), "a hedge cannot be removed (and this paragraph has no contract at the new hash)");
const reg2 = await call({ action: "regression", original: "The effect may be small (Lee, 2019).", candidate: "The effect is small (Lee, 2019)." }); assert.equal(reg2.decision, "keep_original");

// 6. unnecessary cross-paragraph repetition is detected; 7. legitimate scientific repetition is preserved
const au = await call({ action: "pattern_audit", manuscript_id: "synthetic-ms" });
const imp = au.findings.find(f => /important to note/.test(f.phrase || "")); assert.ok(imp && imp.classification === "unnecessary" && imp.locations.length >= 2, "generic repetition flagged with locations");
assert.ok(imp.explanation && imp.examples.length);
const term = au.findings.find(f => /usable activation/.test(f.phrase || "")); assert.ok(!term || term.classification === "legitimate", "a defined term is legitimate repetition");
const au2 = await call({ action: "pattern_audit", text: "A\n\n1. Intro\n\nWe define usable activation (UA) as the spend date. Usable activation is measured per route.\n\nUsable activation differs from access. Usable activation is observed per decision.\n\nUsable activation depends on the lender. The regression coefficient is positive.\n\nThe regression coefficient is stable. The regression coefficient is small.\n\nThe regression coefficient is robust." });
assert.ok(au2.findings.filter(f => /usable activation|regression coefficient/.test(f.phrase || "")).every(f => f.classification === "legitimate"), "terminology and method terms are legitimate");
assert.match(au2.note, /no variation targets/);
const syn = (await call({ action: "pattern_audit", text: "A\n\n1. Intro\n\nProposition 1 holds under equal costs. Proposition 2 holds under unequal costs. Proposition 3 holds under shocks. Proposition 4 holds always." })).findings.filter(f => f.level === "syntactic");
assert.ok(syn.every(f => f.classification === "legitimate"), "parallel propositions are legitimate");

// 8. automatic global rewriting is rejected
x = await prop(gp(/^It is important to note that firms/), "Firms differ.\n\nBanks differ as well.", "restructure"); assert.equal(x.refusal.code, "E_GLOBAL_REWRITE");
const files = [{ name: "manuscript.txt", text: MS }];
const pv = await pr.handler({ files, revisions: [{ file: "manuscript.txt", paragraph: "p3", text: NEW1 }] });
assert.equal(pv.mode, "verify"); assert.ok(pv.files[0].text.includes("Moreover, we analyzed"), "proofread verification applies nothing");
const ext = await call({ action: "import_external", manuscript_id: "synthetic-ms", source: "Grammarly", revised_text: (await call({ action: "paragraphs", manuscript_id: "synthetic-ms" })).paragraphs.map(p => p.text.replace("firms differ", "companies differ")).join("\n\n") });
assert.ok(ext.proposals.length >= 1 && ext.proposals.every(p => p.status !== "applied")); assert.match(ext.note, /nothing was applied/);
assert.equal((await call({ action: "paragraphs", manuscript_id: "synthetic-ms" })).version, 2, "import changed nothing");
const live = await pr.handler({ files, live: true }); assert.equal(live.needs_approval, true, "network use needs the author's approval"); assert.equal(live.approval.kind, "network");

// 9. the original is preserved when verification fails
assert.equal((await call({ action: "request_approval", manuscript_id: "synthetic-ms", proposal_ids: [big.proposal_id] })).code, "E_NOT_VERIFIED");
const rv = await prop(gp(/^It is important to note that firms/), "Firms differ, and banks differ as well; it is important to note that.", "restructure");
if (rv.status === "review_required") assert.equal((await call({ action: "request_approval", manuscript_id: "synthetic-ms", proposal_ids: [rv.proposal_id] })).code, "E_REVIEW_REQUIRED");
assert.equal((await call({ action: "paragraphs", manuscript_id: "synthetic-ms" })).version, 2);

// 10. no claim of successful verification without evidence
assert.match(pv.log.find(e => e.paragraph === "p3")?.originality || "voice samples checked; corpus check not run", /not run|pass|voice/);
assert.ok(!/^pass$/.test(pv.log.find(e => e.paragraph === "p3")?.originality || "") || fs.existsSync(process.env.QUARTILE_CORPUS || "/nonexistent"), "no 'pass' without a corpus");
assert.match(pv.references[0].live, /not run/);
const vc = await call({ action: "voice_check", project_id: "proj-a", text: MS }); assert.equal(vc.status, "no_profile");
const vp = await call({ action: "voice_profile", project_id: "proj-a", samples: [{ text: MS, provenance: "ai_assisted" }, { text: MS, provenance: "edited" }] });
assert.equal(vp.insufficient_data, true, "assisted and edited samples never build the profile");
assert.equal(reg2.note.includes("does not establish"), true);
const unknown = await call({ action: "regression", original: "The result holds (Lee, 2019).", candidate: "The result holds (Kim, 2021)." }); assert.notEqual(unknown.decision, "no_regression_detected");

// freeze, and the audit trail
const fq = await call({ action: "freeze_request", manuscript_id: "synthetic-ms" }); H.authorApproves(fq);
const out = fs.mkdtempSync(path.join(os.tmpdir(), "qa-frz-")); const fz = await call({ action: "freeze", manuscript_id: "synthetic-ms", request_id: fq.request_id, out_dir: out });
assert.equal(fz.frozen, 2, JSON.stringify(fz)); assert.ok(fs.existsSync(fz.file));
P = await call({ action: "paragraphs", manuscript_id: "synthetic-ms" }); assert.equal(P.status, "frozen");
assert.equal((await prop(P.paragraphs.find(p => /^We define/.test(p.text)), "x y z")).refusal.code, "E_FROZEN");
assert.equal((await call({ action: "verify_log" })).ok, true);
const lf = path.join(process.env.QUARTILE_HOME, "governance", "audit.log"), lines = fs.readFileSync(lf, "utf8").trim().split("\n"); lines.splice(3, 1); fs.writeFileSync(lf, lines.join("\n") + "\n");
const broken = await call({ action: "verify_log" }); assert.equal(broken.ok, false); assert.equal(broken.broken_at, 4);
console.log("SWGP governance acceptance: ok");
