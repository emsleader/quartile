// Phase D: Integrity Gate (INT-01…20; T2–T8), revision plan/apply with checksums (REV-02), KEEP/LOCK (T1, T23),
// independent review (IER; T41), checksum-bound approvals (APP; T16), autonomous mode (D8), exact rollback (T15),
// originals unchanged (T24), DOCX round-trip (T38), no metadata written (T39), provenance (T34, T35, T40),
// co-authored voice (T9), argument order (T10), privacy (T11). Synthetic texts only.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import JSZip from "jszip";
const home = fs.mkdtempSync(path.join(os.tmpdir(), "qa-rev-")); process.env.QUARTILE_HOME = home;
const work = fs.mkdtempSync(path.join(os.tmpdir(), "qa-revwork-")); process.env.QUARTILE_IMPORT_DIRS = work;
const S = (await import("../../core/author/store.js")).default;
const GT = (await import("../../core/author/gate.js")).default;
const V = (await import("../../core/author/revise.js")).default;
const tool = async n => (await import(`../../tools/${n}.js`)).default;
const sha = t => crypto.createHash("sha256").update(t).digest("hex");
const { authorApproves, withApproval } = await import("../helpers/approve.js");
const rev = await tool("academic_revision"), apv = await tool("revision_approve"), rvw = await tool("revision_review"), rbk = await tool("revision_rollback"), aud = await tool("revision_audit"), prov = await tool("authorship_provenance");

// ---- Gate rule table (T2–T8, INT-01…16) ----
const G = (o, r, x) => GT.gate(o, r, x), res = (g, id) => g.checks.find(c => c.id === id).result;
assert.equal(G("Most firms did not apply.", "Most firms did not apply.").decision, "accept");
let g = G("Sales rose by 12% and costs by 5% (Smith, 2020).", "Sales rose by 5% and costs by 12% (Smith, 2020)."); assert.equal(res(g, "INT-01"), "fail", "T3 swap blocked"); assert.equal(g.decision, "keep_original");
assert.equal(res(G("T(d) = A(d) − N(d) for every episode.", "T(d) = A(d) + N(d) for every episode."), "INT-02"), "fail");
assert.equal(res(G("Fees were 40 EUR per session.", "Fees were 40 USD per session."), "INT-03"), "fail");
assert.equal(res(G("The survey ran from 14 October 2026.", "The survey ran from 15 October 2026."), "INT-04"), "fail");
assert.equal(res(G("T(d) = A(d) − N(d) for every episode.", "T(d) = A(d) − N(d) for each episode."), "INT-05"), "pass");
assert.equal(res(G("Three of the 167 records were eligible (n = 167).", "Three of the 176 records were eligible (n = 176)."), "INT-06"), "fail");
assert.equal(res(G("Wernli and Dietrich study Swiss firms.", "The authors study Swiss firms."), "INT-07"), "fail");
g = G("Size is associated with growth (Smith, 2020). Banks ask for collateral.", "Size is associated with growth. Banks ask for collateral (Smith, 2020)."); assert.ok(["review", "fail"].includes(res(g, "INT-08")), "T4 moved citation flagged"); assert.notEqual(g.decision, "accept");
assert.equal(res(G("We define usable activation as finance usable by the date.", "We define funding availability as finance usable by the date.", { protected_terms: ["usable activation"] }), "INT-09"), "fail", "T5");
assert.equal(res(G("Collateral is associated with discouragement.", "Collateral is a limitation."), "INT-10"), "fail");
assert.equal(res(G("H1: Rejected firms delay replacement.", "H1: Rejected firms postpone replacement."), "INT-11"), "fail");
assert.equal(res(G("Firms did not apply.", "Firms applied."), "INT-12"), "fail", "T8");
assert.equal(res(G("The results may suggest a link.", "The results show a link."), "INT-13"), "fail", "T7");
assert.equal(res(G("Size is associated with growth.", "Size causes growth."), "INT-14"), "fail", "T6");
assert.equal(res(G("This study cannot identify causal effects. Firms apply.", "Firms apply."), "INT-15"), "fail");
assert.equal(res(G("We screened 1,731 records.", "I screened 1,731 records.", { coauthored: true }), "INT-16"), "fail", "T9");
assert.equal(res(G("x", "1. Banks require 20 percent collateral (WBES).\n\n2. Small firms decide within 14 days.", { translation_source: "۱. بانک‌ها ۲۰ درصد وثیقه می‌خواهند (WBES).\n\n۲. شرکت‌ها در ۱۴ روز تصمیم می‌گیرند." }), "INT-17"), "pass", "T10");
assert.equal(res(G("x", "1. Small firms decide within 14 days.\n\n2. Banks require 20 percent collateral (WBES).", { translation_source: "۱. بانک‌ها ۲۰ درصد وثیقه می‌خواهند (WBES).\n\n۲. شرکت‌ها در ۱۴ روز تصمیم می‌گیرند." }), "INT-17"), "fail", "T10 order");
assert.ok(G("Banks ask for collateral.", "Banks ask for collateral (Lee, 2021).").decision === "proposal", "new citation → proposal");
assert.ok(G("a", "b").checks.length >= 19, "INT-20: every check listed");

