import { z } from "zod";
import { parseFile } from "../core/text/parse.js";
import A from "../core/author/auth.js";
import { err, RO, WR } from "./_author.js";
const textOf = async a => a.text ?? (a.path ? (await parseFile(A.allowedFile(a.path))).text : null);
import SM from "../core/author/semantic.js";
export default {
  name: "assumption_consistency_check",
  title: "Assumption consistency",
  description: "Lists the assumptions stated in a text and flags later passages that treat an assumed or expected state as observed or realised (including approval treated as execution and availability treated as usability). Findings are proposals for the author.",
  inputSchema: { text: z.string().max(3000000).optional(), path: z.string().max(1000).optional() },
  annotations: RO,
  async handler(a) { try { const text = await textOf(a); if (!text) return { error: "Give text or path.", code: "E_SCHEMA" }; return SM.assumptionConsistency(text); } catch (e) { return err(e); } },
};
