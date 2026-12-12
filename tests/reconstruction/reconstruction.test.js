// RECON 1.0 tests on synthetic text only.
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
process.env.QUARTILE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "qa-recon-"));
const H = await import("../helpers/approve.js"); H.enrolAuthor("Synthetic Author");
const T = (await import("../../tools/manuscript_reconstruction.js")).default;
const call = a => T.handler(a);
let n = 0; const ok = (name, fn) => fn().then(() => { n++; }, e => { console.error("FAIL", name); throw e; });

const MS = `A Synthetic Paper

Abstract

We study how firms use credit lines. The sample covers 120 firms.

Keywords: credit lines, liquidity

1. Introduction

In this paper we delve into a crucial question. It is worth noting that credit lines matter. I develop a model of route choice under a deadline. I estimate the usable share with 120 firms from 2015 to 2020.

This is not a story about price but about timing. Is this the whole story? The results are significant for policy.

The firm said that "the crucial cost is waiting" in the interview. Thus, timing matters.

2. Results

The usable share was 0.42 (SE 0.05) in 2020 — lower than expected — and fell — again — in 2021.

| Variable | Value || Share | 0.42 |

Acknowledgements

We thank the editor for comments.

References

Smith, J. (2020). Credit lines and timing. Journal of Finance, 75(2), 1-20.

Appendix A

Proof of the result with several extra words here.`;

await ok("protocol", async () => {
  const p = await call({ action: "protocol", paper_code: "SYN" });
  assert.equal(p.steps.length, 7); assert.ok(p.deliverables[0].startsWith("SYN_Master_Manuscript"));
  assert.ok(p.boundaries.some(b => /never submit/i.test(b)));
  assert.match((await call({ action: "protocol", paper_code: "bad code!" })).code, /E_INPUT/);
});

await ok("registers are new empty files", async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "qa-recon-out-"));
  const r = await call({ action: "registers", paper_code: "SYN", out_dir: out });
  assert.equal(r.files.length, 10);
  const head = fs.readFileSync(r.files.find(f => f.endsWith("gate_report.csv")), "utf8").trim().split("\n");
  assert.equal(head.length, 1); assert.match(head[0], /PASS \/ FAIL \/ NOT RUN/);
});

await ok("voice scan finds stock words and phrases, keeps quotations apart, gives diagnostics only", async () => {
  const v = await call({ action: "voice_scan", text: MS });
  const words = v.banned.matches.map(m => m.match.toLowerCase());
  assert.ok(words.includes("delve") && words.includes("crucial"));
  assert.ok(v.banned.matches.some(m => m.match === "it is worth noting"));
  assert.ok(v.banned.in_quotations.some(m => /crucial/i.test(m.match)), "quoted 'crucial' is reported apart");
  assert.ok(!v.banned.matches.some(m => /waiting/.test(m.text) && /crucial/i.test(m.match)));
  const checks = new Set(v.review.items.map(i => i.check));
  for (const c of ["significant", "not_x_but_y", "rhetorical_question", "dash_chain", "summary_closer"]) assert.ok(checks.has(c), c);
  assert.equal(v.first_person_research_actions.count, 2);
  assert.ok(v.sentence_length.median > 0 && v.sentence_length.cv != null);
  assert.ok(!("score" in v)); assert.match(v.label, /Not targets/);
  assert.ok(!v.banned.matches.some(m => m.section === "references"));
});

await ok("word counts by part", async () => {
  const w = await call({ action: "word_count", text: MS });
  assert.ok(w.abstract >= 10 && w.abstract < 20, "abstract " + w.abstract);
  assert.ok(w.references > 0 && w.appendices > 0 && w.declarations > 0 && w.keywords_highlights > 0);
  assert.ok(w.main_text_prose > 50);
  assert.equal(w.total, w.abstract + w.main_text_prose + w.main_text_tables + w.headings + w.declarations + w.appendices + w.references + w.keywords_highlights);
});