// ---- profile and manuscript ----
S.create("synth-author", { entries: [{ field: "editorial_rules", value: "UK spelling in academic work.", check: { type: "spelling", variant: "british" } }, { field: "editorial_rules", value: "Avoid pivotal.", check: { type: "avoid", pattern: "\\bpivotal\\b" } }, { field: "confirmed_biography", value: "Managing Director of Northwind Fitness Kft in Szeged; " + ["test.author", "example.org"].join("@") + "." }] });
const ms = `1. Introduction

A large cash buffer carries a cost, but it can also protect the firm against a shortage that would be more expensive.

Moreover, we analyzed the records in order to test the model, and the evidence is descriptive only.

Cash, inventories and investment interact. Huynh (2024) finds shorter cycles (Huynh, 2024); Gatchev et al. (2010) model joint decisions (Gatchev et al., 2010); Hu (2017) studies debt maturity (Hu, 2017).

We define usable activation as finance that can be drawn by the date of a named commitment, so that A = F − D holds for every episode.

Collateral requirements cause firms to stop applying for bank loans in every market we know.

Funding

This research received no specific funding.`;
const msPath = path.join(work, "synthetic-manuscript.md"); fs.writeFileSync(msPath, ms); const msSha = sha(fs.readFileSync(msPath));

// diagnostic plan: decisions, nothing changed (T1)
let pl = await rev.handler({ path: msPath, mode: "diagnostic", coauthored: true });
const dec = Object.fromEntries(pl.passages.map(p => [p.opening.slice(0, 12), p.decision]));
assert.equal(dec["A large cash"], "KEEP"); assert.equal(dec["Moreover, we"], "CLEAN"); assert.equal(dec["Cash, invent"], "RECONSTRUCT"); assert.equal(dec["We define us"], "LOCK"); assert.equal(dec["Collateral r"], "REVIEW"); assert.equal(dec["This researc"], "LOCK", "disclosure locked (T23)");
assert.ok(pl.passages.every(p => p.reasons || p.decision === "KEEP"));
assert.equal(V.current(pl.revision_id), ms, "T1: diagnostic changes nothing");

// assisted plan: routine copyedit waits for the author; KEEP/LOCK refuse candidates; stale checksum refused
pl = await rev.handler({ path: msPath, mode: "assisted", coauthored: true, paper_id: "synth-paper" });
const P = k => pl.passages.find(p => p.opening.startsWith(k));
assert.equal(pl.pending.length, 1); assert.equal(pl.pending[0].status, "awaiting_author", "assisted: Quartile copyedit waits for the author");
let ap = await rev.handler({ action: "apply", revision_id: pl.revision_id, candidates: [
  { passage_id: P("A large cash").passage_id, source_sha256: P("A large cash").sha256, candidate: "A large cash buffer is costly, yet it can protect the firm against a costlier shortage.", reason: "shorter", contributor: { type: "assistant", name: "client assistant" } },
  { passage_id: P("We define").passage_id, source_sha256: P("We define").sha256, candidate: "We define usable activation as funds drawable by the date of a named commitment, so that A = F − D holds for every episode.", reason: "shorter", contributor: { type: "assistant", name: "client assistant" } },
  { passage_id: P("Funding").passage_id, source_sha256: P("Funding").sha256, candidate: "Funding details", reason: "x", contributor: { type: "assistant", name: "client assistant" } },
  { passage_id: P("Cash, invent").passage_id, source_sha256: "0".repeat(64), candidate: "x", reason: "x", contributor: { type: "assistant", name: "client assistant" } },
] });
assert.deepEqual(ap.applied_now.map(u => u.status), ["refused_keep", "locked", "locked", "stale"]);

