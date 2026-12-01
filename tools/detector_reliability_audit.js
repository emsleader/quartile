import { z } from "zod";
import { err } from "./_author.js";
import { allowedFile } from "../core/author/auth.js";
import D from "../core/detector/reliability.js";
import RP from "../core/detector/reports.js";

const row = z.object({ item: z.string().max(200), provenance: z.enum(["pre_genai", "author_verified", "generated", "human_ai_edited"]).optional(), tool: z.string().max(80).optional(), run: z.union([z.string(), z.number()]).optional(), condition: z.string().max(80).optional(), label: z.string().max(40).optional(), score: z.number().optional(), threshold: z.number().optional(), group: z.string().max(80).optional() });
const report = z.object({ path: z.string().optional(), segments: z.array(z.object({ text: z.string().max(200000), label: z.string().max(40).nullable().optional() })).max(20000).optional(), colour_map: z.record(z.string().max(40)).optional(), tool: z.string().max(80).optional() });
const NOTE = "Measures detectors on texts of known origin; it does not explain them (no feature attributions) and changes no text. Detector output is never proof of authorship and is never used by Quartile to generate, select, accept, reject or stop a revision (DET-00).";

function markdown(out) {
  const L = ["# Detector reliability audit", "", `_${NOTE}_`, ""];
  if (out.accuracy) L.push("## Accuracy", "", "```json", JSON.stringify(out.accuracy, null, 1).slice(0, 6000), "```", "");
  if (out.stability) L.push("## Stability on re-checks", "", "```json", JSON.stringify(out.stability, null, 1).slice(0, 4000), "```", "");
  if (out.agreement) L.push("## Agreement between tools", "", "```json", JSON.stringify(out.agreement, null, 1).slice(0, 4000), "```", "");
  if (out.comparison) { const c = out.comparison; L.push("## Original and revised versions", "", `Matched sentences: ${c.matched}; kept: ${c.kept}; changed: ${c.changed} (${c.changed_share}%). Unmatched: ${c.unmatched_original} original, ${c.unmatched_revised} revised. Repeated sentences are counted once (${c.duplicates.exact_in_original.length} in the original, ${c.duplicates.exact_in_revised.length} in the revision).`, ""); if (c.instability_on_unchanged_text) L.push(`Unchanged sentences with a different label: ${c.instability_on_unchanged_text.flipped} of ${c.instability_on_unchanged_text.n}.`, ""); }
  if (out.alignment) L.push("## Report alignment", "", ...Object.values(out.alignment).filter(a => a.window).map(a => `- ${a.window}-word windows: ${a.matched_words} of ${a.report_words} report words aligned (${(100 * a.share).toFixed(1)}%)`), "");
  return L.join("\n");
}

export async function audit(a) {
  const action = a.action || "all", out = { kind: "detector_reliability_audit" };
  const rows = a.rows || [];
  if (["accuracy", "all"].includes(action) && rows.length) out.accuracy = D.accuracy(rows, { mixed_as: a.mixed_as || "ai" });
  if (["stability", "all"].includes(action) && rows.length) out.stability = D.stability(rows);
  if (["agreement", "all"].includes(action) && rows.length) out.agreement = D.agreement(rows);
  if (["false_positives", "all"].includes(action) && rows.length) out.false_positives = D.falsePositives(rows);
  const ing = async r => { if (r.path) allowedFile(r.path); return RP.ingest(r); };
  if (action === "ingest_report") { const r = await ing(a.report || {}); out.report = { ...r, words: r.words.slice(0, 2000), words_truncated: r.words.length > 2000 }; }
  if (action === "align") { const r = await ing(a.report || {}); out.alignment = RP.align(r.words, a.manuscript || "", a.windows || [10, 25, 40]); delete out.alignment.positions; out.unmapped_colours = r.unmapped_colours; }
  if (action === "compare_versions") {
    if (!a.original || !a.revised) throw new Error("compare_versions needs original and revised text.");
    const ro = a.report_original ? (await ing(a.report_original)).words : undefined, rr = a.report_revised ? (await ing(a.report_revised)).words : undefined;
    out.comparison = RP.compare(a.original, a.revised, { min_similarity: a.min_similarity ?? 0.5, report_original: ro, report_revised: rr });
    if (!ro || !rr) out.limitation = "Without the detector reports for both versions, only the sentence matching is computed; label changes cannot be measured.";
  }
  if (action === "all" && !rows.length) out.note_rows = "No result rows given: accuracy, stability and agreement need rows.";
  out.note = NOTE;
  if (a.markdown) out.markdown = markdown(out);
  return out;
}

export const schema = {
  action: z.enum(["accuracy", "stability", "agreement", "false_positives", "all", "ingest_report", "align", "compare_versions"]).default("all"),
  rows: z.array(row).max(100000).optional().describe("One row per detector result on a text of known origin"),
  mixed_as: z.enum(["ai", "human"]).default("ai"),
  report: report.optional().describe("A detector report: a PDF path (words marked by text colour) or labelled segments"),
  manuscript: z.string().max(2000000).optional().describe("Manuscript text the report is aligned with"),
  windows: z.array(z.number().int().min(3).max(100)).max(5).optional().describe("Alignment windows in words (default 10, 25, 40)"),
  original: z.string().max(2000000).optional(), revised: z.string().max(2000000).optional(),
  report_original: report.optional(), report_revised: report.optional(),
  min_similarity: z.number().min(0.1).max(1).optional(),
  markdown: z.boolean().optional().describe("Also return a Markdown report"),
};

export default {
  name: "detector_reliability_audit",
  title: "Detector reliability audit (QDRB)",
  description: "Quartile Detector Reliability Benchmark. From detector results on texts of known origin: accuracy (sensitivity, specificity, false-positive and false-negative rates with 95% Wilson intervals, false-positive rate by group), stability on re-checks, agreement between tools (Cohen's kappa) and the human texts labelled AI. From detector reports: ingest_report reads a PDF report's words with their text colour (colours are mapped to labels only by you; unknown colours are listed, never guessed) or labelled segments; align aligns the report with the manuscript at 10-, 25- and 40-word windows; compare_versions matches the sentences of an original and a revised version (matched, kept, changed, with repeated sentences counted once) and, with both reports, the label of each matched sentence and how often unchanged sentences changed label. It measures detectors and does not explain them, and changes no text. Detector output is never proof of authorship and never drives a revision.",
  inputSchema: schema,
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async handler(a) { try { return await audit(a); } catch (e) { return err(e); } },
};
