import { z } from "zod";
import A from "../core/author/auth.js";
import T from "../core/author/tracked.js";
import LE from "../core/author/learn.js";
import { err, RO, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_style_feedback",
  title: "Approve, reject or disable a learned preference",
  description: "The author's decision on a learned candidate (by key from author_style_learn_preferences). approve adds it to the profile as a confirmed editorial rule with its evidence (needs confirmed_by_author: true) and records USER DECISION; reject and disable stop it from being proposed again. " + AUTH_NOTE,
  inputSchema: { key: z.string().max(500), decision: z.enum(["approve", "reject", "disable"]), reason: z.string().max(1000).optional(), confirmed_by_author: z.boolean().default(false), value: z.string().max(2000).optional().describe("The rule in the author's own words (optional)") },
  annotations: WR,
  async handler(a) { try { return LE.feedback(a); } catch (e) { return err(e); } },
};
