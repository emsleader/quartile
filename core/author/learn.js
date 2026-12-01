// Continuous learning from the author's editorial decisions (D10, STO-03, SMA-10).
// Observations come from tracked manuscripts or version comparisons the author identifies as reflecting his
// preferences. Each observation keeps its document, checksum, section, original and revised passage, category,
// provenance, language, genre, paper type, journal dependence, confirmation, integrity result, confidence,
// conflicts and profile version. Evidence is counted by independent document: repeated examples in one manuscript
// count once. Three consistent independent documents may PROPOSE a preference; only the author confirms it.
// Observations are evidence of preferences, never original-author samples (CAL-02).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import S from "./store.js";
import T from "./tracked.js";
import I from "./integrity.js";
import { QError } from "./auth.js";

const sdir = () => path.join(S.authorDir(), "style");
const obsFile = () => path.join(sdir(), "observations.jsonl"), importsFile = () => path.join(sdir(), "imports.jsonl");
const read = f => fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse) : [];
const now = () => new Date().toISOString();
const PROVENANCE = ["author_endorsed_edit", "author_written_revision", "editor_revision_endorsed", "co_author_revision", "unknown"];
export const MIN_INDEPENDENT_DOCS = 3;

/** Import a tracked .docx (or two versions) as editorial evidence. Nothing is learned until learn() runs. */
export async function importTracked({ path: p, buffer, document_id, provenance = "author_endorsed_edit", language = "en", genre = "academic", paper_type = null, journal = null, author_confirmed = false, note }) {
  if (!/^[a-z0-9][a-z0-9-]{1,80}$/.test(document_id || "")) throw new QError("E_SCHEMA", "document_id: lowercase letters, digits and hyphens.");
  if (!PROVENANCE.includes(provenance)) throw new QError("E_SCHEMA", "provenance: " + PROVENANCE.join(", "));
  const prof = S.load(), imp = await T.parseTracked(buffer || p, { document_id });
  const imps = read(importsFile());
  if (imps.some(x => x.file_sha256 === imp.file_sha256 && !x.removed && !imps.some(y => y.removed && y.import_id === x.import_id))) throw new QError("E_DUPLICATE", "This exact file was already imported; a repeated import is not new evidence.");
  const import_id = "imp-" + Date.now().toString(36) + "-" + crypto.randomBytes(2).toString("hex");
  const obs = T.extractPairs(imp).map((pr, k) => {
    const c = T.classify(pr), v = I.check(pr.original, pr.revised, {});
    return { obs_id: `${import_id}-${k + 1}`, import_id, document_id, source_checksum: imp.file_sha256, section: pr.section, paragraph: pr.paragraph, para_id: pr.para_id, in_table: pr.in_table, original: pr.original, revised: pr.revised, removed: pr.removed, added: pr.added,
      category: c.category, tags: c.tags, provenance, language, genre, paper_type, journal_dependence: journal ? "journal:" + journal : "none", author_confirmation: !!author_confirmed,
      integrity_result: v.status === "accept" ? "meaning-preserving (deterministic checks)" : v.status === "proposal" ? "adds content" : "changes protected content: " + v.failures.map(f => f.type).join("; "),
      confidence: c.category === "substantive" ? 0.2 : 0.5, conflicts: [], profile_version: prof.profile_version, contributors: pr.contributors, comments: pr.comments, at: now() };
  });
  fs.mkdirSync(sdir(), { recursive: true, mode: 0o700 });
  for (const o of obs) S.appendLine(obsFile(), o);
  S.appendLine(importsFile(), { import_id, document_id, file_sha256: imp.file_sha256, document_xml_sha256: imp.document_xml_sha256, counts: imp.counts, contributors: imp.contributors, provenance, language, genre, paper_type, journal, author_confirmed: !!author_confirmed, note: note || null, observations: obs.length, at: now() });
  const byCat = {}; obs.forEach(o => byCat[o.category] = (byCat[o.category] || 0) + 1);
  return { import_id, document_id, file_sha256: imp.file_sha256, counts: imp.counts, contributors: imp.contributors, observations: obs.length, by_category: byCat,
    note: "The tracked edits are stored as evidence of editorial preferences. They do not make the manuscript an original-author sample, and they do not show who wrote each passage." };
}

