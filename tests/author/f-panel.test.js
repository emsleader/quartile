// D13: nine independent simulated roles, adjudication without voting, simulated vs human reviewers kept apart.
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
process.env.QUARTILE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "qa-panel-"));
const P = (await import("../../core/author/panel.js")).default;
const tool = (await import("../../tools/scientific_review_panel.js")).default;
const ms = `A synthetic study of cash buffers

Abstract

We study cash buffers in small firms.

1. Introduction

Size is associated with growth in the sample. Therefore size causes growth in all firms.

Collateral requirements discourage small firms from applying for bank loans across European markets today.

2. Discussion

Collateral requirements discourage small firms from applying for bank loans across European markets now.`;
const r = await tool.handler({ text: ms });
assert.equal(r.roles_run.length, 9);
assert.equal(new Set(r.initial_reviews.map(x => x.role)).size, 9);
assert.ok(r.initial_reviews.every(x => /simulated reviewer/.test(x.label) && /not an independent human/.test(x.label)));
assert.ok(r.initial_reviews.every(x => x.report.every(f => f.role === x.role)), "each role reports only its own findings");
assert.ok(r.initial_reviews.find(x => x.role === "argument").findings >= 1);
assert.ok(r.initial_reviews.find(x => x.role === "redundancy").findings >= 1);
assert.match(r.adjudication.rule, /no majority vote/);
// one blocker from one role decides, however many roles are silent
const one = P.adjudicate({ eic: [], methods: [], finance: [{ role: "finance", rule: "X", severity: "blocker", message: "m", span: { text: "a b c" } }] });
assert.equal(one.state, "not ready");
const ok = P.adjudicate({ eic: [{ role: "eic", rule: "Y", severity: "minor", message: "m", span: null }] }); assert.equal(ok.state, "ready to submit");
// corroboration and severity disagreements go to the owner
const two = P.adjudicate({ methods: [{ role: "methods", rule: "A", severity: "major", message: "m", span: { text: "Size causes growth in all firms" } }], argument: [{ role: "argument", rule: "B", severity: "minor", message: "m", span: { text: "Therefore size causes growth in all firms" } }] });
assert.equal(two.counts.corroborated, 1); assert.equal(two.owner_decisions.length, 1); assert.match(two.final_authority, /owner decides/);
// human reviews are kept apart
const h = P.adjudicate({}, [{ reviewer: "Prof. Real Person", findings: [{ note: "x" }] }]); assert.equal(h.human_reviews[0].kind, "human reviewer (as supplied by the owner)"); assert.equal(h.counts.issues, 0);
console.log("review panel: ok");
