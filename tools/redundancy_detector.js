import { z } from "zod";
import { parseFile } from "../core/text/parse.js";
import A from "../core/author/auth.js";
import { err, RO, WR } from "./_author.js";
const textOf = async a => a.text ?? (a.path ? (await parseFile(A.allowedFile(a.path))).text : null);
import RD from "../core/author/redundancy.js";
export default {
  name: "redundancy_detector",
  title: "Conceptual redundancy",
  description: "Finds paragraphs that repeat the same scientific content (contribution statements, definitions, method explanations, limitations, summaries, overlap between introduction, discussion and conclusion) by exact 8-word sequences and content-word similarity; an authorised semantic assessment can be supplied per pair. Each finding gives the shared content, differences in evidence or scope, the recommended primary location, the suggested action and the information-loss risk. Necessary repetition (stand-alone abstract, method definitions, results discussed, disclosures, quotations, propositions restated by convention) is marked protected. Never deletes anything.",
  inputSchema: { text: z.string().max(3000000).optional(), path: z.string().max(1000).optional(), scope: z.string().max(40).default("manuscript"), threshold: z.number().min(0.3).max(0.95).default(0.55), semantic_assessments: z.array(z.object({ a: z.string(), b: z.string(), same_meaning: z.boolean(), note: z.string().optional(), assessor: z.string().optional() })).max(500).optional() },
  annotations: RO,
  async handler(a) { try { const text = await textOf(a); if (!text) return { error: "Give text or path.", code: "E_SCHEMA" }; return RD.detect(text, a); } catch (e) { return err(e); } },
};
