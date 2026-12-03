import path from "node:path";
import fs from "node:fs";
import { z } from "zod";
import { wsLib, WRITE } from "./_library.js";
import W from "../core/library/workspace.js";
export default {
  name: "screening_export",
  title: "Screening workspace: Excel export",
  description: "Writes the screening workspace of a review to an Excel workbook: one sheet per stage with every reviewer's decision, code and note, the consensus decision, the final decision and the rule suggestion; a Codes sheet; and the full Audit log. Does not overwrite an existing file unless overwrite: true. For Cohen's kappa use library_screening export (CSV) and scripts/screening-agreement.R.",
  inputSchema: { review: z.string().min(1).max(200), path: z.string().max(1000), overwrite: z.boolean().optional() },
  annotations: WRITE,
  async handler(a) {
    const L = await wsLib(); const file = path.resolve(a.path);
    if (fs.existsSync(file) && !a.overwrite) throw new Error("File exists: " + file + ". Choose another path or set overwrite: true.");
    return W.exportXlsx(L, a.review, file);
  },
};
