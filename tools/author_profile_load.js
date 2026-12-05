import { z } from "zod";
import S from "../core/author/store.js";
import { err, RO, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_profile_load",
  title: "Load the author profile",
  description: "Loads the authenticated author's active profile (or a given version): every entry with source, date, verification status (confirmed, instructed, observed, provisional), scope, confidence with its method, privacy class and whether it is enabled; the calibrated baselines; pending proposals; the external-processing register. Private values are hidden unless include_private is set. With format markdown or json it exports the profile. " + AUTH_NOTE,
  inputSchema: { author_id: z.string().max(61).optional(), version: z.number().int().min(1).optional(), include_private: z.boolean().default(false), export: z.enum(["none", "json", "markdown"]).default("none") },
  annotations: RO,
  async handler({ author_id, version, include_private = false, export: ex = "none" }) {
    try {
      if (ex !== "none") return S.exportProfile(author_id, version, ex);
      const p = S.load(author_id, version);
      const entries = include_private ? p.entries : p.entries.map(e => e.privacy_class !== "public" ? { entry_id: e.entry_id, field: e.field, title: e.title, privacy_class: e.privacy_class, verification_status: e.verification_status, value: "(private: set include_private to view)" } : e);
      const by = {}; for (const e of p.entries) by[e.verification_status] = (by[e.verification_status] || 0) + 1;
      return { author_id: p.author_id, profile_version: p.profile_version, active_version: S.activeVersion(p.author_id), enabled: p.enabled !== false, created: p.created, reason: p.reason, counts: { entries: p.entries.length, by_status: by, private: p.entries.filter(e => e.privacy_class !== "public").length, disabled: p.entries.filter(e => !e.enabled).length, proposals: (p.proposals || []).length }, baselines: Object.keys(p.baselines || {}), authorised_processing: p.authorised_processing, paper_specific_overrides: p.paper_specific_overrides, proposals: p.proposals || [], entries };
    } catch (e) { return err(e); }
  },
};
