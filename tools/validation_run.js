import { z } from "zod";
import V from "../core/validation/index.js";
import { allowedFile } from "../core/author/auth.js";
import { parseFile } from "../core/text/parse.js";
import { err } from "./_author.js";
export default {
  name: "validation_run",
  title: "Validate the integrity gate (D14)",
  description: `Measures how well the integrity gate separates meaning-changing edits from meaning-preserving ones, on passages you supply (they are not stored). Cases are built by documented operators with known labels (harmful: number changed, numbers swapped, negation removed, hedge removed, association made causal, citation removed, limitation removed, scope widened, year changed; benign: wordy phrase fixed, British spelling, stock connective removed, sentence split), up to ${V.TARGET_CASES} cases, sampled with a fixed seed. Conditions on the same cases: A no check, B verify_rewrite only, C the integrity gate, D the gate with the KnowledgeMap contract. Reports sensitivity, specificity and balanced accuracy overall and per operator, 95% intervals from a bootstrap that resamples whole passages or documents, and exact McNemar tests between conditions. Owner labels can replace operator labels for adjudicated cases. Fewer than ${V.MIN_PASSAGES} passages: insufficient_data and no score. The results describe these synthetic edits on these passages only.`,
  inputSchema: {
    action: z.enum(["design", "run"]).default("run"),
    passages: z.array(z.union([z.string().max(20000), z.object({ id: z.string().max(80), text: z.string().max(20000), document: z.string().max(200).optional() })])).max(20000).optional(),
    text: z.string().max(4000000).optional().describe("Or a text whose paragraphs (blank-line separated, 25+ words) are the passages"),
    path: z.string().optional().describe("Or a local .docx, .pdf or .txt file whose paragraphs are the passages"),
    seed: z.number().int().optional(), target: z.number().int().min(10).max(20000).optional(),
    conditions: z.array(z.enum(["A", "B", "C", "D"])).optional(), labels: z.record(z.enum(["harmful", "benign"])).optional().describe("Owner adjudication by case_id"),
    coauthored: z.boolean().optional(), bootstrap: z.number().int().min(100).max(10000).optional(),
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async handler(a) {
    try {
      if ((a.action || "run") === "design") return { conditions: V.CONDITIONS, operators: V.OPERATORS.map(o => ({ type: o.type, label: o.label, note: o.note })), target_cases: V.TARGET_CASES, minimum_passages: V.MIN_PASSAGES, metrics: ["sensitivity", "specificity", "balanced accuracy", "95% clustered bootstrap intervals", "exact McNemar between paired conditions"] };
      let passages = a.passages;
      if (!passages && (a.text || a.path)) {
        let paras; if (a.path) { allowedFile(a.path); paras = (await parseFile(a.path)).paragraphs.map(p => p.text); } else paras = a.text.split(/\n\s*\n/);
        passages = paras.map(t => t.trim()).filter(t => t.split(/\s+/).length >= 25).map((t, i) => ({ id: `P${String(i + 1).padStart(4, "0")}`, text: t, document: a.path || "text" }));
      }
      return V.run({ ...a, passages: passages || [] });
    } catch (e) { return err(e); }
  },
};
