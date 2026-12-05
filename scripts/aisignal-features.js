// Feature table for scripts/aisignal-fit.R. Input: a CSV manifest (path,label,group,author,document) of plain-text
// files; author and document identify the clusters that must not be split between training and test.
// label 1 = generated, 0 = human; group e.g. human_native, human_nonnative, generated.
// Usage: node scripts/aisignal-features.js manifest.csv features.csv [--perplexity]
import fs from "node:fs";
import path from "node:path";
import AS from "../core/detector/aisignal.js";
const [man, out, flag] = process.argv.slice(2);
if (!man || !out) { console.error("Usage: node scripts/aisignal-features.js manifest.csv features.csv [--perplexity]"); process.exit(1); }
const rows = fs.readFileSync(man, "utf8").trim().split(/\r?\n/).slice(1).map(l => l.split(","));
const names = AS.FEATURE_NAMES.filter(f => f !== "perplexity" || flag === "--perplexity");
const lines = ["id,label,group,author,document," + names.join(",")];
for (const [p, label, group, author, document] of rows) {
  if (!author && !document) { console.error(`${p}: give author or document (the split is by cluster, never by row)`); process.exit(1); }
  const text = fs.readFileSync(path.resolve(path.dirname(man), p), "utf8"), f = AS.features(text);
  if (flag === "--perplexity") { const lm = await AS.localPerplexity(text); if (!lm.available) { console.error(lm.reason); process.exit(1); } f.perplexity = lm.perplexity; }
  lines.push([p.replace(/,/g, "_"), label, group, (author || document).replace(/,/g, "_"), (document || p).replace(/,/g, "_"), ...names.map(n => f[n])].join(","));
}
fs.writeFileSync(out, lines.join("\n") + "\n"); console.log(`${rows.length} texts → ${out}`);
