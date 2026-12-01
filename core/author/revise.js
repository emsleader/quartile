// academic_revision, revision_audit, revision_approve, revision_rollback.
// Quartile writes no prose of its own. In copyedit mode it applies only deterministic fixes (spelling variant from
// the effective rules, wordy phrases from prose_check that have a fixed plain form). In assisted and
// full_manuscript modes the revisions come from the author or the assistant (edits: quote → replacement), and
// Quartile checks each one with the integrity layer before it is applied. Every unit is logged with its reason,
// the profile version and the outcome; a revision can be rolled back as a whole or unit by unit.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { home } from "../store/db.js";
import S from "./store.js";
import C from "./context.js";
import I from "./integrity.js";
import R from "./review.js";
import PR from "../prose.js";

export const MODES = ["diagnostic", "assisted", "copyedit", "full_manuscript"];
const rdir = () => path.join(home(), "author", "_revisions");
const rfile = id => { if (!/^rev-[0-9a-z-]+$/.test(id || "")) throw new Error("Bad revision_id."); return path.join(rdir(), id + ".json"); };
const now = () => new Date().toISOString();
const sha = t => crypto.createHash("sha256").update(String(t)).digest("hex");
const save = rec => { fs.mkdirSync(rdir(), { recursive: true }); const t = rfile(rec.revision_id) + ".tmp"; fs.writeFileSync(t, JSON.stringify(rec, null, 1)); fs.renameSync(t, rfile(rec.revision_id)); return rec; };
export const load = id => { if (!fs.existsSync(rfile(id))) throw new Error("No revision " + id); return JSON.parse(fs.readFileSync(rfile(id), "utf8")); };

