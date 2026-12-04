// author_voice_check with private, project-specific profiles. Only samples labelled original_author build the
// profile; AI-assisted, edited, translated and co-authored samples are counted and kept out. Paragraphs are compared
// with the spread of the author's own writing (10th–90th percentile), not forced towards one sample or one mean,
// and a paragraph's contract (writing strategy) is shown next to the note, because paragraphs with different jobs
// legitimately read differently. Profiles live under $QUARTILE_HOME/governance/voice/, never in the repository.
import fs from "node:fs";
import path from "node:path";
import { home } from "./paths.js";
import { voiceProfile } from "../proofread/voice.js";
import { parseText } from "../text/parse.js";
import AU from "./audit.js";

const PROV = ["original_author", "ai_assisted", "edited", "translated", "co_authored", "unknown"];
const dir = () => { const d = path.join(home(), "voice"); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); return d; };
const file = id => { if (!/^[a-z0-9][a-z0-9._-]{1,60}$/i.test(id)) throw Object.assign(new Error("project_id: 2-61 letters, digits, dot, dash or underscore"), { code: "E_INPUT" }); return path.join(dir(), id + ".json"); };

export function buildProfile(project_id, samples) {
  const counts = Object.fromEntries(PROV.map(p => [p, 0]));
  for (const s of samples) { if (!PROV.includes(s.provenance)) throw Object.assign(new Error(`Each sample needs a provenance: ${PROV.join(", ")}.`), { code: "E_INPUT" }); counts[s.provenance]++; }
  const own = samples.filter(s => s.provenance === "original_author").map(s => s.text);
  if (own.length < 2) return { project_id, insufficient_data: true, counts, note: "At least two samples written by the author alone are needed; other samples are never used for the profile." };
  const prof = { ...voiceProfile(own), project_id, sample_counts: counts, built: new Date().toISOString(), used: "original_author samples only" };
  fs.writeFileSync(file(project_id), JSON.stringify(prof, null, 1), { mode: 0o600 });
  AU.append("voice_profile_built", { project_id, original_author_samples: own.length, excluded: samples.length - own.length });
  return prof;
}
export function loadProfile(project_id) { return fs.existsSync(file(project_id)) ? JSON.parse(fs.readFileSync(file(project_id), "utf8")) : null; }

export function check(project_id, text, { contracts = {} } = {}) {
  const prof = loadProfile(project_id); if (!prof) return { project_id, status: "no_profile", note: "Build a project profile first (original_author samples)." };
  const doc = parseText(text), out = [];
  doc.paragraphs.forEach((p, i) => {
    if (p.isHeading || p.isRef || p.isTable || p.section === "references") return;
    const pid = `P${String(i + 1).padStart(3, "0")}`, sents = doc.sentences.filter(s => s.paragraph === p.id).map(s => s.text.split(/\s+/).length).filter(n => n >= 3);
    if (!sents.length) return;
    const notes = [], { p10, p90 } = prof.sentence_length, mean = sents.reduce((a, b) => a + b, 0) / sents.length;
    if (mean < p10 || mean > p90) notes.push(`mean sentence length ${mean.toFixed(1)} words is outside the 10th–90th percentile of your own writing (${p10}–${p90})`);
    if (/\b(I|my)\b/.test(p.text) && (prof.person.i_share ?? 0) < 0.01) notes.push("first person singular, which your own papers do not use");
    out.push({ paragraph: pid, section: p.section, notes, writing_strategy: contracts[pid]?.writing_strategy || null });
  });
  return { project_id, profile_fingerprint: prof.fingerprint, paragraphs: out.filter(x => x.notes.length), checked: out.length,
    note: "Information, not targets. A paragraph can differ from your average because its job differs; nothing is rewritten to match a sample." };
}
export default { buildProfile, loadProfile, check };
