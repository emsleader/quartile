import { z } from "zod";
import fs from "node:fs";
import S from "../core/author/store.js";
import A from "../core/author/auth.js";
import IM from "../core/author/import.js";
import { err, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_profile_import",
  title: "Import a Markdown writing profile",
  description: "Creates the author profile from a Markdown writing-voice profile (import_markdown, or import_path inside your allowed folders), or adds the imported entries to an existing profile as a new version. Each entry is linked to its profile section; everything imported is provisional except the author's stated integrity rules (instructed). Biography and personal-trait sections are private. The first profile on a computer binds that computer account to the author. " + AUTH_NOTE,
  inputSchema: { author_id: z.string().max(61), import_markdown: z.string().max(2000000).optional(), import_path: z.string().max(1000).optional(), reason: z.string().max(1000).optional() },
  annotations: WR,
  async handler(a) {
    try {
      const md = a.import_markdown || (a.import_path ? fs.readFileSync(A.allowedFile(a.import_path), "utf8") : null);
      if (!md) return { error: "Give import_markdown or import_path.", code: "E_SCHEMA" };
      const imp = IM.importMarkdown(md);
      if (!S.exists(a.author_id)) { const p = S.create(a.author_id, { entries: imp.entries, reason: a.reason || "imported from the Markdown profile" }); return { author_id: p.author_id, profile_version: p.profile_version, entries: p.entries.length, note: imp.note }; }
      const r = S.update(a.author_id, { add: imp.entries }, a.reason || "re-imported from the Markdown profile"); return { author_id: a.author_id, profile_version: r.profile.profile_version, added: r.changes.length, note: imp.note };
    } catch (e) { return err(e); }
  },
};
