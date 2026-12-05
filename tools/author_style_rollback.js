import { z } from "zod";
import A from "../core/author/auth.js";
import T from "../core/author/tracked.js";
import LE from "../core/author/learn.js";
import { err, RO, WR, AUTH_NOTE } from "./_author.js";
export default {
  name: "author_style_rollback",
  title: "Withdraw an imported tracked manuscript",
  description: "Withdraws one import (import_id): its observations no longer count as evidence; the record is kept and marked. To undo an approved preference, disable or delete its entry, or roll the profile back with author_profile_rollback. " + AUTH_NOTE,
  inputSchema: { import_id: z.string().max(60) },
  annotations: WR,
  async handler(a) { try { return LE.rollbackImport(a.import_id); } catch (e) { return err(e); } },
};
