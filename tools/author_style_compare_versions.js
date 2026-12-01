import { z } from "zod";
import A from "../core/author/auth.js";
import T from "../core/author/tracked.js";
import LE from "../core/author/learn.js";
import { err, RO, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_style_compare_versions",
  title: "Compare two versions of a text",
  description: "Compares an original and a revised version (two .docx files without tracked changes, or two texts) paragraph by paragraph and returns the editorial pairs with their categories, without storing anything.",
  inputSchema: { original_path: z.string().max(1000).optional(), revised_path: z.string().max(1000).optional(), original_text: z.string().max(2000000).optional(), revised_text: z.string().max(2000000).optional(), limit: z.number().int().min(1).max(5000).default(200) },
  annotations: RO,
  async handler(a) { try { const c = await T.compareVersions(a.original_text ?? A.allowedFile(a.original_path), a.revised_text ?? A.allowedFile(a.revised_path)); const pairs = T.extractPairs(c); return { pairs: pairs.slice(0, a.limit).map(p => ({ ...p, ...T.classify(p) })), total_pairs: pairs.length, note: c.note }; } catch (e) { return err(e); } },
};
