// Opt-in house style profiles (rulebook/house/*.yaml). Not part of the default rulebook.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { fileURLToPath } from "node:url";
import { loadRules } from "../rules/loader.js";
import { runRules } from "../rules/engine.js";
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../rulebook/house");
export function profiles() {
  return fs.readdirSync(DIR).filter(f => f.endsWith(".yaml")).map(f => { const y = YAML.parse(fs.readFileSync(path.join(DIR, f), "utf8")); return { id: f.replace(/\.yaml$/, ""), source: y.source.id, citation: y.source.citation, profile: y.source.profile, rules: y.rules.map(r => ({ id: r.id, title: r.title, severity: r.severity, confidence: r.confidence })) }; });
}
export const rulesFor = () => loadRules(DIR, { useCache: true });
/** Run the house rules and the sentence and semicolon measures on a parsed document. */
export function houseCheck(doc, { profile = "alavi-editor" } = {}) {
  const p = profiles().find(x => x.id === profile); if (!p) throw new Error("No house style: " + profile);
  const rules = rulesFor().filter(r => r.source_id === p.source);
  const findings = runRules(doc, rules);
  const sents = doc.sentences.filter(s => !/^(references|bibliography)$/i.test(s.section || "")).map(s => s.text.split(/\s+/).filter(Boolean).length).filter(n => n > 2);
  const mean = sents.length ? +(sents.reduce((a, b) => a + b, 0) / sents.length).toFixed(1) : null;
  const [lo, hi] = p.profile.usual_sentence_words;
  const inBand = sents.length ? +(sents.filter(n => n >= lo && n <= hi).length / sents.length).toFixed(2) : null;
  const words = doc.text.split(/\s+/).filter(Boolean).length;
  return { kind: "house_style", profile: p.id, citation: p.citation,
    measures: { sentences: sents.length, mean_sentence_words: mean, target_mean: p.profile.mean_sentence_words, share_in_usual_range: inBand, usual_range: [lo, hi], semicolons_per_1000_words: words ? +(1000 * (doc.text.match(/;/g) || []).length / words).toFixed(1) : null },
    counts: Object.fromEntries(rules.map(r => [r.id, findings.filter(f => f.rule === r.id).length])),
    findings,
    note: "House style of the author's editor, applied on request. A style check, not an error list: keep any wording the meaning needs. Check each changed paragraph with verify_rewrite." };
}
export default { profiles, houseCheck, rulesFor };
