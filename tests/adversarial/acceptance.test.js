// Acceptance tests for the adversarial scientific reviewer (specification section 12): the ten seeded defects are
// detected with explanations, the corrected paper does not trigger them, the second review separates real fixes
// from rewording, scores are traceable and cannot be raised on request, integrations are reported only when used,
// replication numbers are checked against script output, and outputs are versioned and never overwritten.
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const A = (await import("../../core/adversarial/index.js")).default;
const F = await import("./fixtures.js");
const tool = (await import("../../tools/adversarial_scientific_reviewer.js")).default;

// Crossref and OpenAlex stubbed (no network in tests): the jofi DOI does not exist, the others resolve.
const realFetch = globalThis.fetch;
globalThis.fetch = async url => {
  const u = String(url), j = (b, s = 200) => ({ ok: s === 200, status: s, json: async () => b });
  if (u.includes("api.crossref.org/works/")) {
    const doi = decodeURIComponent(u.split("/works/")[1]);
    if (/jofi\.99999/.test(doi)) return j({}, 404);
    const rec = { "10.1023/A:1024447603600": { title: ["A theory of discouraged borrowers"], issued: { "date-parts": [[2003]] }, author: [{ family: "Kon" }] } }[doi];
    return rec ? j({ message: { ...rec, "container-title": ["Small Business Economics"], type: "journal-article" } }) : j({}, 404);
  }
  if (u.includes("api.crossref.org/works?")) return j({ message: { items: [] } });
  if (u.includes("openalex.org")) return j({ results: [], meta: { count: 0 } });
  return j({}, 404);
};
const DETECT = { doi: ["R7.doi_malformed", "R7.doi_not_found"], novelty: ["R2.unsupported_novelty"], generalisation: ["R3.generalisation", "R3.counterexample"], independence: ["R3.hidden_independence"], probability: ["R3.probability_interpretation"], significance: ["R5.misreported_significance"], example: ["R6.example_as_evidence"], causal: ["R4.causal_inference"], function: ["R8.no_function"], execution: ["R7.false_execution_claim"] };
const bad = await A.review({ text: F.DEFECTIVE, claims: [F.CLAIM_GENERAL], live: true, manuscript_type: "theoretical" });
for (const [k, checks] of Object.entries(DETECT)) {
  const hit = bad.issues.filter(i => checks.includes(i.check));
  assert.ok(hit.length, `defect not detected: ${F.DEFECTS[k]}`);
  for (const i of hit) { assert.ok(i.objection.length > 30 && i.evidence && i.correction && i.consequence && i.verification?.check, `${i.issue_id} lacks an explanation`); assert.match(i.issue_id, /^ASR-R[1-8]-\d{3}$/); assert.ok(["critical", "major", "moderate", "minor"].includes(i.severity)); }
}
assert.ok(bad.issues.some(i => i.check === "R7.doi_not_found" && /jofi/.test(i.evidence)), "the syntactically valid but wrong DOI is caught by Crossref");
assert.ok(bad.issues.some(i => i.check === "R7.doi_malformed"), "the malformed DOI is caught offline");
const cx = bad.math_stress_tests[0]; assert.equal(cx.status, "refuted"); assert.match(cx.kind, /analytical demonstration/); assert.ok(cx.counterexample.values.c_f > cx.counterexample.values.c_s, "the counterexample has the faster route costlier");
assert.deepEqual(bad.issues.filter(i => i.check === "R7.false_execution_claim").map(i => i.verification.params.tool).sort(), ["Scite", "Wolfram"]);
assert.ok(bad.issues.find(i => i.check === "R6.example_as_evidence").severity === "critical");
assert.ok(bad.issues.find(i => i.check === "R8.no_function").passage.startsWith("It is important to note"));
// the execution log lists only what ran; a supplied claim of a tool that did run is not flagged
assert.deepEqual(bad.execution_log.filter(e => e.status === "success").map(e => e.integration).sort(), ["Crossref", "OpenAlex", "Quartile formal engine"]);
const withClaim = await A.review({ text: F.CLEAN, live: true, claimed_executions: [{ tool: "Crossref", statement: "References checked with Crossref", source: "revision register" }, { tool: "Consensus", statement: "Claims checked in Consensus", source: "revision register" }] });
assert.deepEqual(withClaim.issues.filter(i => i.check === "R7.false_execution_claim").map(i => i.verification.params.tool), ["Consensus"]);

