// Runs the blind holdout set (written by a separate agent that had not seen the checks). Usage: node ... [--json]
import crypto from "node:crypto"; import fs from "node:fs";
const A = (await import("../../../core/adversarial/index.js")).default;
const { CASES } = await import("./blind2_cases.js");
const FAMILY = {
  novelty: ["R2.unsupported_novelty", "R2.possible_renaming"], generalisation: ["R3.generalisation"], independence: ["R3.hidden_independence"],
  probability: ["R3.probability_interpretation"], significance: ["R5.misreported_significance", "R5.recomputed_p"], null_as_evidence: ["R5.null_as_evidence"],
  example_as_evidence: ["R6.example_as_evidence"], causal: ["R4.causal_inference"], speed_without_costs: ["R4.speed_without_costs"],
  aggregate_as_validation: ["R6.aggregate_as_validation"], execution_claim: ["R7.false_execution_claim"], doi: ["R7.doi_malformed"], no_function: ["R8.no_function"],
};
const sha = crypto.createHash("sha256").update(fs.readFileSync(new URL("./blind2_cases.js", import.meta.url))).digest("hex");
const rows = [];
for (const c of CASES) {
  const text = /^\s*\S.*\n\n/.test(c.text) && /\b(Introduction|Abstract)\b/.test(c.text) ? c.text : `A Synthetic Excerpt\n\n1. Introduction\n\n${c.text}\n`;
  const r = await A.review({ text }), fired = [...new Set(r.issues.map(i => i.check))], hit = fired.filter(f => FAMILY[c.category].includes(f));
  rows.push({ id: c.id, category: c.category, group: c.group, outcome: c.group === "P" ? (hit.length ? "TP" : "FN") : (hit.length ? "FP" : "TN"), fired_in_family: hit, rationale: c.rationale });
}
const n = o => rows.filter(r => r.outcome === o).length, byCat = {};
for (const r of rows) { const b = byCat[r.category] ||= { TP: 0, FN: 0, TN: 0, FP: 0 }; b[r.outcome]++; }
const summary = { cases_sha256: sha, cases: rows.length, TP: n("TP"), FN: n("FN"), TN: n("TN"), FP: n("FP"), sensitivity: +(n("TP") / (n("TP") + n("FN"))).toFixed(3), specificity: +(n("TN") / (n("TN") + n("FP"))).toFixed(3) };
if (process.argv.includes("--json")) console.log(JSON.stringify({ summary, by_category: byCat, rows }, null, 1));
else { console.log(summary); console.table(byCat); }
