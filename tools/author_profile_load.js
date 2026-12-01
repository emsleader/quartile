import { z } from "zod";
import S from "../core/author/store.js";
export default {
  name: "author_profile_load",
  title: "Load the author profile",
  description: "Loads the author's active profile (or a given version) from the local Quartile folder: every entry with its source, date, verification status (confirmed, instructed, observed, provisional), scope and confidence, the calibrated baselines and the version history. With action export it returns the whole profile and change log for the author to keep. Local only: switched off on the hosted server.",
  inputSchema: { author_id: z.string().max(61).optional().describe("Default: the author set on this computer"), version: z.number().int().min(1).optional(), action: z.enum(["load", "export", "history"]).default("load"), include_private: z.boolean().default(false).describe("Show private entries (biography, personal traits) to the author") },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async handler({ author_id, version, action = "load", include_private = false }) {
    try {
      const id = S.resolveId(author_id);
      if (action === "export") return S.exportProfile(id, version);
      if (action === "history") return { author_id: id, versions: S.versions(id), active: S.activeVersion(id), history: S.history(id) };
      const p = S.load(id, version);
      const entries = include_private ? p.entries : p.entries.map(e => e.private ? { id: e.id, field: e.field, title: e.title, private: true, verification_status: e.verification_status, value: "(private: set include_private to view)" } : e);
      const by = {}; for (const e of p.entries) by[e.verification_status] = (by[e.verification_status] || 0) + 1;
      return { author_id: id, version: p.version, active_version: S.activeVersion(id), disabled: !!p.disabled, created: p.created, reason: p.reason, counts: { entries: p.entries.length, by_status: by, private: p.entries.filter(e => e.private).length, disabled: p.entries.filter(e => e.disabled).length }, baselines: Object.keys(p.baselines || {}), entries };
    } catch (e) { return { error: e.message }; }
  },
};
