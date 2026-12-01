import { z } from "zod";
import A from "../core/author/auth.js";
import T from "../core/author/tracked.js";
import LE from "../core/author/learn.js";
import { err, RO, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_style_classify_edits",
  title: "Classify editorial edits",
  description: "Classifies before/after pairs as formatting, reference, grammatical, lexical, conceptual_clarification, structural or substantive, with tags (agency_active_voice, serial_comma, spelling, concision, punctuation, move). Substantive means numbers, negation or more than 25 added words changed: it needs the author's judgement.",
  inputSchema: { pairs: z.array(z.object({ original: z.string().max(20000), revised: z.string().max(20000), removed: z.string().max(20000).optional(), added: z.string().max(20000).optional(), reference: z.boolean().optional(), moved: z.boolean().optional() })).min(1).max(5000) },
  annotations: RO,
  async handler({ pairs }) { try { return { results: pairs.map(p => ({ ...p, ...T.classify({ removed: "", added: "", ...p }) })) }; } catch (e) { return err(e); } },
};