export const observations = (filter = {}) => read(obsFile()).filter(o => !read(importsFile()).find(i => i.import_id === o.import_id && i.removed) && Object.entries(filter).every(([k, v]) => v == null || o[k] === v));

const norm = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s+/g, " ").trim();
/** A pattern key for an observation, so that the same editorial decision in different places can be counted. */
function patterns(o) {
  const out = [];
  for (const t of o.tags) if (["agency_active_voice", "serial_comma", "spelling", "concision"].includes(t)) out.push({ key: "tag:" + t, kind: "tag", label: t });
  if (["lexical", "conceptual_clarification"].includes(o.category) && o.removed && o.added && norm(o.removed).split(" ").length <= 4) out.push({ key: `replace:${norm(o.removed)}→${norm(o.added)}`, kind: "replacement", label: `"${o.removed}" → "${o.added}"`, from: norm(o.removed), to: norm(o.added) });
  if (o.category === "conceptual_clarification" && !o.removed && o.added && norm(o.added).split(" ").length <= 3) out.push({ key: `qualify:+${norm(o.added)}`, kind: "qualifier", label: `adds "${o.added}"` });
  return out;
}

/**
 * Aggregate observations into candidate preferences. Evidence is counted per independent document (and per
 * language and genre); conflicting decisions (the reverse replacement, or the same source replaced differently)
 * are listed. Candidates with ≥ MIN_INDEPENDENT_DOCS consistent documents and no conflict become proposals.
 */
export function learn({ language, genre, paper_type } = {}) {
  const obs = observations({ language, genre }).filter(o => o.category !== "substantive" && o.category !== "reference" && o.category !== "formatting" && (!paper_type || o.paper_type === paper_type));
  const cand = new Map();
  for (const o of obs) for (const p of patterns(o)) {
    const c = cand.get(p.key) || { ...p, documents: new Set(), examples: [], sections: new Set(), languages: new Set(o.language ? [o.language] : []), genres: new Set(o.genre ? [o.genre] : []) };
    c.documents.add(o.document_id); c.sections.add(o.section); if (c.examples.length < 3) c.examples.push({ obs_id: o.obs_id, document_id: o.document_id, section: o.section, original: o.original.slice(0, 200), revised: o.revised.slice(0, 200) }); cand.set(p.key, c);
  }
  const list = [...cand.values()].map(c => {
    const conflicts = c.kind === "replacement" ? [...cand.values()].filter(x => x.kind === "replacement" && x !== c && ((x.from === c.to && x.to === c.from) || (x.from === c.from && x.to !== c.to))).map(x => x.label) : [];
    const docs = c.documents.size, n = c.examples.length;
    return { key: c.key, kind: c.kind, preference: c.label, independent_documents: docs, observations: obs.filter(o => patterns(o).some(p => p.key === c.key)).length, sections: [...c.sections], conflicts, examples: c.examples,
      status: conflicts.length ? "conflicting evidence" : docs >= MIN_INDEPENDENT_DOCS ? "proposed" : "candidate (insufficient independent documents)",
      confidence: +(Math.min(0.9, 0.2 + 0.2 * docs) * (conflicts.length ? 0.5 : 1)).toFixed(2), confidence_method: `independent documents (${docs}); ${conflicts.length} conflict(s); repeated examples in one document count once`, scope: { language: [...c.languages][0] || "en", genre: [...c.genres][0] || "academic", ...(paper_type ? { paper_type } : {}) } , _n: n };
  }).sort((a, b) => b.independent_documents - a.independent_documents || b.observations - a.observations);
  const rejected = rejectedKeys(); list.forEach(x => { delete x._n; if (rejected.has(x.key)) x.status = "rejected or disabled by the author"; });
  return { candidates: list, proposed: list.filter(x => x.status === "proposed"), rule: `A preference is proposed only after ${MIN_INDEPENDENT_DOCS} consistent independent documents and never confirmed automatically (STO-03). The author approves, rejects or disables it with author_style_feedback.` };
}

