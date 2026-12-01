import { z } from "zod";
import fs from "node:fs";
import S from "../core/author/store.js";
import A from "../core/author/auth.js";
import IM from "../core/author/import.js";
import { loadProfile } from "../core/roles/ethics_lib.js";
import { err, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_profile_import",
  title: "Import a Markdown writing profile",
  description: "Creates the author profile from a Markdown writing-voice profile (import_markdown, or import_path inside your allowed folders), or adds the imported entries to an existing profile as a new version. Each entry is linked to its profile section; everything imported is provisional except the author's stated integrity rules (instructed). Biography and personal-trait sections are private. from_author_yaml reads the author.yaml used by ethics_check and file_check (never changed or moved) and proposes its affiliations and business interests as private, provisional biography entries for the author to confirm one by one. The first profile on a computer binds that computer account to the author. " + AUTH_NOTE,
  inputSchema: { author_id: z.string().max(61), from_author_yaml: z.boolean().optional().describe("Read affiliations and business interests from author.yaml (read only) as private, provisional biography entries"), author_yaml_path: z.string().max(1000).optional(), import_markdown: z.string().max(2000000).optional(), import_path: z.string().max(1000).optional(), reason: z.string().max(1000).optional() },
  annotations: WR,
  async handler(a) {
    try {
      if (a.from_author_yaml) {
        const ap = a.author_yaml_path ? A.allowedFile(a.author_yaml_path) : undefined, ld = loadProfile(ap);
        if (ld.status !== "loaded") return { error: `author.yaml ${ld.status}${ld.path ? " at " + ld.path : ""}.`, code: "E_NOT_FOUND" };
        const entries = (ld.profile.entries || []).filter(x => x.organisation).map(x => ({ field: "confirmed_biography", value: x.kind === "business_interest" ? `Business interest: ${x.organisation}${x.sectors.length ? " (" + x.sectors.join(", ") + ")" : ""}` : `${x.role ? x.role + ", " : ""}${x.organisation}${x.sectors.length ? " (" + x.sectors.join(", ") + ")" : ""}`, source: `author.yaml (${x.kind})`, verification_status: "provisional", private: true }));
        if (!entries.length) return { error: "author.yaml has no affiliations or business interests.", code: "E_SCHEMA" };
        const note = "Imported as private, provisional entries: confirm each with author_profile_update (approve, confirmed_by_author). author.yaml was read only and stays the source for ethics_check and file_check.";
        if (!S.exists(a.author_id)) { const p = S.create(a.author_id, { entries, reason: a.reason || "imported from author.yaml" }); return { author_id: p.author_id, profile_version: p.profile_version, entries: p.entries.length, note }; }
        const r = S.update(a.author_id, { add: entries }, a.reason || "imported from author.yaml"); return { author_id: a.author_id, profile_version: r.profile.profile_version, added: r.changes.length, note };
      }
      const md = a.import_markdown || (a.import_path ? fs.readFileSync(A.allowedFile(a.import_path), "utf8") : null);
      if (!md) return { error: "Give import_markdown or import_path.", code: "E_SCHEMA" };
      const imp = IM.importMarkdown(md);
      if (!S.exists(a.author_id)) { const p = S.create(a.author_id, { entries: imp.entries, reason: a.reason || "imported from the Markdown profile" }); return { author_id: p.author_id, profile_version: p.profile_version, entries: p.entries.length, note: imp.note }; }
      const r = S.update(a.author_id, { add: imp.entries }, a.reason || "re-imported from the Markdown profile"); return { author_id: a.author_id, profile_version: r.profile.profile_version, added: r.changes.length, note: imp.note };
    } catch (e) { return err(e); }
  },
};
