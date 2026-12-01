import { z } from "zod";
import { err } from "./_author.js";
import { parseFile } from "../core/text/parse.js";
import R from "../core/author/review.js";
export default {
  name: "author_voice_review",
  title: "Review a text against the author's voice",
  description: "Per-paragraph notes on how a text fits the author's profile: sentence lengths against the calibrated baseline (when there is one), stock openers, phrases the author avoids, first person (I in his own single-authored work, we in co-authored work) and terminology drift from fixed terms. Each paragraph also gets an editorial decision: KEEP (sound, leave it), CLEAN (minor issues), RECONSTRUCT (reasoning compressed, for example several mechanisms in one chain of citations, or very long sentences), REVIEW (evidence or interpretation to check) or LOCK (equations, definitions, quotations, numerical results). Suggestions only; nothing is changed. A fit with the profile is an estimate, not proof of authorship.",
  inputSchema: { text: z.string().max(2000000).optional(), path: z.string().max(1000).optional(), author_id: z.string().max(61).optional(), genre: z.enum(["academic", "business", "correspondence", "spoken"]).default("academic"), language: z.string().max(10).default("en"), section: z.string().max(40).optional(), paper_id: z.string().max(61).optional(), coauthored: z.boolean().default(false), protected_terms: z.array(z.string().max(120)).max(200).optional(), instructions: z.array(z.string().max(2000)).max(50).optional(), journal_rules: z.array(z.string().max(2000)).max(100).optional() },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async handler(a) { try { const text = a.text || (a.path ? (await parseFile(a.path)).text : null); if (!text) return { error: "Give text or path." }; return R.review({ ...a, text }); } catch (e) { return err(e); } },
};
