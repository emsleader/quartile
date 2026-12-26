// Phase 14 (LIB-11): screening workspace — project with protocol codes, reviewers and tokens, blind mode,
// rule suggestions that never become judgement decisions, objective batch only with confirm, seeded samples,
// conflicts and consensus, order warnings, audit log, Excel export, and the web API with token checks.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.QUARTILE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "q14-ws-"));
const L = await import("../../core/library/index.js");
const W = (await import("../../core/library/workspace.js")).default;
const { TOOLS } = await import("../../tools/index.js");
for (const n of ["screening_project", "screening_decide", "screening_auto", "screening_conflicts", "screening_export"]) assert.ok(TOOLS.find(t => t.name === n), n);

const lib = await W.ensureWorkspace(await L.openLibrary());
const recs = [
  { title: "Leasing of imaging equipment by small dental clinics", abstract: "We study how SMEs in dental services finance costly imaging equipment through leasing and bank loans; losing the scanner stops treatment. ".repeat(3), type: "article-journal", language: "en" },
  { title: "Proceedings: SME finance in manufacturing", abstract: "Conference paper.", type: "paper-conference" },
  { title: "Investment of large manufacturing firms", abstract: "We analyse capital expenditure of large firms in manufacturing and their factory machinery investment and financing in listed companies over twenty years with panel data methods. ".repeat(2), type: "article-journal" },
  { title: "Editorial: special issue on services", abstract: "", type: "article-journal" },
  { title: "Customer satisfaction in hotels", abstract: "We survey hotel guests about satisfaction, room quality and staff friendliness in many cities, using structural equation modelling on a large sample of travellers across seasons and locations. ".repeat(2), type: "article-journal" },
  { title: "Kis- és középvállalkozások finanszírozása", abstract: "Magyar nyelvű cikk.", type: "article-journal", language: "hu" },
];
const ids = recs.map((c, i) => lib.add({ ...c, DOI: `10.5555/ws.${i}` }, { collection: "SLR2-test" }).id);

// project and reviewers
const p = W.createProject(lib, { review: "SLR2-test", preset: "slr2" });
assert.equal(p.items, 6); assert.ok(p.codes.includes("S1"));
assert.throws(() => W.createProject(lib, { review: "SLR2-test" }), /already exists/);
const owner = W.addReviewer(lib, { review: "SLR2-test", reviewer: "SMA", role: "owner" });
const second = W.addReviewer(lib, { review: "SLR2-test", reviewer: "R2" });
assert.equal(owner.show_suggestions, true); assert.equal(second.show_suggestions, false);
assert.equal(W.authenticate(lib, owner.token).reviewer, "SMA"); assert.equal(W.authenticate(lib, "wrong"), null);
assert.throws(() => W.addReviewer(lib, { review: "SLR2-test", reviewer: "consensus" }), /cannot be/);

// suggestions
const run = W.runSuggestions(lib, "SLR2-test");
assert.equal(run.items, 6);
const sug = Object.fromEntries(W.listSuggestions(lib, "SLR2-test").items.map(s => [s.item_id, s]));
assert.equal(sug[ids[0]].suggestion, "include");
assert.equal(sug[ids[1]].code, "V3"); assert.equal(sug[ids[1]].kind, "objective");
assert.equal(sug[ids[2]].suggestion, "exclude"); assert.equal(sug[ids[2]].code, "P1"); assert.equal(sug[ids[2]].kind, "judgement");
assert.equal(sug[ids[3]].code, "V6");
assert.equal(sug[ids[4]].code, "F1");
assert.equal(sug[ids[5]].code, "L1");