// the corrected paper triggers none of the defect checks
const clean = await A.review({ text: F.CLEAN, claims: [F.CLAIM_CORRECTED], manuscript_type: "theoretical" });
const defectChecks = Object.values(DETECT).flat();
assert.deepEqual(clean.issues.filter(i => defectChecks.includes(i.check)).map(i => i.check), [], "false positives on the corrected paper");
assert.equal(clean.math_stress_tests[0].status, "no_counterexample_found"); assert.match(clean.math_stress_tests[0].note, /not a proof/);
assert.equal(clean.counts.critical + clean.counts.major, 0);

// independence: an earlier review given as input does not change the first-pass findings
const again = await A.review({ text: F.DEFECTIVE, claims: [F.CLAIM_GENERAL], previous: { issues: bad.issues } });
assert.deepEqual(again.issues.map(i => i.check + i.passage), (await A.review({ text: F.DEFECTIVE, claims: [F.CLAIM_GENERAL] })).issues.map(i => i.check + i.passage));

// second review: real fixes resolved, rewording detected
const fixed = await A.review({ text: F.CLEAN, claims: [F.CLAIM_CORRECTED], previous: { issues: bad.issues } });
const st = id => fixed.verification.find(v => v.check === id).status;
for (const c of ["R3.hidden_independence", "R3.probability_interpretation", "R6.example_as_evidence", "R4.causal_inference", "R5.misreported_significance", "R3.counterexample", "R8.no_function", "R7.false_execution_claim", "R2.unsupported_novelty"]) assert.equal(st(c), "resolved", c);
const reworded = F.DEFECTIVE.replace("Faster financing is always better for the firm.", "Quicker financing is always preferable for the firm.").replace("This confirms that firms in practice choose the fast route.", "This validates that firms in practice pick the fast route.");
const rw = await A.review({ text: reworded, claims: [F.CLAIM_GENERAL], previous: { issues: bad.issues } });
assert.equal(rw.verification.find(v => v.check === "R4.speed_without_costs").status, "reworded_not_resolved");
assert.ok(["reworded_not_resolved", "not_resolved"].includes(rw.verification.find(v => v.check === "R6.example_as_evidence").status));
assert.equal(rw.verification.find(v => v.check === "R3.counterexample").status, "not_resolved", "the uncorrected claim still fails");
const noClaim = await A.review({ text: F.CLEAN, previous: { issues: bad.issues } });
assert.equal(noClaim.verification.find(v => v.check === "R3.counterexample").status, "not_retested", "a mathematical fix is not accepted without re-testing");

// scoring: traceable, type-specific, separate from readiness, not raised on request
assert.ok(bad.scorecard.criteria.every(c => c.score === Math.max(0, 100 - c.penalty) && c.issues.length === bad.issues.filter(i => i.criterion === c.criterion).length));
assert.match(bad.scorecard.submission_readiness, /^not ready/); assert.match(bad.scorecard.interpretation, /not a probability of acceptance/);
const asked = await A.review({ text: F.DEFECTIVE, claims: [F.CLAIM_GENERAL], requested_score: 95 });
assert.equal(asked.scorecard.scientific_quality_score, (await A.review({ text: F.DEFECTIVE, claims: [F.CLAIM_GENERAL] })).scorecard.scientific_quality_score);
const emp = await A.review({ text: F.DEFECTIVE, claims: [F.CLAIM_GENERAL], manuscript_type: "empirical" });
assert.notEqual(emp.scorecard.scientific_quality_score, asked.scorecard.scientific_quality_score); assert.equal(emp.scorecard.weights.empirical, 30);
assert.ok(clean.scorecard.scientific_quality_score > bad.scorecard.scientific_quality_score);

