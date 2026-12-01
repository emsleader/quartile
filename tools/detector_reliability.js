import { z } from "zod";
import { err } from "./_author.js";
import D from "../core/author/detector.js";
const row = z.object({ item: z.string().max(200), provenance: z.enum(["pre_genai", "author_verified", "generated", "human_ai_edited"]).optional(), tool: z.string().max(80).optional(), run: z.union([z.string(), z.number()]).optional(), condition: z.string().max(80).optional(), label: z.string().max(40).optional(), score: z.number().optional(), threshold: z.number().optional(), group: z.string().max(80).optional() });
export default {
  name: "detector_reliability",
  title: "Detector reliability (QDRB)",
  description: "Measures how reliable AI-text detectors are on texts of known origin (Quartile Detector Reliability Benchmark). Give one row per detector result: item, provenance (pre_genai, author_verified, generated, human_ai_edited), tool, run, optional condition (for example pdf, docx) and label (ai, human, mixed; red/green also accepted) or score with threshold. action accuracy: sensitivity, specificity, false-positive and false-negative rates with 95% Wilson intervals, false-positive rate by group (for example non-native authors); stability: whether the same item gets the same label when checked again; agreement: Cohen's kappa between tools; false_positives: human items labelled AI, for a person to review. It measures detectors and does not explain them: no feature attributions and no text changes, so it cannot be used to tune text against a detector. Detector output is never proof of authorship.",
  inputSchema: { action: z.enum(["accuracy", "stability", "agreement", "false_positives", "all"]).default("all"), rows: z.array(row).min(1).max(100000), mixed_as: z.enum(["ai", "human"]).default("ai") },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async handler({ action = "all", rows, mixed_as = "ai" }) {
    try {
      const out = { kind: "detector_reliability" };
      if (action === "accuracy" || action === "all") out.accuracy = D.accuracy(rows, { mixed_as });
      if (action === "stability" || action === "all") out.stability = D.stability(rows);
      if (action === "agreement" || action === "all") out.agreement = D.agreement(rows);
      if (action === "false_positives" || action === "all") out.false_positives = D.falsePositives(rows);
      out.note = "Reliability of the detectors on these texts only. Report it with the sample sizes and intervals; do not use detector labels as evidence of who wrote a text or as a target for revision.";
      return out;
    } catch (e) { return err(e); }
  },
};
