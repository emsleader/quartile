import { z } from "zod";
import { parseFile } from "../core/text/parse.js";
import A from "../core/author/auth.js";
import { err, RO, WR } from "./_author.js";
const textOf = async a => a.text ?? (a.path ? (await parseFile(A.allowedFile(a.path))).text : null);
import SM from "../core/author/semantic.js";
export default {
  name: "semantic_equivalence_check",
  title: "Semantic equivalence of a revision",
  description: "Combines the deterministic integrity checks and claim-strength comparison with an optional semantic assessment (forward and backward entailment) supplied by an authorised reviewer process or local model. Decision: keep_original (a deterministic check failed, or the assessment disagrees), review_required (no assessment: deterministic checks never prove equivalence) or equivalent_by_both. Automated assessments are recorded as automated, never as independent human validation.",
  inputSchema: { original: z.string().max(200000), revised: z.string().max(200000), protected_terms: z.array(z.string()).max(200).optional(), coauthored: z.boolean().default(false), assessment: z.object({ forward_entails: z.boolean(), backward_entails: z.boolean(), assessor: z.string().optional(), method: z.string().optional(), independent_human: z.boolean().optional() }).optional() },
  annotations: RO,
  async handler(a) { try { return SM.semanticEquivalence(a); } catch (e) { return err(e); } },
};
