import { z } from "zod";
import A from "../core/author/auth.js";
import T from "../core/author/tracked.js";
import LE from "../core/author/learn.js";
import { err, RO, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_style_validate",
  title: "Hold-out check of learned preferences",
  description: "Leave-one-document-out check: for each stored document, how many of its editorial patterns also appear in the other documents. Needs at least two independent documents (else insufficient_data). Descriptive, not a validated accuracy. " + AUTH_NOTE,
  inputSchema: { language: z.string().max(10).optional(), genre: z.enum(["academic", "business", "correspondence", "spoken"]).optional() },
  annotations: RO,
  async handler(a) { try { return LE.validate(a); } catch (e) { return err(e); } },
};
