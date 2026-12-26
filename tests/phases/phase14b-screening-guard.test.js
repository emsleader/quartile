// Screening workspace through the tools: decisions need the reviewer's own token; protocol changes, reviewers,
// unblinding, consensus and confirmed objective exclusions need the author's approval; tokens are not returned.
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const home = fs.mkdtempSync(path.join(os.tmpdir(), "qa-scr-")); process.env.QUARTILE_HOME = home; 
const H = await import("../helpers/approve.js"); H.enrolAuthor("Synthetic Author");
const t = n => import(`../../tools/${n}.js`).then(m => m.default);
const proj = await t("screening_project"), dec = await t("screening_decide"), auto = await t("screening_auto"), conf = await t("screening_conflicts");
const W = (await import("../../core/library/workspace.js")).default, LB = await import("../../core/library/index.js");
const L = await W.ensureWorkspace(await LB.openLibrary());
const ids = [{ title: "Cash buffers of small service firms", type: "article-journal" }, { title: "Proceedings: SME finance in services", abstract: "Conference paper.", type: "paper-conference" }, { title: "Leasing in fitness studios", type: "article-journal" }]
  .map((c, i) => L.add({ ...c, abstract: c.abstract || "Small and medium-sized service enterprises and equipment finance, lease and credit. ".repeat(3), DOI: `10.5555/g.${i}` }, { collection: "SYN" }).id);
await proj.handler({ action: "create", review: "SYN", preset: "slr2", collection: "SYN", reviewer: "SMA" });
// adding a reviewer needs approval; the token goes to a private file
let r = await proj.handler({ action: "add_reviewer", review: "SYN", reviewer: "R2", role: "reviewer", show_suggestions: false });
assert.equal(r.needs_approval, true); assert.equal(r.changed, false);
r = await H.withApproval(proj, { action: "add_reviewer", review: "SYN", reviewer: "R2", role: "reviewer", show_suggestions: false });
assert.equal(r.token, undefined, "the token is not returned to the caller"); assert.equal(r.delivered, "private file");
assert.equal((fs.statSync(r.file).mode & 0o777), 0o600); const token = fs.readFileSync(r.file, "utf8").match(/t=([\w-]+)/)[1];
const sma = await H.withApproval(proj, { action: "add_reviewer", review: "SYN", reviewer: "SMA", role: "owner" });
// a decision needs the reviewer's token; a name is not enough
assert.equal((await dec.handler({ action: "decide", review: "SYN", item_id: ids[0], reviewer: "R2", decision: "include" })).code, "E_REVIEWER_TOKEN");
assert.equal((await dec.handler({ action: "decide", review: "SYN", item_id: ids[0], token: "forged-token", decision: "include" })).code, "E_REVIEWER_TOKEN");
const d = await dec.handler({ action: "decide", review: "SYN", item_id: ids[0], token, decision: "include" }); assert.equal(d.reviewer, "R2");
// protocol change, unblinding and consensus need approval
assert.equal((await proj.handler({ action: "configure", review: "SYN", config: { blind: false } })).needs_approval, true);
assert.equal((await proj.handler({ action: "unblind", review: "SYN", reviewer: "SMA" })).needs_approval, true);
assert.equal(W.getProject(L, "SYN").blind, true, "still blind");
assert.equal((await conf.handler({ action: "resolve", review: "SYN", item_id: ids[0], decision: "include", resolved_by: "SMA" })).needs_approval, true);
const cr = await H.withApproval(conf, { action: "resolve", review: "SYN", item_id: ids[0], decision: "include" }); assert.ok(!cr.error, JSON.stringify(cr));
// objective exclusions: preview is free; confirm needs approval bound to the exact items
await auto.handler({ action: "run", review: "SYN" });
const pv = await auto.handler({ action: "apply_objective", review: "SYN", reviewer: "SMA" }); assert.equal(pv.status, "preview"); assert.ok(pv.would_record >= 1, "the conference paper is an objective exclusion");
const q = await auto.handler({ action: "apply_objective", review: "SYN", reviewer: "SMA", confirm: true }); assert.equal(q.needs_approval, true);
const before = L.h.all("SELECT * FROM screening WHERE review = 'SYN' AND reviewer = 'SMA'").length;
assert.equal(before, 0, "nothing recorded before approval");
{ const id = H.authorApproves(q); const done = await auto.handler({ action: "apply_objective", review: "SYN", reviewer: "SMA", confirm: true, approval_request_id: id }); assert.equal(done.status, "recorded"); }
void sma;
console.log("phase14b screening guard: ok");