// T41 + IER: RECONSTRUCT candidate needs an independent review; packet has no generator reasoning
const recon = "Cash, inventories and investment interact. Huynh (2024) finds shorter cycles (Huynh, 2024). Gatchev et al. (2010) model joint decisions (Gatchev et al., 2010). Hu (2017) studies debt maturity (Hu, 2017).";
ap = await rev.handler({ action: "apply", revision_id: pl.revision_id, candidates: [{ passage_id: P("Cash, invent").passage_id, source_sha256: P("Cash, invent").sha256, candidate: recon, reason: "SECRET REASONING: split the chain", contributor: { type: "assistant", name: "client assistant" } }] });
const ru = ap.applied_now[0]; assert.equal(ru.status, "awaiting_review");
const pk = await rvw.handler({ action: "packet", revision_id: pl.revision_id, unit_id: ru.unit_id });
assert.deepEqual(Object.keys(pk).sort(), ["candidate", "knowledge_items", "original", "questions", "revision_id", "unit_id"]); assert.ok(!JSON.stringify(pk).includes("SECRET REASONING"), "T41");
assert.equal((await rvw.handler({ action: "record", revision_id: pl.revision_id, unit_id: ru.unit_id, review: { reviewer: "client assistant", reviewer_kind: "configured_process", answers: { meaning_preserved: true, claim_strength_changed: false, assumption_as_fact: false, anything_lost: false, clearer: true } } })).code, "E_REVIEW_REQUIRED", "no self-review");
const rr = await rvw.handler({ action: "record", revision_id: pl.revision_id, unit_id: ru.unit_id, review: { reviewer: "Dr Human Editor", reviewer_kind: "human_editor", answers: { meaning_preserved: true, claim_strength_changed: false, assumption_as_fact: false, anything_lost: false, clearer: true } } });
assert.equal(rr.status, "awaiting_author", "assisted: reviewed, then the author decides");
// T16: approval bound to the candidate checksum; stale approvals refused
assert.equal((await apv.handler({ revision_id: pl.revision_id, unit_id: ru.unit_id, candidate_sha256: sha(recon), approver: "Synthetic Author" })).needs_approval, true, "a name is not approval");
assert.equal((await withApproval(apv, { revision_id: pl.revision_id, unit_id: ru.unit_id, candidate_sha256: "f".repeat(64) })).code, "E_STALE_CHECKSUM");
const ok = await withApproval(apv, { revision_id: pl.revision_id, unit_id: ru.unit_id, candidate_sha256: sha(recon) });
assert.equal(ok.status, "accepted"); assert.match(ok.record, /^USER DECISION — \d{4}-\d{2}-\d{2} — Synthetic Author: approve/);
// the copyedit unit made on the original passage is now fine to approve; a second candidate on an already-changed passage is stale
const ce = pl.pending[0]; const ceApprove = await withApproval(apv, { revision_id: pl.revision_id, unit_id: ce.unit_id, candidate_sha256: ce.candidate_sha256 }); assert.equal(ceApprove.status, "accepted");
assert.match(V.current(pl.revision_id), /we analysed the records to test the model/);
// reviewer objection returns the passage to REVIEW (IER-04)
const pl2 = await rev.handler({ path: msPath, mode: "assisted", coauthored: true });
const P2 = k => pl2.passages.find(p => p.opening.startsWith(k));
const a2 = await rev.handler({ action: "apply", revision_id: pl2.revision_id, candidates: [{ passage_id: P2("Cash, invent").passage_id, source_sha256: P2("Cash, invent").sha256, candidate: recon, reason: "split", contributor: { type: "local_model", name: "local-llm" } }] });
const obj = await rvw.handler({ action: "record", revision_id: pl2.revision_id, unit_id: a2.applied_now[0].unit_id, review: { reviewer: "reviewer-process", reviewer_kind: "configured_process", answers: { meaning_preserved: false, claim_strength_changed: false, assumption_as_fact: false, anything_lost: true, clearer: true } } });
assert.equal(obj.status, "objection"); assert.match(obj.review.label, /not independent human validation/);
// failed integrity checks keep the original; private profile details never enter the manuscript (T11)
const a3 = await rev.handler({ action: "apply", revision_id: pl2.revision_id, candidates: [
  { passage_id: P2("Moreover").passage_id, source_sha256: P2("Moreover").sha256, candidate: "We analysed the records to test the model at Northwind Fitness Kft, and the evidence is descriptive only.", reason: "context", contributor: { type: "assistant", name: "client assistant" } },
  { passage_id: P2("Moreover").passage_id, source_sha256: P2("Moreover").sha256, candidate: "I analysed the records to test the model, and the evidence is descriptive only.", reason: "person", contributor: { type: "assistant", name: "client assistant" } },
] });
assert.deepEqual(a3.applied_now.map(u => u.status), ["kept_original", "kept_original"]);
assert.ok(!V.current(pl2.revision_id).includes("Northwind"), "T11");

