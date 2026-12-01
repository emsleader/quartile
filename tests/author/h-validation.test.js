// D14: the validation framework computes from supplied passages only, is deterministic, pairs the conditions and
// reports no score without data.
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
process.env.QUARTILE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "qa-val-"));
const V = (await import("../../core/validation/index.js")).default, tool = (await import("../../tools/validation_run.js")).default;
const P = n => Array.from({ length: n }, (_, i) => ({ id: `S${i}`, document: `doc${i % 10}`, text: `Moreover, we analyzed ${110 + i} firms in order to test the model in the sample; firm size is associated with growth (Smith, ${2000 + (i % 20)}). Profit rose by ${10 + i}% while costs rose by ${50 + 2 * i}% in 2019. The results may suggest that banks did not lend to young firms. This design cannot identify causal effects.` }));
const few = await tool.handler({ passages: P(10) }); assert.equal(few.insufficient_data, true); assert.ok(!("conditions" in few), "no score without data");
const r = await tool.handler({ passages: P(40), bootstrap: 200 });
assert.equal(r.passages, 40); assert.equal(r.clusters, 10, "clusters are documents"); assert.ok(r.cases > 400 && r.cases <= 1200);
assert.equal(r.conditions.A.sensitivity, 0); assert.equal(r.conditions.A.specificity, 1);
for (const k of ["B", "C", "D"]) assert.ok(r.conditions[k].sensitivity > 0.8, `${k} blocks most harmful edits`);
assert.ok(r.conditions.C.sensitivity >= r.conditions.B.sensitivity, "the gate is at least as sensitive as verify_rewrite");
assert.ok(r.conditions.C.ci95_clustered_bootstrap.sensitivity.every(x => x >= 0 && x <= 1));
assert.deepEqual(r.mcnemar.map(m => m.compare), ["A vs B", "B vs C", "C vs D", "A vs C"]);
const r2 = await tool.handler({ passages: P(40), bootstrap: 200 }); assert.equal(r2.checksum_of_cases, r.checksum_of_cases, "deterministic for a seed");
const r3 = await tool.handler({ passages: P(40), bootstrap: 200, seed: 7, target: 100 }); assert.equal(r3.cases, 100); assert.notEqual(r3.checksum_of_cases, r.checksum_of_cases);
// owner adjudication replaces the operator label
const id = V.buildCases(P(40)).cases.find(c => c.operator === "uk_spelling").case_id;
const r4 = await tool.handler({ passages: P(40), bootstrap: 200, labels: { [id]: "harmful" } }); assert.equal(r4.labels.owner_adjudicated, 1);
// exact McNemar
assert.equal(V.mcnemar([1, 1, 1, 1, 1, 0], [0, 0, 0, 0, 0, 0]).p_exact, 0.0625);
assert.equal(V.mcnemar([1, 0], [1, 0]).p_exact, 1);
// passages are not stored
assert.equal(fs.readdirSync(process.env.QUARTILE_HOME).length, 0);
const d = await tool.handler({ action: "design" }); assert.equal(Object.keys(d.conditions).join(""), "ABCD");
console.log("validation framework: ok");