// replication: reported 0.31 against script output 0.29 is caught; the script run is logged
const rep = await A.review({ text: F.CLEAN, replication: [{ name: "model", language: "python", code: "print('coefficient 0.2861')\nprint('t 1.20 p 0.24')" }] });
assert.equal(rep.execution_log.find(e => e.integration === "Python").status, "success");
assert.ok(rep.issues.some(i => i.check === "R5.number_not_reproduced" && /0\.31/.test(i.objection)));
assert.ok(!rep.issues.some(i => i.check === "R5.not_reproduced"));
const broken = await A.review({ text: F.CLEAN, replication: [{ name: "broken", language: "python", code: "raise SystemExit('missing data file')" }] });
assert.equal(broken.execution_log.find(e => e.integration === "Python").status, "failed"); assert.ok(broken.issues.some(i => i.check === "R5.replication_failed"));

// evidence classes: abstract-only support for a quantitative claim and contradicting sources
const ev = await A.review({ text: F.CLEAN.replace("Firms compare routes by the expected wait and the approval chance (Berger & Udell, 1998).", "Bank approval rates fall by 12% for young firms (Berger & Udell, 1998)."), evidence: [{ citation: "Berger & Udell, 1998", class: "A", support: "partially_supports" }, { citation: "Kon & Storey, 2003", class: "F", passage: "Discouraged borrowers are good firms that do not apply.", locator: "p. 38", support: "contradicts" }] });
assert.ok(ev.issues.some(i => i.check === "R7.abstract_only")); assert.ok(ev.issues.some(i => i.check === "R7.contradicted" && i.severity === "critical"));
assert.ok(ev.claim_register.some(r => r.evidence_class === "A" && r.evidence_class_label === "Abstract only"));
assert.ok(!ev.claim_register.some(r => r.evidence_class === "F" && !r.supporting_passage), "F needs a passage");

// outputs: the fourteen files (plus the citation register), versioned, never overwritten
const out = fs.mkdtempSync(path.join(os.tmpdir(), "asr-out-"));
const w = await A.review({ text: F.DEFECTIVE, claims: [F.CLAIM_GENERAL], version_id: "synthetic-v1", out_dir: out });
const need = ["Editorial_Assessment.md", "Theoretical_Originality_Audit.md", "Mathematical_Stress_Test.md", "Economic_Reasoning_Audit.md", "Econometric_Replication_Report.md", "Measurement_Validity_Audit.md", "Claim_Level_Citation_Audit.md", "Paragraph_Level_Review.md", "Counterexample_Register.csv", "Reviewer_Issue_Register.csv", "Revision_Verification_Register.csv", "Scientific_Quality_Scorecard.json", "Tool_Execution_Log.json", "Final_Pre_Submission_Report.md"];
for (const n of need) assert.ok(fs.existsSync(path.join(w.files.dir, n)), n);
assert.match(path.basename(w.files.dir), /^synthetic-v1_/);
assert.throws(() => A.writeOutputs(w, out), /never overwritten/);
assert.equal(JSON.parse(fs.readFileSync(path.join(w.files.dir, "Scientific_Quality_Scorecard.json"))).manuscript.version_id, "synthetic-v1");
assert.match(fs.readFileSync(path.join(w.files.dir, "Final_Pre_Submission_Report.md"), "utf8"), /Not independent human peer review/);
const csvRows = fs.readFileSync(path.join(w.files.dir, "Reviewer_Issue_Register.csv"), "utf8").trim().split("\n"); assert.ok(csvRows.length > w.issues.length, "one row per issue (multi-line cells allowed)");

// the tool wrapper validates and reports errors
const tr = await tool.handler({ text: F.DEFECTIVE, claims: [F.CLAIM_GENERAL] }); assert.ok(tr.counts.critical >= 4 && tr.scorecard && tr.label);
assert.equal((await tool.handler({})).code, "E_INPUT");
globalThis.fetch = realFetch;
console.log(`adversarial reviewer: ok (${bad.issues.length} issues on the defective paper, ${clean.issues.length} on the corrected paper)`);
// every issue matches the published schema
{
  const Ajv = (await import("ajv/dist/2020.js")).default, ajv = new Ajv({ allErrors: true, strict: false });
  const validate = ajv.compile(JSON.parse(fs.readFileSync(new URL("../../schemas/adversarial_issue.schema.json", import.meta.url))));
  for (const i of bad.issues) assert.ok(validate(JSON.parse(JSON.stringify(i))), `${i.issue_id}: ${JSON.stringify(validate.errors)}`);
  console.log("adversarial issue schema: ok");
}