// D8 autonomous: routine CLEAN change accepted automatically; RECONSTRUCT clarity accepted after independent review; REVIEW waits for the author
const pl3 = await rev.handler({ path: msPath, mode: "autonomous", coauthored: true });
assert.match(V.current(pl3.revision_id), /we analysed the records to test the model/, "Quartile copyedit applied automatically");
const P3 = k => pl3.passages.find(p => p.opening.startsWith(k) || p.opening.includes(k));
const a4 = await rev.handler({ action: "apply", revision_id: pl3.revision_id, candidates: [
  { passage_id: P3("Cash, invent").passage_id, source_sha256: P3("Cash, invent").sha256, candidate: recon, reason: "split", contributor: { type: "assistant", name: "client assistant" } },
  { passage_id: P3("Collateral r").passage_id, source_sha256: P3("Collateral r").sha256, candidate: "Collateral requirements cause firms to stop applying for bank loans in the markets studied.", reason: "scope", kind: "substantive", contributor: { type: "assistant", name: "client assistant" } },
] });
assert.deepEqual(a4.applied_now.map(u => u.status), ["awaiting_review", "awaiting_review"]);
const r4 = await rvw.handler({ action: "record", revision_id: pl3.revision_id, unit_id: a4.applied_now[0].unit_id, review: { reviewer: "reviewer-process", reviewer_kind: "configured_process", answers: { meaning_preserved: true, claim_strength_changed: false, assumption_as_fact: false, anything_lost: false, clearer: true } } });
assert.equal(r4.status, "accepted", "reviewed RECONSTRUCT clarity accepted in autonomous mode");
const r5 = await rvw.handler({ action: "record", revision_id: pl3.revision_id, unit_id: a4.applied_now[1].unit_id, review: { reviewer: "reviewer-process", reviewer_kind: "configured_process", answers: { meaning_preserved: true, claim_strength_changed: false, assumption_as_fact: false, anything_lost: false, clearer: true } } });
assert.equal(r5.status, "awaiting_author", "substantive change waits for the author even in autonomous mode");
// T15: exact rollback; T24: the original file is unchanged
const rb1 = await rbk.handler({ revision_id: pl3.revision_id }); assert.equal(rb1.text, ms); assert.equal(rb1.exact, true);
assert.equal(sha(fs.readFileSync(msPath)), msSha, "T24");
// audit fields (§21) and provenance from the audit (T34, T35, T40)
const au = await aud.handler({ revision_id: pl.revision_id });
for (const k of ["unit_id", "original", "candidate", "accepted_passage", "justification", "original_sha256", "candidate_sha256", "actual_contributor", "tools_used", "knowledge_item_ids", "finding_ids", "integrity", "independent_review", "approval", "status", "provenance", "timestamp", "profile_version"]) assert.ok(k in au.units[0], k);
assert.ok(au.software_version && au.author_id === "synth-author");
const pv = await prov.handler({ revision_id: pl.revision_id });
assert.equal(pv.assistance_report.accepted_changes, au.units.filter(u => u.status === "accepted").length, "T40 matches the audit");
assert.equal(pv.assistance_report.ai_assisted_changes, au.units.filter(u => u.status === "accepted" && ["assistant", "local_model"].includes(u.actual_contributor.type)).length);
const changed = pv.passages.find(p => p.authorship_status === "AI-assisted editorial revision"); assert.ok(changed, "T34: approved assistant text stays AI-assisted"); assert.ok(changed.author_approval);
assert.ok(pv.passages.filter(p => p.original_checksum === p.revision_checksum).every(p => p.authorship_status === "unknown provenance"), "T35: unknown stays unknown");

