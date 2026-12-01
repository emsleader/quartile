import { z } from "zod";
import A from "../core/author/auth.js";
import T from "../core/author/tracked.js";
import LE from "../core/author/learn.js";
import { err, RO, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_style_import_tracked",
  title: "Import a tracked manuscript as editorial evidence",
  description: "Reads a Word file with Track Changes (insertions, deletions, moves, formatting changes, comments, contributors, tables, references) that the author identifies as reflecting his editorial preferences, and stores every before/after pair as an observation with document, checksum, section, category, provenance, language, genre, paper type, journal dependence, author confirmation, integrity result and profile version. The file is not changed. The manuscript does not become an original-author sample. Nothing is learned until author_style_learn_preferences runs. " + AUTH_NOTE,
  inputSchema: { path: z.string().max(1000).optional(), docx_base64: z.string().max(80000000).optional(), document_id: z.string().max(81), provenance: z.enum(["author_endorsed_edit", "author_written_revision", "editor_revision_endorsed", "co_author_revision", "unknown"]).default("author_endorsed_edit"), language: z.string().max(10).default("en"), genre: z.enum(["academic", "business", "correspondence", "spoken"]).default("academic"), paper_type: z.string().max(40).optional(), journal: z.string().max(200).optional(), author_confirmed: z.boolean().default(false), note: z.string().max(1000).optional() },
  annotations: WR,
  async handler(a) { try { const buffer = a.docx_base64 ? Buffer.from(a.docx_base64, "base64") : undefined; return await LE.importTracked({ ...a, path: a.path ? A.allowedFile(a.path) : undefined, buffer }); } catch (e) { return err(e); } },
};
