import { z } from "zod";
import S from "../core/author/store.js";
import { err, RO, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_profile_history",
  title: "Author profile version history",
  description: "Lists every version of the authenticated author's profile with the reason and the changes of each, and the active version. " + AUTH_NOTE,
  inputSchema: { author_id: z.string().max(61).optional() },
  annotations: RO,
  async handler({ author_id }) { try { const id = S.resolveId(author_id); return { author_id: id, versions: S.versions(id), active: S.activeVersion(id), history: S.history(id) }; } catch (e) { return err(e); } },
};
