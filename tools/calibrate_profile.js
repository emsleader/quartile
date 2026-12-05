import { z } from "zod";
import { err } from "./_author.js";
import fs from "node:fs";
import { parseFile } from "../core/text/parse.js";
import S from "../core/author/store.js";
import K from "../core/author/calibrate.js";
import A from "../core/author/auth.js";
const sample = z.object({ text: z.string().max(2000000).optional(), path: z.string().max(1000).optional(), label: z.enum(["original_author", "co_authored", "translated", "edited", "generated"]), language: z.string().max(10).optional(), genre: z.enum(["academic", "business", "correspondence", "spoken"]).optional(), source_document: z.string().max(200).optional().describe("Independent source document (the split is by document)"), source: z.string().max(300).optional(), author_confirmed: z.boolean().optional(), permission: z.boolean().optional(), date: z.string().max(10).optional(), id: z.string().max(80).optional() });
export default {
  name: "calibrate_profile",
  title: "Calibrate the author profile from labelled samples",
  description: "Measures, per language and genre, the author's sentence-length distribution, common openers, linking words, first-person rate, paragraph length, example types and characteristic phrases. Every sample must be labelled original_author, co_authored, translated, edited or generated; only original_author samples the author confirmed and permitted define the baseline (generated or edited text never counts, even if approved). About 20% of independent source documents are held out, with a near-duplicate check; below 5 training documents or 300 sentences the result is insufficient_data. English, Persian and Turkish are segmented by their own rules. Only measures and checksums are kept, no sample text. With save: true the baselines are written to a new profile version.",
  inputSchema: { author_id: z.string().max(61).optional(), samples: z.array(sample).min(1).max(500), labels: z.array(z.string()).optional(), save: z.boolean().default(false) },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  async handler(a) {
    try {
      const samples = [];
      for (const s of a.samples) { const text = s.text || (s.path ? (s.path.endsWith(".txt") || s.path.endsWith(".md") ? fs.readFileSync(A.allowedFile(s.path), "utf8") : (await parseFile(A.allowedFile(s.path))).text) : null); if (!text) return { error: "Each sample needs text or path." }; samples.push({ ...s, text }); }
      const r = K.calibrate(samples, a.labels);
      if (a.save) { const id = S.resolveId(a.author_id), cur = S.load(id); const u = S.update(id, { baselines: { ...(cur.baselines || {}), ...r.baselines }, calibration_metadata: { date: new Date().toISOString().slice(0, 10), counts: r.counts, holdout: r.holdout } }, "calibration from labelled samples"); r.saved_version = u.profile.profile_version; }
      return r;
    } catch (e) { return err(e); }
  },
};