// objective batch: preview, then confirm; judgement rules refused
const prev = W.applyObjective(lib, { review: "SLR2-test", reviewer: "SMA" });
assert.equal(prev.status, "preview"); assert.equal(prev.would_record, 3);
assert.equal(lib.h.all("SELECT * FROM screening WHERE review = 'SLR2-test'").length, 0);
assert.throws(() => W.applyObjective(lib, { review: "SLR2-test", reviewer: "SMA", rules: ["JDG-POPULATION"], confirm: true }), /Only objective/);
assert.throws(() => W.applyObjective(lib, { review: "SLR2-test", reviewer: "consensus", confirm: true }), /named human/);
const done = W.applyObjective(lib, { review: "SLR2-test", reviewer: "SMA", confirm: true });
assert.equal(done.recorded, 3);
assert.match(lib.h.get("SELECT note FROM screening_notes WHERE item_id = ?", [ids[1]]).note, /Rule-assisted \(OBJ-CONFERENCE/);
assert.equal(lib.h.get("SELECT decision FROM screening WHERE item_id = ? AND reviewer = 'SMA'", [ids[2]]), null, "judgement suggestion is never applied");

// decisions: code validation, order warning, unknown reviewer
assert.throws(() => W.decide(lib, { review: "SLR2-test", item_id: ids[0], reviewer: "SMA", decision: "exclude" }), /one primary code/);
assert.throws(() => W.decide(lib, { review: "SLR2-test", item_id: ids[0], reviewer: "SMA", decision: "exclude", code: "ZZ" }), /Unknown code/);
assert.throws(() => W.decide(lib, { review: "SLR2-test", item_id: ids[0], reviewer: "SMA", decision: "include", code: "P1" }), /only with exclude/);
assert.throws(() => W.decide(lib, { review: "SLR2-test", item_id: ids[0], reviewer: "nobody", decision: "include" }), /not registered/);
const warn = W.decide(lib, { review: "SLR2-test", item_id: ids[1], reviewer: "R2", decision: "exclude", code: "P1" });
assert.equal(warn.warnings.length, 1); assert.match(warn.warnings[0], /V3/);
W.decide(lib, { review: "SLR2-test", item_id: ids[0], reviewer: "SMA", decision: "include", note: "dental SMEs, leasing" });
W.decide(lib, { review: "SLR2-test", item_id: ids[0], reviewer: "R2", decision: "maybe" });
W.decide(lib, { review: "SLR2-test", item_id: ids[2], reviewer: "SMA", decision: "exclude", code: "P1" });
W.decide(lib, { review: "SLR2-test", item_id: ids[2], reviewer: "R2", decision: "exclude", code: "P1" });

// blind view: R2 sees no suggestion and no other decisions
const v2 = W.itemView(lib, "SLR2-test", ids[0], { reviewer: "R2", show_suggestions: false });
assert.equal(v2.suggestion, undefined); assert.equal(v2.others, undefined); assert.equal(v2.my_decision.decision, "maybe");
assert.ok(v2.highlights.title.some(h => h.kind === "include"));
const v1 = W.itemView(lib, "SLR2-test", ids[0], { reviewer: "SMA", show_suggestions: true });
assert.equal(v1.suggestion.suggestion, "include");

// conflicts and consensus
const c = W.conflicts(lib, "SLR2-test");
assert.deepEqual(c.items.map(x => x.item_id).sort(), [ids[0], ids[1]].sort());
assert.equal(c.items.find(x => x.item_id === ids[1]).type, "code");
assert.throws(() => W.resolve(lib, { review: "SLR2-test", item_id: ids[0], decision: "include" }), /resolved_by/);
W.resolve(lib, { review: "SLR2-test", item_id: ids[0], decision: "include", resolved_by: "SMA", note: "service SME, equipment leasing" });
assert.equal(W.conflicts(lib, "SLR2-test").conflicts, 1);

// samples are reproducible
const s1 = W.drawSample(lib, { review: "SLR2-test", name: "cal", n: 3, seed: 42 });
const s2 = W.drawSample(lib, { review: "SLR2-test", name: "cal", n: 3, seed: 42, overwrite: true });
assert.deepEqual(s1.items, s2.items);
assert.throws(() => W.drawSample(lib, { review: "SLR2-test", name: "x", n: 3 }), /seed/);
assert.equal(W.queue(lib, "SLR2-test", { reviewer: "R2", sample: "cal" }).total, 3);

// queue and full-text stage
const qt = W.queue(lib, "SLR2-test", { reviewer: "SMA", stage: "full_text" });
assert.deepEqual(qt.items, [ids[0]]);

// audit and export
const log = W.auditLog(lib, "SLR2-test");
assert.ok(log.some(a => a.action === "decision_recorded")); assert.ok(log.some(a => a.action === "suggestions_run")); assert.ok(log.some(a => a.action === "sample_drawn"));
const file = path.join(process.env.QUARTILE_HOME, "ws.xlsx");
const x = await W.exportXlsx(lib, "SLR2-test", file);
assert.ok(fs.existsSync(file)); assert.deepEqual(x.sheets, ["Title-abstract", "Full text", "Codes", "Audit log"]);

// web API with tokens
const express = (await import("express")).default;
const { mountScreening } = await import("../../mcp/screening_web.js");
const app = express(); mountScreening(app, express);
const srv = await new Promise(r => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
const base = `http://127.0.0.1:${srv.address().port}/screen`;
const call = (p, t, body) => fetch(base + "/api/" + p, { method: body ? "POST" : "GET", headers: { "x-screening-token": t || "", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
assert.equal((await call("me")).status, 401);
const me = await (await call("me", second.token)).json(); assert.equal(me.reviewer, "R2"); assert.equal(me.project.blind, true);
const it = await (await call("item/" + ids[0], second.token)).json(); assert.equal(it.suggestion, undefined); assert.equal(it.others, undefined);
const d = await (await call("decide", second.token, { item_id: ids[4], decision: "exclude", code: "F1", note: "no financing" })).json(); assert.equal(d.reviewer, "R2");
assert.equal((await call("conflicts", second.token)).status, 400, "a reviewer cannot see conflicts");
assert.equal((await call("conflicts", owner.token)).status, 200);
assert.equal((await fetch(base + "/")).status, 200);
srv.close();
console.log("phase14 screening workspace: ok");
