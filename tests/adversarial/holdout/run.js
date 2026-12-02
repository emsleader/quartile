// Runs the holdout set and prints detection results. Usage: node tests/adversarial/holdout/run.js [--json]
import crypto from "node:crypto"; import fs from "node:fs";
const A = (await import("../../../core/adversarial/index.js")).default, M = (await import("../../../core/adversarial/math.js")).default;
const { CASES, FORMAL } = await import("./cases.js");
const sha = crypto.createHash("sha256").update(fs.readFileSync(new URL("./cases.js", import.meta.url))).digest("hex");
const rows = [];
for (const c of CASES) {
  const r = await A.review({ text: c.text, evidence: c.evidence, prior_log: c.prior_log });
  const fired = [...new Set(r.issues.map(i => i.check))], hit = c.checks ? fired.filter(f => c.checks.includes(f)) : [];
  const outcome = c.group === "P" ? (hit.length ? "TP" : "FN") : c.group === "T" ? (hit.length ? "FP" : "TN") : "recorded";
  rows.push({ id: c.id, group: c.group, outcome, target: c.checks || null, fired, note: c.note || null });
}
for (const f of FORMAL) { const r = M.stressClaim(f.claim); const refuted = r.status === "refuted"; rows.push({ id: f.id, group: "M", outcome: f.truth ? (refuted ? "FP" : "TN") : (refuted ? "TP" : "FN"), status: r.status, counterexample: r.counterexample?.values || null }); }
const n = o => rows.filter(r => r.outcome === o).length, scored = rows.filter(r => r.group !== "A");
const summary = { cases_sha256: sha, scored: scored.length, TP: n("TP"), FN: n("FN"), TN: n("TN"), FP: n("FP"),
  sensitivity: +(n("TP") / (n("TP") + n("FN"))).toFixed(3), specificity: +(n("TN") / (n("TN") + n("FP"))).toFixed(3), ambiguous_recorded: rows.filter(r => r.group === "A").length };
const out = { summary, rows };
if (process.argv.includes("--json")) console.log(JSON.stringify(out, null, 1)); else { console.log(summary); for (const r of rows) if (!["TP", "TN"].includes(r.outcome)) console.log(r.id, r.outcome, r.target || r.status || "", "| fired:", (r.fired || []).join(", ")); }
export default out;