/** Write current proposals into the profile (as pending proposals, not entries). */
export function propose(opts) { const r = learn(opts); S.update(undefined, { proposals: r.proposed.map(p => ({ ...p, proposed_at: now() })) }, `style learning: ${r.proposed.length} proposal(s)`); return r; }

/** Author feedback on a candidate: approve (becomes an entry), reject, or disable. */
export function feedback({ key, decision, reason, confirmed_by_author = false, value }) {
  const all = learn().candidates, c = all.find(x => x.key === key); if (!c) throw new QError("E_NOT_FOUND", "No learned candidate " + key);
  if (decision === "approve") {
    if (!confirmed_by_author) throw new QError("E_APPROVAL_REQUIRED", "Only the author can approve a learned preference (confirmed_by_author: true).");
    const entry = { field: "editorial_rules", title: "Learned preference", value: value || `Preferred in the author's own editing: ${c.preference}. Apply in context, never as an automatic replacement.`, source: `author_style_learn: ${c.independent_documents} document(s), ${c.observations} observation(s)`, verification_status: "confirmed", confidence: c.confidence, confidence_method: c.confidence_method + "; confirmed by the author", scope: c.scope, evidence: c.examples };
    const r = S.update(undefined, { add: [entry] }, reason || "author approved a learned preference: " + c.preference, { confirmed_by_author: true });
    S.appendLine(path.join(sdir(), "feedback.jsonl"), { at: now(), key, decision, profile_version: r.profile.profile_version });
    return { decision, preference: c.preference, profile_version: r.profile.profile_version, entry_id: r.changes[0]?.add, record: `USER DECISION — ${now().slice(0, 10)} — ${r.profile.author_id}: approve learned preference ${c.preference}` };
  }
  if (!["reject", "disable"].includes(decision)) throw new QError("E_SCHEMA", "decision: approve, reject or disable");
  S.appendLine(path.join(sdir(), "feedback.jsonl"), { at: now(), key, decision, reason: reason || null });
  return { decision, preference: c.preference, note: "Recorded. A rejected or disabled candidate is not proposed again." };
}
export function rejectedKeys() { return new Set(read(path.join(sdir(), "feedback.jsonl")).filter(f => f.decision !== "approve").map(f => f.key)); }

/** Hold-out check by document: does a candidate learned on the other documents recur in each held-out document? */
export function validate({ language, genre } = {}) {
  const docs = [...new Set(observations({ language, genre }).map(o => o.document_id))];
  if (docs.length < 2) return { status: "insufficient_data", documents: docs.length, note: "At least two independent documents are needed for a held-out check by document." };
  const folds = docs.map(d => {
    const train = observations({ language, genre }).filter(o => o.document_id !== d), test = observations({ language, genre }).filter(o => o.document_id === d);
    const keys = new Set(train.flatMap(patterns).map(p => p.key)), testKeys = new Set(test.flatMap(patterns).map(p => p.key));
    const hit = [...testKeys].filter(k => keys.has(k)).length;
    return { held_out_document: d, test_patterns: testKeys.size, also_seen_in_other_documents: hit, share: testKeys.size ? +(hit / testKeys.size).toFixed(3) : null };
  });
  return { status: "ok", documents: docs.length, folds, note: "Share of a held-out document's editorial patterns already seen in the other documents. A descriptive check of consistency, not a validated accuracy." };
}

/** Undo an import: its observations no longer count (the record is kept and marked). */
export function rollbackImport(import_id) {
  const imps = read(importsFile()); const i = imps.find(x => x.import_id === import_id); if (!i) throw new QError("E_NOT_FOUND", "No import " + import_id);
  S.appendLine(importsFile(), { ...i, removed: true, removed_at: now() });
  return { import_id, removed: true, observations_excluded: read(obsFile()).filter(o => o.import_id === import_id).length };
}
export default { importTracked, observations, learn, propose, feedback, validate, rollbackImport, MIN_INDEPENDENT_DOCS };
