import { z } from "zod";
import { parseFile } from "../core/text/parse.js";
import A from "../core/author/auth.js";
import { err, RO, WR } from "./_author.js";
const textOf = async a => a.text ?? (a.path ? (await parseFile(A.allowedFile(a.path))).text : null);
import SM from "../core/author/semantic.js";
export default {
  name: "claim_strength_check",
  title: "Claim strength",
  description: "Grades the strength of each claim (tentative, associative, reported, certain, causal; hedges lower the grade). With original and revised, reports whether the revision made any claim stronger or weaker; any change blocks automatic acceptance.",
  inputSchema: { text: z.string().max(200000).optional(), original: z.string().max(200000).optional(), revised: z.string().max(200000).optional() },
  annotations: RO,
  async handler(a) { try { return SM.claimStrength(a); } catch (e) { return err(e); } },
};
