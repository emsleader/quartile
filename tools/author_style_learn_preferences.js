import { z } from "zod";
import A from "../core/author/auth.js";
import T from "../core/author/tracked.js";
import LE from "../core/author/learn.js";
import { err, RO, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_style_learn_preferences",
  title: "Learn editorial preferences from the stored observations",
  description: "Aggregates the author's stored editorial observations into candidate preferences, counting evidence by independent document (repeated examples in one manuscript count once) and listing conflicting decisions. A candidate seen in three consistent independent documents becomes a proposal; with save: true the proposals are written to the profile as pending. Nothing is confirmed automatically: the author approves with author_style_feedback. " + AUTH_NOTE,
  inputSchema: { language: z.string().max(10).optional(), genre: z.enum(["academic", "business", "correspondence", "spoken"]).optional(), paper_type: z.string().max(40).optional(), save: z.boolean().default(false), limit: z.number().int().min(1).max(500).default(50) },
  annotations: WR,
  async handler(a) { try { const r = a.save ? LE.propose(a) : LE.learn(a); return { ...r, candidates: r.candidates.slice(0, a.limit), total_candidates: r.candidates.length }; } catch (e) { return err(e); } },
};
