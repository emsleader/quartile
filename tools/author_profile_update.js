import { z } from "zod";
import fs from "node:fs";
import S from "../core/author/store.js";
import IM from "../core/author/import.js";
const entry = z.object({ id: z.string().max(80).optional(), field: z.string().max(40), title: z.string().max(200).optional(), value: z.string().max(4000), check: z.record(z.string(), z.string()).optional(), source: z.string().max(300).optional(), verification_status: z.enum(["confirmed", "instructed", "observed", "provisional"]).optional(), scope: z.record(z.string(), z.string()).optional(), confidence: z.enum(["high", "medium", "low"]).optional(), private: z.boolean().optional(), author_stated: z.boolean().optional() });
export default {
  name: "author_profile_update",
  title: "Update the author profile (new version)",
  description: "Changes the author's profile and saves a new version; earlier versions are kept and can be restored. Actions: create (new profile, optionally from entries or a Markdown profile via import_path or import_markdown), update (changes: add, edit, disable, enable, delete entries), override (paper-specific entries for paper_id, stored apart and never written into the permanent profile), rollback (restore version), set_default (author used when no author_id is given), switch_off / switch_on (the whole profile), delete (every version; confirm must repeat the author_id). New entries are provisional unless confirmed_by_author is true. Quartile refuses inferred entries about health, religion, politics or similar characteristics. Local only.",
  inputSchema: {
    action: z.enum(["create", "update", "override", "rollback", "set_default", "switch_off", "switch_on", "delete"]).default("update"),
    author_id: z.string().max(61).optional(), reason: z.string().max(1000).optional(),
    changes: z.object({ add: z.array(entry).max(500).optional(), edit: z.array(entry.extend({ id: z.string().max(80) })).max(500).optional(), disable: z.array(z.string()).max(500).optional(), enable: z.array(z.string()).max(500).optional(), delete: z.array(z.string()).max(500).optional() }).optional(),
    confirmed_by_author: z.boolean().default(false), import_path: z.string().max(1000).optional(), import_markdown: z.string().max(2000000).optional(),
    paper_id: z.string().max(61).optional(), entries: z.array(entry).max(200).optional(), version: z.number().int().min(1).optional(), confirm: z.string().max(61).optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  async handler(a) {
    try {
      const action = a.action || "update";
      if (action === "create") {
        const md = a.import_markdown || (a.import_path ? fs.readFileSync(a.import_path, "utf8") : null), imp = md ? IM.importMarkdown(md) : null;
        const p = S.create(a.author_id, { entries: [...(imp?.entries || []), ...(a.changes?.add || [])], reason: a.reason || (imp ? "imported from the Markdown profile" : "created"), confirmed_by_author: a.confirmed_by_author });
        if (!S.defaultAuthor()) S.setDefault(a.author_id);
        return { author_id: p.author_id, version: p.version, entries: p.entries.length, imported: imp ? imp.entries.length : 0, note: imp ? imp.note : "Profile created." };
      }
      const id = S.resolveId(a.author_id);
      if (action === "update") { const r = S.update(id, a.changes || {}, a.reason, { confirmed_by_author: a.confirmed_by_author }); return { author_id: id, version: r.profile.version, changes: r.changes }; }
      if (action === "override") return { author_id: id, paper_id: a.paper_id, entries: S.setOverrides(id, a.paper_id, a.entries || [], a.reason), note: "Stored for this paper only; the permanent profile is unchanged." };
      if (action === "rollback") { const p = S.rollback(id, a.version, a.reason); return { author_id: id, version: p.version, restores: a.version }; }
      if (action === "set_default") return { default_author: S.setDefault(id) };
      if (action === "switch_off" || action === "switch_on") { const p = S.setDisabled(id, action === "switch_off"); return { author_id: id, version: p.version, disabled: !!p.disabled }; }
      if (action === "delete") return S.remove(id, a.confirm);
    } catch (e) { return { error: e.message }; }
  },
};
