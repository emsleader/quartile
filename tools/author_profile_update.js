import { z } from "zod";
import { needApproval } from "../core/governance/gatekeep.js";
import S from "../core/author/store.js";
import { err, WR, entry, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_profile_update",
  title: "Update the author profile (new version)",
  description: "Changes entries of the authenticated author's profile and saves a new version; earlier versions are kept. changes: add, edit (by entry_id), approve (the author approves the request: one-time code or terminal), disable, enable, delete. action create makes an empty profile; action override stores paper-specific entries for paper_id apart from the permanent profile. New entries are provisional unless the author approves them through an approval request; confirmed_by_author is true. Inferred entries about health, religion, politics or similar characteristics are refused. " + AUTH_NOTE,
  inputSchema: {
    action: z.enum(["update", "create", "override"]).default("update"), author_id: z.string().max(61).optional(), reason: z.string().max(1000).optional(),
    changes: z.object({ add: z.array(entry).max(500).optional(), edit: z.array(entry.extend({ entry_id: z.string().max(80) })).max(500).optional(), approve: z.array(z.string()).max(500).optional(), disable: z.array(z.string()).max(500).optional(), enable: z.array(z.string()).max(500).optional(), delete: z.array(z.string()).max(500).optional() }).optional(),
    approval_request_id: z.string().max(40).optional().describe("Id of the author-approved request (from the first call). Without it the call only creates the request."), paper_id: z.string().max(61).optional(), entries: z.array(entry).max(200).optional(),
  },
  annotations: WR,
  async handler(a) {
    try {
      // confirming entries is the author's decision: it goes through an approval request, never a flag
      const ch = a.changes || {}, confirms = (ch.approve || []).length > 0; // entries added as "confirmed" without approval are stored as provisional
      let confirmed = false, approval = null;
      if (confirms && a.action !== "override") { const g = needApproval("profile_entries", { action: a.action || "update", author_id: a.author_id || null, changes: ch }, `Confirm ${(ch.approve || []).length} entr(ies) of the profile of ${a.author_id || "the bound author"}: ${(ch.approve || []).join(", ")}`, a.approval_request_id); if (g.needs_approval) return g; confirmed = true; approval = g.approval; }
      if (a.action === "create") { const p = S.create(a.author_id, { entries: ch.add || [], reason: a.reason || "created", confirmed_by_author: confirmed }); return { author_id: p.author_id, profile_version: p.profile_version, entries: p.entries.length, approval }; }
      if (a.action === "override") { const id = S.resolveId(a.author_id), list = S.setOverrides(id, a.paper_id, a.entries || [], a.reason); return { author_id: id, paper_id: a.paper_id, entries: list, note: "Stored for this paper only; the permanent entries are unchanged." }; }
      const r = S.update(a.author_id, ch, a.reason, { confirmed_by_author: confirmed }); return { author_id: r.profile.author_id, profile_version: r.profile.profile_version, changes: r.changes, approval };
    } catch (e) { return err(e); }
  },
};
