// Phase E: detector isolation (DET-00, D4, D5; T22, T36), report ingestion, alignment and version comparison.
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "qa-det-")); process.env.QUARTILE_HOME = work; process.env.QUARTILE_IMPORT_DIRS = work;
const audit = (await import("../../tools/detector_reliability_audit.js")).default, alias = (await import("../../tools/detector_reliability.js")).default;

// a synthetic two-colour PDF report (red = marked, black = not marked)
function pdf(runs) {
  const content = "BT /F1 11 Tf 40 760 Td " + runs.map(([rgb, t]) => `${rgb} rg (${t.replace(/[()\\]/g, "\\$&")} ) Tj`).join(" ") + " ET";
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>", `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let s = "%PDF-1.4\n", offs = []; objs.forEach((o, i) => { offs.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = s.length; s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(s, "latin1");
}
const original = "Small firms keep cash buffers to absorb shocks. Banks ask for collateral before they lend. The survey covers firms in three regions of the country. Banks ask for collateral before they lend.";
const revised = "Small firms keep cash buffers to absorb shocks. Banks ask for collateral before they lend to small firms. The survey covers firms in three regions of the country.";
const p = path.join(work, "report.pdf");
fs.writeFileSync(p, pdf([["0 0 0", "Small firms keep cash buffers to absorb shocks."], ["1 0 0", "Banks ask for collateral before they lend."], ["0 0 0", "The survey covers firms in three regions of the country."]]));
let r = await audit.handler({ action: "ingest_report", report: { path: p } });
assert.ok(r.report.word_count >= 20, "words read from the PDF"); assert.deepEqual(Object.keys(r.report.colours).sort(), ["#000000", "#ff0000"]);
assert.equal(r.report.unmapped_colours.length, 2, "colours are not guessed"); assert.equal(r.report.labelled, 0);
r = await audit.handler({ action: "ingest_report", report: { path: p, colour_map: { "#FF0000": "ai", "#000000": "human" } } });
assert.equal(r.report.unmapped_colours.length, 0); assert.equal(r.report.words.filter(w => w.label === "ai").map(w => w.word).join(" "), "banks ask for collateral before they lend");
// alignment at 10/25/40 words
const al = await audit.handler({ action: "align", report: { path: p, colour_map: { "#ff0000": "ai", "#000000": "human" } }, manuscript: original });
assert.equal(al.alignment[10].share, 1); assert.equal(al.alignment[40].note, "text shorter than the window");
// version comparison with duplicate classes; D7-style counts and label transitions (instability on unchanged text)
const segs = (t, marked) => t.split(/(?<=\.)\s+/).map(s => ({ text: s, label: marked.some(m => s.startsWith(m)) ? "ai" : "human" }));
const cv = await audit.handler({ action: "compare_versions", original, revised, report_original: { segments: segs(original, ["Banks"]) }, report_revised: { segments: segs(revised, ["Small"]) }, markdown: true });
const c = cv.comparison; assert.equal(c.matched, 3); assert.equal(c.kept, 2); assert.equal(c.changed, 1); assert.equal(c.changed_share, 33.33);
assert.equal(c.duplicates.exact_in_original.length, 1, "a repeated sentence is counted once");
assert.equal(c.instability_on_unchanged_text.n, 2); assert.equal(c.instability_on_unchanged_text.flipped, 1);
assert.equal(c.label_transitions["changed: ai → human"], 1); assert.match(cv.markdown, /Matched sentences: 3; kept: 2; changed: 1 \(33.33%\)/);
const nolab = await audit.handler({ action: "compare_versions", original, revised }); assert.match(nolab.limitation, /cannot be measured/);
// D5 alias
const old = await alias.handler({ action: "accuracy", rows: [{ item: "a", provenance: "pre_genai", tool: "X", label: "ai" }, { item: "b", provenance: "generated", tool: "X", label: "ai" }] });
assert.ok(old.accuracy && /detector_reliability_audit/.test(old.deprecated));
assert.ok(!JSON.stringify(cv).match(/feature_attribution|importance|shap/i), "no explanation of the detector");

// T36 (static): detector code lives in core/detector; nothing that decides about text imports it or the AI-style score
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.js$/.test(e.name) ? [path.join(d, e.name)] : []);
const files = ["core", "tools", "mcp", "scripts"].flatMap(d => walk(path.join(root, d))).map(f => [path.relative(root, f), fs.readFileSync(f, "utf8")]);
const importers = files.filter(([, s]) => /from\s+["'][^"']*core\/detector\/|import\(["'][^"']*detector\//.test(s) || /from\s+["']\.\/(reports|reliability|aisignal)\.js["']/.test(s)).map(([f]) => f).sort();
assert.deepEqual(importers.filter(f => !f.startsWith("core/detector/")), ["mcp/server.js", "scripts/aisignal-features.js", "tools/detector_reliability.js", "tools/detector_reliability_audit.js"].filter(f => importers.includes(f)), "only the audit tool, the diagnostic and its fit script use core/detector");
for (const f of importers) assert.ok(!/^core\/(author|proofread|factory)\/|^tools\/(academic_revision|revision_|proofread|factory)/.test(f), `${f} must not import detector code`);
for (const [f, s] of files.filter(([f]) => /^core\/author\/|^tools\/(academic_revision|revision_|author_)/.test(f))) assert.ok(!/aistyle|aisignal|ai_style|scoreAfterFixes|core\/detector/.test(s), `${f} uses a detector or AI-style score`);
// proofread may list the style features of a paragraph (stock words, dashes) but never reads the score or band
for (const [f, s] of files.filter(([f]) => /^core\/proofread\//.test(f))) assert.ok(!/\bai\.(score|band)\b|scoreAfterFixes|aisignal|core\/detector/.test(s), `${f} uses an AI-style score`);
// D4: scoreAfterFixes is produced for compatibility and consumed by nothing
assert.deepEqual(files.filter(([f, s]) => f !== "core/aistyle.js" && /scoreAfterFixes/.test(s)).map(([f]) => f), []);
// T22 (runtime): the AI-style score changes neither readiness nor any factory stage or gate
const RD = (await import("../../core/readiness.js")).default ?? (await import("../../core/readiness.js"));
const readiness = RD.readiness || RD;
const base = "Title of a study\n\nAbstract\n\nThis paper examines cash buffers in small firms. We use survey data.\n\n1. Introduction\n\nSmall firms keep cash buffers to absorb shocks (Smith, 2020).";
const tells = base + "\n\nMoreover, this study delves into the multifaceted landscape — a crucial realm. It is not merely a study, but a testament. Furthermore, we leverage robust data, rich models, and deep insights. Additionally, our findings shed light on this vital interplay.";
const r1 = readiness(base), r2 = readiness(tells);
assert.ok(!r2.penalties.some(x => /AI-style/.test(x.area)), "no AI-style penalty"); assert.equal(r2.aiStyle.diagnostic_only, true); assert.ok(r2.aiStyle.score > r1.aiStyle.score);
const F = (await import("../../core/factory/index.js")).default;
assert.ok(!("pattern_band" in F.TARGETS));
const fsrc = fs.readFileSync(path.join(root, "core/factory/index.js"), "utf8");
assert.ok(!/pass:\s*ai\.band|ai\.band\s*!==|fails\.push\([^)]*ai\./.test(fsrc), "factory stages and gates do not depend on the AI-style band");
console.log("detector isolation and audit: ok");
