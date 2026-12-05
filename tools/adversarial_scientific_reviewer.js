import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import A from "../core/adversarial/index.js";
import OM from "../core/docx/omml.js";
import { allowedFile } from "../core/author/auth.js";

const claim = z.object({ id: z.string().max(120), lhs: z.string().max(2000), relation: z.enum([">", ">=", "<", "<=", "=", "!="]), rhs: z.string().max(2000), domain: z.record(z.union([z.tuple([z.number(), z.number()]), z.object({ lo: z.number(), hi: z.number(), integer: z.boolean().optional() })])), assumptions: z.array(z.string().max(500)).max(30).optional(), central: z.boolean().optional(), location: z.string().max(200).optional(), source_eq: z.string().max(40).optional().describe("EQ id from extract_equations"), verified: z.boolean().optional().describe("true once a person has checked the transcription") });
const evidence = z.object({ citation: z.string().max(300).optional(), doi: z.string().max(200).optional(), class: z.enum(["F", "AM", "WP", "A", "T", "S", "N", "C"]), passage: z.string().max(5000).optional(), locator: z.string().max(200).optional(), support: z.enum(["supports", "partially_supports", "contradicts", "does_not_address"]).optional(), accessibility: z.string().max(200).optional() });
const script = z.object({ name: z.string().max(120), language: z.enum(["R", "r", "python", "Python"]), code: z.string().max(500000), data: z.array(z.object({ name: z.string().max(200), content: z.string().max(20000000) })).max(20).optional(), timeout_s: z.number().int().min(5).max(900).optional(), check_all_numbers: z.boolean().optional() });

export default {
  name: "adversarial_scientific_reviewer",
  title: "Adversarial Scientific Reviewer (1.0.0)",
  description: "A hostile but fair review committee of eight independent automated passes (handling editor, theoretical originality, mathematical and formal theory, economics and financial theory, econometrics and reproducibility, methodology and measurement, citation and scientific integrity, academic writing) that looks for every defensible reason to reject or substantially revise a theoretical, mathematical, empirical, methodological or systematic-review manuscript. Each pass sees only the manuscript and its own inputs; findings are aggregated afterwards. It searches numerically for counterexamples to formal claims (claims input; a found counterexample is labelled an analytical demonstration, and no counterexample is never called a proof), checks hidden independence, probability interpretation, generalisation beyond stated conditions, units, costs and outside options, causal language, recomputed statistics, constructed examples reported as evidence, falsifiability, simpler benchmarks, DOIs and retractions (live: Crossref), claim-level citation evidence classes (F, AM, WP, A, T, S, N, C; abstract or metadata is never full-text verification), paragraph functions, and statements that a tool was run when the execution log has no successful run. Replication scripts (R or Python) are executed and reported numbers checked against their output. Every issue has an id, reviewer, severity (critical, major, moderate, minor), location, passage, objection, evidence, correction, consequence, verification procedure and status. With previous issues it runs the second review, rerunning each issue's check to separate real fixes from rewording. The score is type-specific, traceable to issue ids, separate from readiness, not a probability of acceptance and never raised on request. out_dir writes the fourteen report files into a new versioned folder. Simulated automated review, not independent human peer review.",
  inputSchema: {
    action: z.enum(["review", "extract_equations"]).default("review").describe("extract_equations: list the Office Math equations of a .docx (path) for manual checking"),
    text: z.string().min(1).max(4000000).optional(), path: z.string().optional().describe("Local .docx, .pdf, .txt or .md (read only)"),
    manuscript_type: z.enum(["theoretical", "methodological", "empirical", "systematic_review"]).default("theoretical"),
    version_id: z.string().max(120).optional(), claims: z.array(claim).max(200).optional(), evidence: z.array(evidence).max(5000).optional(),
    replication: z.array(script).max(20).optional(), claimed_executions: z.array(z.object({ tool: z.string().max(80), statement: z.string().max(2000).optional(), source: z.string().max(200).optional() })).max(200).optional(),
    prior_log: z.array(z.object({ integration: z.string(), status: z.string() }).passthrough()).max(2000).optional(),
    profile: z.object({ name: z.string().max(200).optional(), competing_concepts: z.array(z.object({ name: z.string(), terms: z.array(z.string()), refs: z.array(z.string()) })).max(100).optional(), key_references: z.array(z.string().max(100)).max(100).optional(), stress_questions: z.array(z.object({ id: z.string(), question: z.string().max(2000), look_for: z.string().max(500).optional() })).max(100).optional() }).optional(),
    profile_path: z.string().optional().describe("Local JSON profile (kept outside the repository for unpublished work)"),
    live: z.boolean().default(false), requested_integrations: z.array(z.string()).max(30).optional(),
    previous: z.object({ issues: z.array(z.any()).max(5000) }).optional(), previous_path: z.string().optional().describe("Reviewer_Issue_Register from an earlier run, as the JSON returned by this tool"),
    out_dir: z.string().optional().describe("Folder for the report files; a new versioned subfolder is created"),
    requested_score: z.number().optional().describe("Ignored: the score follows the issues"),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  async handler(a) {
    try {
      if (a.action === "extract_equations") { if (!a.path) return { error: "extract_equations needs a .docx path.", code: "E_INPUT" }; allowedFile(a.path); return await OM.extractEquations(a.path); }
      if (!a.text && !a.path) return { error: "Give text or path.", code: "E_INPUT" };
      if (a.path) allowedFile(a.path);
      const opts = { ...a };
      if (a.profile_path) { allowedFile(a.profile_path); opts.profile = JSON.parse(fs.readFileSync(a.profile_path, "utf8")); }
      if (a.previous_path) { allowedFile(a.previous_path); const j = JSON.parse(fs.readFileSync(a.previous_path, "utf8")); opts.previous = { issues: j.issues || j }; }
      if (a.out_dir) fs.mkdirSync(path.resolve(a.out_dir), { recursive: true });
      return await A.review(opts);
    } catch (e) { return { error: String(e.message || e), code: e.code || "E_REVIEW" }; }
  },
};