await ok("gates: no definitions blocks; missing evidence is NOT RUN; unknown gates refused", async () => {
  assert.equal((await call({ action: "gate_report" })).status, "BLOCKED");
  const g = await call({ action: "gate_report", gates: [{ id: "G1", criterion: "c1" }, { id: "G2", criterion: "c2" }],
    results: [{ id: "G1", outcome: "PASS" }, { id: "G2", outcome: "PASS", evidence: "log line 4" }, { id: "G99", outcome: "PASS", evidence: "x" }] });
  assert.equal(g.gates[0].outcome, "NOT RUN"); assert.equal(g.gates[1].outcome, "PASS");
  assert.equal(g.status, "INCOMPLETE"); assert.deepEqual(g.refused_results.ids, ["G99"]); assert.equal(g.gates.length, 2);
});

await ok("profile must stay outside the repository", async () => {
  const inside = path.resolve("tests/reconstruction/_tmp_profile.json");
  fs.writeFileSync(inside, "{}");
  try {
    process.env.QUARTILE_IMPORT_DIRS = path.resolve(".") + path.delimiter + os.tmpdir();
    assert.equal((await call({ action: "profile_check", profile_path: inside })).code, "E_PRIVATE");
  } finally { fs.unlinkSync(inside); delete process.env.QUARTILE_IMPORT_DIRS; }
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "qa-recon-p-")), "p.json");
  fs.writeFileSync(out, JSON.stringify({ paper_code: "SYN", target_journal: "Synthetic Journal", word_range: [9000, 10000], sources: [{ id: "S1", name: "frozen original" }], gates: [{ id: "G1", criterion_status: "to_retrieve" }], formal_core: [], interpretation_ceiling: ["descriptive only"], fixed_corrections: [] }));
  const p = await call({ action: "profile_check", profile_path: out });
  assert.deepEqual(p.missing, []); assert.ok(p.warnings.some(w => /no locator/.test(w)) && p.warnings.some(w => /G1/.test(w)));
  const g = await call({ action: "gate_report", profile_path: out, results: [] });
  assert.equal(g.gates[0].outcome, "NOT RUN");
});

await ok("decisions are recorded only with the author's approval", async () => {
  const d = { decision_id: "D-01", question: "Widen the proposition?", current_position: "holds within a band", evidence: "Appendix proof", analysis: "widening changes the claim", options: ["Keep the band", "Widen"], recommendation: { option: "A", reason: "proof covers the band only" }, risk_if_adopted: "none", risk_if_rejected: "overclaim" };
  assert.equal((await call({ action: "decision_draft", paper_code: "SYN", decision: { ...d, options: ["only one"] } })).code, "E_INPUT");
  const dr = await call({ action: "decision_draft", paper_code: "SYN", decision: d });
  assert.equal(dr.status, "pending"); assert.match(dr.markdown, /DECISION REQUIRED/);
  const first = await call({ action: "decision_record", paper_code: "SYN", decision_id: "D-01", choice: "A" });
  assert.equal(first.needs_approval, true);
  assert.equal((await call({ action: "decision_list", paper_code: "SYN" })).pending[0], "D-01");
  const forged = await call({ action: "decision_record", paper_code: "SYN", decision_id: "D-01", choice: "A", approval_request_id: "not-a-request" });
  assert.ok(forged.error, "a made-up request id is refused");
  const id = H.authorApproves(first);
  const wrong = await call({ action: "decision_record", paper_code: "SYN", decision_id: "D-01", choice: "B", approval_request_id: id });
  assert.ok(wrong.error, "approval of A cannot record B");
  const id2 = H.authorApproves(await call({ action: "decision_record", paper_code: "SYN", decision_id: "D-01", choice: "A" }));
  const rec = await call({ action: "decision_record", paper_code: "SYN", decision_id: "D-01", choice: "A", approval_request_id: id2 });
  assert.equal(rec.status, "decided"); assert.match(rec.record, /^USER DECISION — \d{4}-\d{2}-\d{2}: option A/);
  assert.equal((await call({ action: "decision_draft", paper_code: "SYN", decision: d })).code, "E_EXISTS");
});

console.log(`reconstruction: ${n} tests passed`);
