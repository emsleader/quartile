import { z } from "zod";
import { parseFile } from "../core/text/parse.js";
import A from "../core/author/auth.js";
import { err, RO, WR } from "./_author.js";
const textOf = async a => a.text ?? (a.path ? (await parseFile(A.allowedFile(a.path))).text : null);
import SM from "../core/author/semantic.js";
export default {
  name: "evidence_entailment_check",
  title: "Does the evidence carry the claim?",
  description: "Checks a claim against the evidence passages given for it: term coverage, numbers in the claim that are missing from the evidence, and whether the claim is stronger than the evidence (causal or certain wording on associative or tentative evidence). An optional semantic assessment is recorded with its assessor. Returns supported, partly supported or not shown, and whether human judgement is needed.",
  inputSchema: { claim: z.string().max(20000), evidence: z.array(z.string().max(20000)).min(1).max(50), assessment: z.object({ entails: z.boolean(), assessor: z.string().optional() }).optional() },
  annotations: RO,
  async handler(a) { try { return SM.evidenceEntailment(a); } catch (e) { return err(e); } },
};
