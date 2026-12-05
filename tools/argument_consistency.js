import { z } from "zod";
import { parseFile } from "../core/text/parse.js";
import A from "../core/author/auth.js";
import { err, RO, WR } from "./_author.js";
const textOf = async a => a.text ?? (a.path ? (await parseFile(A.allowedFile(a.path))).text : null);
import C from "../core/author/consistency.js";
export default {
  name: "argument_consistency",
  title: "Argument consistency",
  description: "Finds logical gaps and contradictions within paragraphs and across sections: expected outcomes presented as realised (for example a provider's statement that a lease could be executed by a date, later treated as meeting the deadline), approval confused with executable commitment, availability confused with usability, association confused with causation, conceptual demonstrations presented as empirical validation, definitions that change, the same quantity reported with different values, hypotheses contradicted by conclusions, inconsistent uncertainty, unsupported generalisations and assumptions presented as observations. Each finding says whether a deterministic rule found it or it needs human judgement, and carries a proposed minimal correction that is never applied automatically. Reviewer-supplied candidate findings are verified against the text.",
  inputSchema: { text: z.string().max(3000000).optional(), path: z.string().max(1000).optional(), paper_id: z.string().max(61).optional(), candidates: z.array(z.record(z.string(), z.any())).max(500).optional() },
  annotations: RO,
  async handler(a) { try { const text = await textOf(a); if (!text) return { error: "Give text or path.", code: "E_SCHEMA" }; return C.check(text, { candidates: a.candidates || [] }); } catch (e) { return err(e); } },
};
