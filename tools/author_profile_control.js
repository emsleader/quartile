import { z } from "zod";
import S from "../core/author/store.js";
import { err, DESTR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_profile_control",
  title: "Control the author profile (enable, disable, external processing, delete)",
  description: "Author controls over the whole profile. enable / disable: switch every profile default on or off. authorise_external / revoke_external: allow or stop sending text to one named external destination (off by default; logged). delete_preview: what deletion would remove and the retention rule. delete: removes every profile version, override, revision, provenance, calibration and style record of the author; confirm must repeat the author_id after the preview. " + AUTH_NOTE,
  inputSchema: { action: z.enum(["enable", "disable", "authorise_external", "revoke_external", "delete_preview", "delete"]), author_id: z.string().max(61).optional(), destination: z.string().max(120).optional(), purpose: z.string().max(300).optional(), confirm: z.string().max(61).optional() },
  annotations: DESTR,
  async handler(a) {
    try {
      const id = S.resolveId(a.author_id);
      if (a.action === "enable" || a.action === "disable") { const p = S.setEnabled(id, a.action === "enable"); return { author_id: id, profile_version: p.profile_version, enabled: p.enabled }; }
      if (a.action === "authorise_external" || a.action === "revoke_external") { if (!a.destination) return { error: "Give destination.", code: "E_SCHEMA" }; const p = S.authoriseExternal(id, a.destination, a.purpose, a.action === "authorise_external"); return { author_id: id, authorised_processing: p.authorised_processing }; }
      if (a.action === "delete_preview") return S.deletionPreview(id);
      return S.remove(id, a.confirm);
    } catch (e) { return err(e); }
  },
};
