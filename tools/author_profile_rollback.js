import { z } from "zod";
import S from "../core/author/store.js";
import { err, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_profile_rollback",
  title: "Roll back the author profile",
  description: "Restores an earlier version of the authenticated author's profile as a new version; the history is kept. " + AUTH_NOTE,
  inputSchema: { author_id: z.string().max(61).optional(), version: z.number().int().min(1), reason: z.string().max(1000).optional() },
  annotations: WR,
  async handler(a) { try { const p = S.rollback(a.author_id, a.version, a.reason); return { author_id: p.author_id, profile_version: p.profile_version, restores: a.version }; } catch (e) { return err(e); } },
};