// American → British (academic -ise forms); applied word by word, case kept.
const US_UK = { analyze: "analyse", analyzed: "analysed", analyzes: "analyses", analyzing: "analysing", organize: "organise", organized: "organised", organizes: "organises", organizing: "organising", organization: "organisation", organizations: "organisations", organizational: "organisational", synthesize: "synthesise", synthesized: "synthesised", summarize: "summarise", summarized: "summarised", characterize: "characterise", characterized: "characterised", categorize: "categorise", categorized: "categorised", prioritize: "prioritise", prioritized: "prioritised", emphasize: "emphasise", emphasized: "emphasised", recognize: "recognise", recognized: "recognised", behavior: "behaviour", behaviors: "behaviours", behavioral: "behavioural", modeling: "modelling", modeled: "modelled", labeled: "labelled", labeling: "labelling", favorable: "favourable", center: "centre", centers: "centres", program: "programme", programs: "programmes", license: "licence", defense: "defence", catalog: "catalogue" };
const caseLike = (src, w) => src[0] === src[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w;

function deterministicEdits(text, ctx) {
  const spelling = ctx.effective_rules.find(r => r.key === "spelling");
  const wantsUK = !!spelling && (spelling.check?.variant ? spelling.check.variant === "british" : /\b(UK|British) spelling\b/i.test(spelling.value) && !/\b(US|American) spelling\b/i.test(spelling.value));
  // citations, quoted titles and links keep their spelling; only the prose around them changes
  const spell = t => !wantsUK || /https?:|doi:|[“"][^”"]{3,}[”"]/i.test(t) ? t : t.split(/(\([^()]*\b(?:19|20)\d{2}[a-z]?[^()]*\))/).map((part, i) => i % 2 ? part : part.replace(/\b[A-Za-z]+\b/g, w => US_UK[w.toLowerCase()] ? caseLike(w, US_UK[w.toLowerCase()]) : w)).join("");
  const wordy = new Map((PR.lint(String(text)).replacements || []).map(r => [r.quote, r.replacement]));
  const units = [];
  for (const s of String(text).split(/(?<=[.!?])\s+/)) {
    const reasons = []; let r = s;
    if (wordy.has(s)) { r = wordy.get(s); reasons.push("wordy phrase with a plain form (prose_check)"); }
    const sp = spell(r); if (sp !== r) { r = sp; reasons.push(`UK spelling (${spelling.level} rule)`); }
    if (r !== s) units.push({ quote: s, replacement: r, reason: reasons.join("; "), kind: "copyedit", origin: "quartile" });
  }
  return units;
}

/**
 * args: { text, author_id, mode, genre, language, section, paper_id, coauthored, edits: [{ quote, replacement, reason, kind, occurrence }],
 *         instructions, journal_rules, protected_terms, document }
 */
export function revise(a) {
  const mode = a.mode || "diagnostic"; if (!MODES.includes(mode)) throw new Error("mode: " + MODES.join(", "));
  const original = String(a.text || ""); if (!original.trim()) throw new Error("Give text.");
  const ctx = C.select({ author_id: a.author_id, task: mode === "copyedit" ? "copyedit" : "revise", genre: a.genre || "academic", language: a.language || "en", section: a.section, paper_id: a.paper_id, instructions: a.instructions, journal_rules: a.journal_rules });
  const prof = S.load(ctx.author_id), terms = [...new Set([...ctx.protected_terms, ...(a.protected_terms || [])])], priv = I.privateTokens(prof.entries);
  const review = R.review({ text: original, author_id: ctx.author_id, genre: ctx.genre, language: ctx.language, section: a.section, paper_id: a.paper_id, coauthored: a.coauthored, protected_terms: terms });
  const proposed = [];
  if (mode === "copyedit" || mode === "full_manuscript") proposed.push(...deterministicEdits(original, ctx));
  if (mode === "assisted" || mode === "full_manuscript") proposed.push(...(a.edits || []).map(e => ({ ...e, origin: e.origin || "supplied" })));
  if (mode === "copyedit" && (a.edits || []).length) throw new Error("copyedit mode applies only Quartile's own deterministic fixes; give your edits in assisted or full_manuscript mode.");
  const locked = a.unlock ? [] : review.results.filter(p => p.decision === "LOCK").map(p => p.text);
  let text = original; const units = [];
  for (const [k, e] of proposed.entries()) {
    const u = { unit: k + 1, quote: e.quote, replacement: e.replacement ?? "", reason: e.reason || null, kind: e.kind || "clarity", origin: e.origin };
    const n = e.quote ? text.split(e.quote).length - 1 : 0;
    if (!e.quote || n === 0) { units.push({ ...u, status: "skipped", why: "quote not found exactly in the current text" }); continue; }
    if (n > 1 && !e.occurrence) { units.push({ ...u, status: "skipped", why: `quote occurs ${n} times; give occurrence` }); continue; }
    if (locked.some(t => t.includes(e.quote) || e.quote.includes(t))) { units.push({ ...u, status: "locked", why: "the paragraph is LOCKED (equation, definition, quotation or numerical results); set unlock to edit it" }); continue; }
    if (!u.reason && u.kind !== "copyedit") { units.push({ ...u, status: "skipped", why: "every substantive edit needs a reason" }); continue; }
    const v = I.check(e.quote, u.replacement, { protected_terms: terms, coauthored: !!a.coauthored, private_tokens: priv });
    let status = v.status;
    if (status === "accept" && (u.kind === "substantive" || u.kind === "new_claim" || u.kind === "new_example" || u.kind === "new_citation")) status = "proposal";
    u.verification = { pass: v.pass, failures: v.failures, proposals: v.proposals };
    if (status === "accept") { let i = -1; for (let c = 0; c < (e.occurrence || 1); c++) i = text.indexOf(e.quote, i + 1); u.at = i; text = text.slice(0, i) + u.replacement + text.slice(i + e.quote.length); u.status = "applied"; }
    else u.status = status === "proposal" ? "proposal_pending" : "kept_original";
    if (u.status === "kept_original") u.why = v.failures.map(f => f.type).join("; ");
    units.push(u);
  }
  const rec = save({ revision_id: "rev-" + Date.now().toString(36) + "-" + crypto.randomBytes(3).toString("hex"), created: now(), author_id: ctx.author_id, profile_version: ctx.profile_version, mode, genre: ctx.genre, language: ctx.language, section: a.section || null, paper_id: a.paper_id || null, document: a.document || null, coauthored: !!a.coauthored,
    original, original_sha256: sha(original), revised: text, revised_sha256: sha(text), units, effective_rules: ctx.effective_rules.filter(r => r.level !== "profile").map(r => r.value), status: units.some(u => u.status === "proposal_pending") ? "approval pending" : "complete", history: [{ at: now(), action: "created" }] });
  return { revision_id: rec.revision_id, profile_version: rec.profile_version, mode, revised_text: mode === "diagnostic" ? original : text, changed: text !== original,
    summary: { applied: units.filter(u => u.status === "applied").length, kept_original: units.filter(u => u.status === "kept_original").length, proposals_pending: units.filter(u => u.status === "proposal_pending").length, skipped: units.filter(u => u.status === "skipped").length, locked: units.filter(u => u.status === "locked").length },
    paragraph_decisions: review.decisions,
    units, unresolved: units.filter(u => u.status === "kept_original" || u.status === "proposal_pending").map(u => ({ unit: u.unit, status: u.status, why: u.why || u.verification?.proposals?.map(p => p.type).join("; ") || u.kind })),
    voice_review: { paragraphs_with_notes: review.paragraphs_with_notes, results: review.results.filter(p => p.notes.length || p.decision !== "KEEP").map(({ text, ...p }) => ({ ...p, opening: text.slice(0, 80) })) },
    note: "Applied edits passed every integrity check. Failed edits kept the original. New claims, examples, citations and substantive changes wait for the author's approval (revision_approve). Undo with revision_rollback." };
}

export function audit(id) {
  const r = load(id);
  return { revision_id: r.revision_id, created: r.created, author_id: r.author_id, profile_version: r.profile_version, mode: r.mode, status: r.status, document: r.document,
    units: r.units.map(u => ({ unit: u.unit, original: u.quote, revised: u.replacement, reason: u.reason, kind: u.kind, origin: u.origin, verification: u.verification ? (u.verification.pass ? "passed" : "failed: " + u.verification.failures.map(f => f.type).join("; ")) : "not checked", approval: u.status === "proposal_pending" ? "pending" : u.approved ? `approved by ${u.approved.by}` : u.status === "applied" ? "not required" : u.status, status: u.status })),
    original_sha256: r.original_sha256, revised_sha256: r.revised_sha256, history: r.history };
}

/** Apply proposals the author approved (by unit number). Integrity failures can never be approved. */
export function approve(id, { units = [], approver, reject = [] }) {
  if (!String(approver || "").trim()) throw new Error("Name the person who approves.");
  const r = load(id); if (r.status === "rolled back") throw new Error("This revision was rolled back.");
  const done = [];
  for (const n of units) {
    const u = r.units.find(x => x.unit === n); if (!u || u.status !== "proposal_pending") { done.push({ unit: n, status: "not a pending proposal" }); continue; }
    const c = r.revised.split(u.quote).length - 1; if (c !== 1) { done.push({ unit: n, status: "quote no longer found once in the revised text" }); continue; }
    const i = r.revised.indexOf(u.quote); r.revised = r.revised.slice(0, i) + u.replacement + r.revised.slice(i + u.quote.length); u.at = i;
    u.status = "applied"; u.approved = { by: approver.trim(), at: now() }; done.push({ unit: n, status: "applied" });
  }
  for (const n of reject) { const u = r.units.find(x => x.unit === n); if (u?.status === "proposal_pending") { u.status = "rejected"; u.rejected = { by: approver.trim(), at: now() }; done.push({ unit: n, status: "rejected" }); } }
  r.revised_sha256 = sha(r.revised); r.status = r.units.some(u => u.status === "proposal_pending") ? "approval pending" : "complete";
  r.history.push({ at: now(), action: "approve", by: approver.trim(), units, reject }); save(r);
  return { revision_id: id, results: done, revised_text: r.revised, status: r.status };
}

/** Undo a whole revision (returns the original text) or only some applied units. */
export function rollback(id, { units } = {}) {
  const r = load(id);
  if (!units || !units.length) { r.status = "rolled back"; r.history.push({ at: now(), action: "rollback" }); save(r); return { revision_id: id, status: "rolled back", text: r.original, original_sha256: r.original_sha256, check: sha(r.original) === r.original_sha256 }; }
  const done = [];
  for (const n of units) {
    const u = r.units.find(x => x.unit === n); if (!u || u.status !== "applied") { done.push({ unit: n, status: "not applied" }); continue; }
    const c = u.replacement ? r.revised.split(u.replacement).length - 1 : 0;
    if (c !== 1) { done.push({ unit: n, status: "cannot locate the revised passage once; roll back the whole revision" }); continue; }
    r.revised = r.revised.replace(u.replacement, () => u.quote); u.status = "rolled_back"; done.push({ unit: n, status: "rolled back" });
  }
  r.revised_sha256 = sha(r.revised); r.history.push({ at: now(), action: "rollback units", units }); save(r);
  return { revision_id: id, results: done, text: r.revised };
}
export default { revise, audit, approve, rollback, load, MODES };
