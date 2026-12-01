import { z } from "zod";
import A from "../core/author/auth.js";
import T from "../core/author/tracked.js";
import LE from "../core/author/learn.js";
import { err, RO, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_style_extract_pairs",
  title: "Extract before/after pairs from a tracked manuscript",
  description: "Reads a Word file with Track Changes and returns the counts of revision elements, the contributors, and every before/after editorial pair with its section, table or reference flag and comments, without storing anything. Use it to check a file before importing it.",
  inputSchema: { path: z.string().max(1000).optional(), docx_base64: z.string().max(80000000).optional(), limit: z.number().int().min(1).max(5000).default(200) },
  annotations: RO,
  async handler(a) { try { const imp = await T.parseTracked(a.docx_base64 ? Buffer.from(a.docx_base64, "base64") : A.allowedFile(a.path)); const pairs = T.extractPairs(imp); return { file_sha256: imp.file_sha256, counts: imp.counts, contributors: imp.contributors, macros_present: imp.macros_present, pairs: pairs.slice(0, a.limit).map(p => ({ ...p, ...T.classify(p) })), total_pairs: pairs.length, note: imp.note }; } catch (e) { return err(e); } },
};