// T38 / T39: DOCX round trip — formatting, tables and file properties preserved; tracked changes name the contributor
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const para = t => `<w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const z = new JSZip(); z.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>');
z.file("docProps/core.xml", '<?xml version="1.0"?><cp:coreProperties xmlns:cp="x" xmlns:dc="y"><dc:creator>Synthetic Author</dc:creator></cp:coreProperties>');
z.file("word/document.xml", `<?xml version="1.0"?><w:document ${W}><w:body>${para("Moreover, we analyzed the records in order to test the model, and the evidence is descriptive only.")}<w:tbl><w:tr><w:tc>${para("Table cell value 0.31")}</w:tc></w:tr></w:tbl>${para("A large cash buffer carries a cost, but it can also protect the firm against a shortage that would be more expensive.")}</w:body></w:document>`);
const dxPath = path.join(work, "synthetic.docx"); fs.writeFileSync(dxPath, await z.generateAsync({ type: "nodebuffer" })); const dxSha = sha(fs.readFileSync(dxPath));
const pd = await rev.handler({ path: dxPath, mode: "autonomous", coauthored: true });
assert.equal(pd.source.kind, "docx");
const out = path.join(work, "out"); assert.equal((await rev.handler({ action: "export", revision_id: pd.revision_id, out_dir: out })).needs_approval, true, "export needs the author"); const ex = await withApproval(rev, { action: "export", revision_id: pd.revision_id, out_dir: out });
assert.match(ex.file, /synthetic\.quartile-clean\.docx$/); assert.equal(ex.applied, 1);
const oz = await JSZip.loadAsync(fs.readFileSync(ex.file)), doc = await oz.file("word/document.xml").async("string");
assert.match(doc, /we analysed the records to test the model/); assert.match(doc, /<w:rFonts w:ascii="Times New Roman"\/><w:sz w:val="24"\/>/, "run formatting kept");
assert.match(doc, /<w:tbl>[\s\S]*Table cell value 0\.31[\s\S]*<\/w:tbl>/, "table kept");
assert.equal(await oz.file("docProps/core.xml").async("string"), await z.file("docProps/core.xml").async("string"), "T39: properties untouched");
const tx = await withApproval(rev, { action: "export", revision_id: pd.revision_id, out_dir: out, tracked: true }); const tdoc = await (await JSZip.loadAsync(fs.readFileSync(tx.file))).file("word/document.xml").async("string");
assert.match(tdoc, /<w:del w:id="\d+" w:author="Quartile copyedit rules"/); assert.match(tdoc, /<w:ins /);
assert.equal((await withApproval(rev, { action: "export", revision_id: pd.revision_id, out_dir: out })).code, "E_EXISTS", "never overwrites");
assert.equal(sha(fs.readFileSync(dxPath)), dxSha, "T24: original .docx unchanged");

// ACT-11: without a profile Quartile reports and stores nothing
const ctl = await tool("author_profile_control"); await ctl.handler({ action: "delete", confirm: "synth-author" });
const np = await rev.handler({ path: msPath, mode: "diagnostic" }); assert.equal(np.stored, false); assert.match(np.note, /ACT-11/);
console.log("author revision: ok");
