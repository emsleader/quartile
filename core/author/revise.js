// Personalised Academic Revision Engine (Module 8), Independent Editorial Review (Module 10), approvals (§19),
// provenance (Module 11) and audit/rollback (Module 12).
//
// Plan / apply (REV-02, MCP-03). `plan` splits the manuscript into passages with SHA-256 checksums, builds the
// KnowledgeMap, runs argument consistency and redundancy, gives each passage one decision (KEEP, CLEAN,
// RECONSTRUCT, REVIEW, LOCK) citing its finding ids (DIA-03), and proposes Quartile's own routine copyedits.
// `apply` accepts a candidate for a passage only with the matching source checksum. Candidates come from the author,
// a client assistant or a configured local model (ARC-04); Quartile writes no prose. Every candidate passes the
// Integrity Gate; RECONSTRUCT and REVIEW candidates also need an independent review by someone who did not produce
// them (IER-01); substantive changes need the author's approval bound to the candidate checksum (APP-02/03).
// Autonomous mode accepts only routine CLEAN changes that pass every check (D8). The original is never modified;
// outputs are new files (REV-04). Detector scores play no part anywhere in this module (DET-00, ARC-06).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import S from "./store.js";
import C from "./context.js";
import GT from "./gate.js";
import KN from "./knowledge.js";
import CO from "./consistency.js";
import RD from "./redundancy.js";
import R from "./review.js";
import PR from "../prose.js";
import T from "./tracked.js";
import DX from "../docx/edit.js";
import A, { QError } from "./auth.js";

export const MODES = ["diagnostic", "assisted", "copyedit", "autonomous", "full_manuscript"];
export const CONTRIBUTORS = ["author", "human_editor", "assistant", "local_model", "quartile"];
const PKG = JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
const sha = t => crypto.createHash("sha256").update(t).digest("hex");
const now = () => new Date().toISOString(), today = () => now().slice(0, 10);
const rdir = () => path.join(S.authorDir(), "revisions");
const rfile = id => { if (!/^rev-[0-9a-z-]+$/.test(id || "")) throw new QError("E_SCHEMA", "Bad revision_id."); return path.join(rdir(), id + ".json"); };
const save = rec => { S.writeJson(rfile(rec.revision_id), rec); return rec; };
export const load = id => { if (!fs.existsSync(rfile(id))) throw new QError("E_NOT_FOUND", "No revision " + id); const r = JSON.parse(fs.readFileSync(rfile(id), "utf8")); if (r.author_id !== S.resolveId()) throw new QError("E_CROSS_AUTHOR", "Revision of another author."); return r; };
const DISCLOSURE = /^(?:\d+(?:\.\d+)*\.?\s+)?(funding|financial support|conflicts? of interest|competing interests?|declarations?|ethic(s|al)( approval| statement)?|informed consent|data availability|acknowledge?ments?|author contributions?|use of (generative )?ai|generative ai|ai (use|disclosure))\b/i;
const PROV = { author: "author-approved revision", human_editor: "human editorial revision", assistant: "AI-assisted editorial revision", local_model: "AI-assisted editorial revision", quartile: "automated rule-based copyedit (Quartile)" };
const SUBSTANTIVE = ["substantive", "new_claim", "new_example", "new_citation", "structure"];
const US_UK = { analyze: "analyse", analyzed: "analysed", analyzes: "analyses", analyzing: "analysing", organize: "organise", organized: "organised", organization: "organisation", organizations: "organisations", organizational: "organisational", synthesize: "synthesise", synthesized: "synthesised", summarize: "summarise", summarized: "summarised", characterize: "characterise", characterized: "characterised", categorize: "categorise", categorized: "categorised", prioritize: "prioritise", prioritized: "prioritised", emphasize: "emphasise", emphasized: "emphasised", recognize: "recognise", recognized: "recognised", behavior: "behaviour", behaviors: "behaviours", behavioral: "behavioural", modeling: "modelling", modeled: "modelled", labeled: "labelled", labeling: "labelling", favorable: "favourable", center: "centre", program: "programme", programs: "programmes", license: "licence", defense: "defence", catalog: "catalogue" };
const caseLike = (src, w) => src[0] === src[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w;

function splitPassages(text) {
  const out = []; const re = /\n\s*\n/g; let last = 0, m;
  const push = (a, b) => { const raw = text.slice(a, b), lead = raw.length - raw.trimStart().length, t = raw.trim(); if (t) out.push({ start: a + lead, end: a + lead + t.length, text: t }); };
  while ((m = re.exec(text))) { push(last, m.index); last = m.index + m[0].length; } push(last, text.length);
  return out;
}
function quartileCopyedit(p, ctx) {
  const sp = ctx.effective_rules.find(r => r.key === "spelling"), uk = !!sp && (sp.check?.variant ? sp.check.variant === "british" : /\b(UK|British) spelling\b/i.test(sp.value) && !/\b(US|American) spelling\b/i.test(sp.value));
  let t = p; const reasons = [];
  for (const r of PR.lint(t).replacements || []) if (t.includes(r.quote)) { t = t.replace(r.quote, () => r.replacement); reasons.push("wordy phrase with a fixed plain form (prose_check)"); }
  if (uk && !/https?:|doi:|[“"][^”"]{3,}[”"]/i.test(t)) { const u = t.split(/(\([^()]*\b(?:19|20)\d{2}[a-z]?[^()]*\))/).map((part, i) => i % 2 ? part : part.replace(/\b[A-Za-z]+\b/g, w => US_UK[w.toLowerCase()] ? caseLike(w, US_UK[w.toLowerCase()]) : w)).join(""); if (u !== t) { t = u; reasons.push(`UK spelling (${sp.level} rule)`); } }
  return t !== p ? { candidate: t, reason: [...new Set(reasons)].join("; ") } : null;
}

/** Plan: passages with checksums and decisions, findings, KnowledgeMap and routine copyedits. */
export async function plan(a) {
  const mode = a.mode || "diagnostic"; if (!MODES.includes(mode)) throw new QError("E_SCHEMA", "mode: " + MODES.join(", "));
  let text = a.text, source = { kind: "text", name: a.document || "text", sha256: null }, srcBuf = null;
  if (!text && a.path) {
    const p = A.allowedFile(a.path);
    if (/\.docx$/i.test(p)) { srcBuf = fs.readFileSync(p); const imp = await T.parseTracked(srcBuf); text = imp.paragraphs.map(x => x.revised.trim()).filter(Boolean).join("\n\n"); source = { kind: "docx", name: path.basename(p), sha256: sha(srcBuf) }; }
    else { text = fs.readFileSync(p, "utf8"); source = { kind: "text", name: path.basename(p), sha256: sha(text) }; }
  }
  if (!text || !String(text).trim()) throw new QError("E_SCHEMA", "Give text or path.");
  text = String(text); source.sha256 ||= sha(text);
  let bound = null; try { bound = A.current(); } catch (e) { if (e.code !== "E_NO_PROFILE") throw e; }
  const ctx = bound ? C.select({ task: mode === "copyedit" ? "copyedit" : "revise", genre: a.genre || "academic", language: a.language || "en", paper_id: a.paper_id, instructions: a.instructions, journal_rules: a.journal_rules }) : { author_id: null, profile_version: null, effective_rules: [], protected_terms: [], note: "No approved profile: continuing without personal assumptions (ACT-11)." };
  const km = KN.extract(text, { paper_id: a.paper_id || null, file: source.name });
  let kmUsed = km;
  if (bound && a.paper_id) { try { const prev = KN.load(a.paper_id); kmUsed = prev.text_sha256 === km.text_sha256 ? prev : KN.save(km, "planned revision"); } catch (e) { if (e.code === "E_NOT_FOUND") kmUsed = KN.save(km, "planned revision"); else throw e; } }
  const cons = CO.check(text, { knowledge_map: kmUsed }), red = RD.detect(text);
  const vr = R.review({ text, genre: a.genre || "academic", language: a.language || "en", coauthored: a.coauthored, paper_id: a.paper_id, protected_terms: a.protected_terms, noProfile: !bound });
  const secOf = KN.sectionsOf(text);
  const passages = splitPassages(text).map((p, i) => {
    const section = secOf(p.start);
    const fIds = cons.findings.filter(f => f.passages.some(x => x.location.char_start >= p.start && x.location.char_end <= p.end)).map(f => f.finding_id);
    const rIds = red.findings.filter(f => !f.protected_reason && f.passages.some(x => x.text === p.text)).map(f => f.finding_id);
    const v = vr.results.find(x => x.text === p.text);
    const heading = p.text.split(/\s+/).length < 12 && !/[.;:]$/.test(p.text);
    const disclosure = DISCLOSURE.test(p.text) || DISCLOSURE.test(String(section)) || (i > 0 && DISCLOSURE.test(splitPassages(text)[i - 1].text) && splitPassages(text)[i - 1].text.split(/\s+/).length < 8);
    let decision = v?.decision || (heading ? "LOCK" : "KEEP"), reasons = [...(v?.decision_reasons || [])];
    if (heading) { decision = "LOCK"; reasons = ["heading"]; }
    if (disclosure) { decision = "LOCK"; reasons = ["disclosure, funding, ethics or conflict-of-interest statement (NG-04)"]; }
    const sev = cons.findings.filter(f => fIds.includes(f.finding_id));
    if (decision !== "LOCK" && sev.some(f => f.severity !== "minor")) { decision = "REVIEW"; reasons.push(...sev.map(f => `${f.finding_id}: ${f.type}`)); }
    else if (decision === "KEEP" && rIds.length) { decision = "RECONSTRUCT"; reasons.push(...rIds.map(r => `${r}: repeated content`)); }
    const km_ids = kmUsed.items.filter(it => it.source_location.char_start >= p.start && it.source_location.char_end <= p.end).map(it => it.item_id);
    return { passage_id: `p-${String(i + 1).padStart(4, "0")}`, index: i, section, start: p.start, end: p.end, text: p.text, current: p.text, sha256: sha(p.text), decision, decision_reasons: reasons, finding_ids: [...fIds, ...rIds], knowledge_item_ids: km_ids };
  });
  const rec = { revision_id: "rev-" + Date.now().toString(36) + "-" + crypto.randomBytes(3).toString("hex"), created: now(), author_id: ctx.author_id, paper_id: a.paper_id || null, software_version: PKG.version, profile_version: ctx.profile_version, previous_revision_id: a.previous_revision_id || null, mode, genre: a.genre || "academic", language: a.language || "en", coauthored: !!a.coauthored, unlock: !!a.unlock,
    source: { ...source, text_sha256: sha(text) }, original_text: text, passages, findings: { consistency: cons.findings, redundancy: red.findings }, knowledge_map: { paper_id: kmUsed.paper_id, version: kmUsed.version || null, items: kmUsed.items.length, approved: kmUsed.items.filter(i => i.review_status === "author_approved").length },
    rules_applied: ctx.effective_rules.filter(r => r.level !== "profile").map(r => `${r.level}: ${r.value}`), profile_rules: ctx.effective_rules.filter(r => r.level === "profile").length, units: [], status: "planned", history: [{ at: now(), action: "plan" }], activation: { profile_version: ctx.profile_version, note: ctx.note || "approved profile loaded" } };
  if (!bound) return { ...summary(rec), stored: false, note: "No author profile on this computer: findings only, nothing stored (ACT-11)." };
  if (srcBuf) S.writeJson(path.join(rdir(), rec.revision_id + ".src.json"), { sha256: source.sha256, base64: srcBuf.toString("base64") });
  if (mode !== "diagnostic") for (const p of rec.passages.filter(x => x.decision === "CLEAN")) { const ce = quartileCopyedit(p.text, ctx); if (ce) applyOne(rec, { passage_id: p.passage_id, source_sha256: p.sha256, candidate: ce.candidate, reason: ce.reason, kind: "copyedit", contributor: { type: "quartile", name: "Quartile copyedit rules" } }, ctx); }
  rec.status = statusOf(rec); save(rec);
  return summary(rec);
}

function contractFor(rec) { if (!rec.paper_id) return []; try { return KN.contract(KN.load(rec.paper_id)); } catch { return []; } }
function privateTokens() { try { return S.load().entries.filter(e => e.privacy_class !== "public").flatMap(e => (e.value.match(/[\w.+-]+@[\w-]+\.[\w.]+|\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b|\b\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)+/gu) || [])); } catch { return []; } }
function accept(rec, unit, how) { const p = rec.passages.find(x => x.passage_id === unit.passage_id); p.current = unit.candidate; unit.status = "accepted"; unit.accepted = { how, at: now() }; unit.provenance_class = PROV[unit.contributor.type]; return unit; }

function applyOne(rec, c, ctx) {
  const p = rec.passages.find(x => x.passage_id === c.passage_id); if (!p) throw new QError("E_NOT_FOUND", "No passage " + c.passage_id);
  if (!CONTRIBUTORS.includes(c.contributor?.type)) throw new QError("E_SCHEMA", "contributor.type: " + CONTRIBUTORS.join(", "));
  const unit = { unit_id: `u-${String(rec.units.length + 1).padStart(4, "0")}`, passage_id: p.passage_id, section: p.section, source_sha256: c.source_sha256, original: p.current, candidate: String(c.candidate), candidate_sha256: sha(String(c.candidate)), justification: c.reason || null, kind: c.kind || "clarity", contributor: c.contributor, tools_used: c.tools_used || (c.contributor.type === "quartile" ? ["Quartile copyedit rules"] : []), passage_decision: p.decision, knowledge_item_ids: p.knowledge_item_ids, finding_ids: p.finding_ids, profile_version: rec.profile_version, at: now(), status: null };
  rec.units.push(unit);
  if (c.source_sha256 !== sha(p.current)) { unit.status = "stale"; unit.why = "E_STALE_CHECKSUM: the passage changed since the candidate was made"; return unit; }
  const disclosure = p.decision_reasons.some(r => /NG-04/.test(r));
  if (p.decision === "LOCK" && (disclosure || !rec.unlock)) { unit.status = "locked"; unit.why = "LOCKED passage: " + p.decision_reasons.join("; "); return unit; }
  if (p.decision === "KEEP" && !c.override_keep) { unit.status = "refused_keep"; unit.why = "The paragraph is clear and scientifically appropriate (KEEP); it stays unchanged (DIA-02)."; return unit; }
  if (!unit.justification && unit.kind !== "copyedit") { unit.status = "refused"; unit.why = "Every substantive edit needs a justification."; return unit; }
  const g = GT.gate(p.current, unit.candidate, { protected_terms: [...(ctx.protected_terms || []), ...(c.protected_terms || [])], coauthored: rec.coauthored, private_tokens: privateTokens(), contract_items: contractFor(rec), translation_source: c.translation_source });
  unit.gate = { decision: g.decision, checks: g.checks };
  if (g.decision === "keep_original") { unit.status = "kept_original"; unit.why = g.failures.map(f => f.id + " " + f.check + (f.detail ? ` (${f.detail})` : "")).join("; "); return unit; }
  const avoid = (ctx.effective_rules || []).filter(r => r.check?.type === "avoid").find(r => new RegExp(r.check.pattern, "i").test(unit.candidate) && !new RegExp(r.check.pattern, "i").test(p.current));
  const substantive = SUBSTANTIVE.includes(unit.kind) || g.decision === "proposal" || p.decision === "REVIEW";
  if (["RECONSTRUCT", "REVIEW"].includes(p.decision) || g.decision === "review") { unit.status = "awaiting_review"; unit.why = "Independent review required (IER-01)."; return unit; }
  if (rec.mode === "autonomous" && p.decision === "CLEAN" && !substantive && !avoid && g.decision === "accept" && ["copyedit", "clarity"].includes(unit.kind)) return accept(rec, unit, "automatic: routine CLEAN change that passed every check (D8)");
  if (["copyedit", "full_manuscript", "autonomous"].includes(rec.mode) && unit.contributor.type === "quartile" && g.decision === "accept") return accept(rec, unit, "automatic: Quartile routine copyedit that passed every check");
  unit.status = "awaiting_author"; unit.why = substantive ? "Substantive change: the author's approval is required (§19)." : avoid ? `Introduces an avoided phrase (${avoid.value}).` : rec.mode === "assisted" ? "Assisted mode: every candidate is reviewed by the author." : "Waiting for the author.";
  return unit;
}

/** Apply candidates (and optionally reviews) to a planned revision. */
export function apply(revision_id, { candidates = [], reviews = [] } = {}) {
  const rec = load(revision_id); if (rec.status === "rolled back") throw new QError("E_SCHEMA", "This revision was rolled back.");
  if (rec.mode === "diagnostic" && candidates.length) throw new QError("E_SCHEMA", "Diagnostic mode returns findings only; plan again in assisted, autonomous or full_manuscript mode.");
  if (rec.mode === "copyedit" && candidates.some(c => c.contributor?.type !== "quartile")) throw new QError("E_SCHEMA", "Copyedit mode applies only Quartile's own routine changes; use assisted or autonomous mode for supplied candidates.");
  const ctx = C.select({ task: "revise", genre: rec.genre, language: rec.language, paper_id: rec.paper_id });
  const out = candidates.map(c => applyOne(rec, c, ctx)); for (const rv of reviews) recordReview(rec, rv);
  rec.status = statusOf(rec); rec.history.push({ at: now(), action: "apply", candidates: candidates.length, reviews: reviews.length }); save(rec);
  return { ...summary(rec), applied_now: out.map(u => ({ unit_id: u.unit_id, passage_id: u.passage_id, status: u.status, why: u.why || null, candidate_sha256: u.candidate_sha256 })) };
}

export const REVIEW_QUESTIONS = ["Is the meaning preserved?", "Is any claim stronger or weaker?", "Is any assumption now stated as fact?", "Is anything lost?", "Is it clearer?"];
/** IER-01: the reviewer receives the original, the candidate and the relevant KnowledgeMap items — never the generator's reasoning. */
export function reviewPacket(revision_id, unit_id) {
  const rec = load(revision_id), u = rec.units.find(x => x.unit_id === unit_id); if (!u) throw new QError("E_NOT_FOUND", "No unit " + unit_id);
  let items = []; try { items = KN.load(rec.paper_id).items.filter(i => u.knowledge_item_ids.includes(i.item_id)).map(({ item_id, class: cl, original_text, citations, numbers }) => ({ item_id, class: cl, original_text, citations, numbers })); } catch { /* no map */ }
  return { revision_id, unit_id, original: u.original, candidate: u.candidate, knowledge_items: items, questions: REVIEW_QUESTIONS };
}
function recordReview(rec, rv) {
  const u = rec.units.find(x => x.unit_id === rv.unit_id); if (!u) throw new QError("E_NOT_FOUND", "No unit " + rv.unit_id);
  if (u.status !== "awaiting_review") throw new QError("E_SCHEMA", `Unit ${u.unit_id} is ${u.status}, not awaiting review.`);
  const kinds = ["author", "human_editor", "configured_process"]; if (!kinds.includes(rv.reviewer_kind)) throw new QError("E_SCHEMA", "reviewer_kind: " + kinds.join(", "));
  if (!String(rv.reviewer || "").trim()) throw new QError("E_SCHEMA", "Name the reviewer.");
  if (rv.reviewer.trim() === String(u.contributor.name || "").trim()) throw new QError("E_REVIEW_REQUIRED", "A candidate cannot be reviewed by the person or process that produced it.");
  const ans = rv.answers || {}, need = ["meaning_preserved", "claim_strength_changed", "assumption_as_fact", "anything_lost", "clearer"];
  for (const k of need) if (typeof ans[k] !== "boolean") throw new QError("E_SCHEMA", "answers needs true/false for: " + need.join(", "));
  const objection = !ans.meaning_preserved || ans.claim_strength_changed || ans.assumption_as_fact || ans.anything_lost;
  u.review = { reviewer: rv.reviewer.trim(), reviewer_kind: rv.reviewer_kind, answers: ans, notes: rv.notes || null, at: now(), outcome: objection ? "objection" : "no objection", label: rv.reviewer_kind === "configured_process" ? "automated review (not independent human validation)" : "human review" };
  const p = rec.passages.find(x => x.passage_id === u.passage_id);
  if (objection) { u.status = "objection"; u.why = "The reviewer objected; the passage returns to REVIEW (IER-04)."; p.decision = "REVIEW"; return u; }
  const substantive = SUBSTANTIVE.includes(u.kind) || p.decision === "REVIEW" || u.gate?.decision === "proposal";
  if (rec.mode === "autonomous" && !substantive && p.decision === "RECONSTRUCT") return accept(rec, u, `automatic after independent review by ${u.review.reviewer} (${u.review.label})`);
  u.status = "awaiting_author"; u.why = "Reviewed; waiting for the author's approval."; return u;
}
export function review(revision_id, rv) { const rec = load(revision_id), u = recordReview(rec, rv); rec.status = statusOf(rec); rec.history.push({ at: now(), action: "review", unit: rv.unit_id }); save(rec); return { unit_id: u.unit_id, status: u.status, review: u.review }; }

/** Author approval bound to the candidate checksum (APP-02); stale approvals are rejected (APP-03). */
export function approve(revision_id, { unit_id, candidate_sha256, decision = "approve", approver }) {
  const rec = load(revision_id), u = rec.units.find(x => x.unit_id === unit_id); if (!u) throw new QError("E_NOT_FOUND", "No unit " + unit_id);
  if (!String(approver || "").trim()) throw new QError("E_APPROVAL_REQUIRED", "Name the author who decides.");
  if (u.status !== "awaiting_author") throw new QError("E_SCHEMA", `Unit ${unit_id} is ${u.status}; only units awaiting the author can be decided.`);
  if (candidate_sha256 !== u.candidate_sha256) throw new QError("E_STALE_CHECKSUM", "The approval does not match this candidate's checksum.");
  const p = rec.passages.find(x => x.passage_id === u.passage_id); if (sha(p.current) !== u.source_sha256) throw new QError("E_STALE_CHECKSUM", "The passage changed after the candidate was made; this approval is stale.");
  const record = `USER DECISION — ${today()} — ${approver.trim()}: ${decision} ${unit_id} (${u.kind})`;
  if (decision === "approve") { accept(rec, u, "author approval"); u.approval = { by: approver.trim(), at: now(), candidate_sha256, record }; }
  else { u.status = "rejected"; u.approval = { by: approver.trim(), at: now(), candidate_sha256, record }; }
  rec.status = statusOf(rec); rec.history.push({ at: now(), action: decision, unit: unit_id, by: approver.trim() }); save(rec);
  return { unit_id, status: u.status, record };
}

/** Exact rollback (AUD-02): one unit (only if its text is still in place) or the whole revision. */
export function rollback(revision_id, { unit_id } = {}) {
  const rec = load(revision_id);
  if (!unit_id) { for (const p of rec.passages) p.current = p.text; rec.units.filter(u => u.status === "accepted").forEach(u => { u.status = "rolled_back"; }); rec.status = "rolled back"; rec.history.push({ at: now(), action: "rollback" }); save(rec); const t = textOf(rec); return { revision_id, status: "rolled back", text: t, exact: sha(t) === rec.source.text_sha256 }; }
  const u = rec.units.find(x => x.unit_id === unit_id); if (!u || u.status !== "accepted") throw new QError("E_SCHEMA", "Only an accepted unit can be rolled back.");
  const p = rec.passages.find(x => x.passage_id === u.passage_id); if (p.current !== u.candidate) throw new QError("E_STALE_CHECKSUM", "A later change was made to this passage; roll that back first.");
  p.current = u.original; u.status = "rolled_back"; rec.status = statusOf(rec); rec.history.push({ at: now(), action: "rollback unit", unit: unit_id }); save(rec);
  return { revision_id, unit_id, status: "rolled_back", passage: p.current };
}

function textOf(rec) { let t = rec.original_text; for (const p of [...rec.passages].sort((a, b) => b.start - a.start)) if (p.current !== p.text) t = t.slice(0, p.start) + p.current + t.slice(p.end); return t; }
function statusOf(rec) { const s = rec.units.map(u => u.status); return s.includes("awaiting_review") ? "review pending" : s.includes("awaiting_author") ? "approval pending" : "complete"; }

/** New output files only (REV-04): clean text, or for a .docx source a format-preserving copy, optionally tracked. */
export async function exportRevision(revision_id, { out_dir, format = "auto", tracked = false } = {}) {
  const rec = load(revision_id), text = textOf(rec), accepted = rec.units.filter(u => u.status === "accepted");
  if (!out_dir) return { revision_id, text, accepted: accepted.length };
  const base = rec.source.name.replace(/\.(docx|md|txt)$/i, ""); fs.mkdirSync(out_dir, { recursive: true });
  if ((format === "auto" && rec.source.kind === "docx") || format === "docx") {
    const src = JSON.parse(fs.readFileSync(path.join(rdir(), rec.revision_id + ".src.json"), "utf8")), buf = Buffer.from(src.base64, "base64");
    if (sha(buf) !== src.sha256) throw new QError("E_SCHEMA", "The stored copy of the original does not match its checksum.");
    const reps = rec.passages.filter(p => p.current !== p.text).map(p => ({ original: p.text, replacement: p.current, contributor: accepted.filter(u => u.passage_id === p.passage_id).pop()?.contributor?.name || "editor" }));
    const r = await DX.applyToDocx(buf, reps, { tracked }), file = path.join(out_dir, `${base}.quartile-${tracked ? "tracked" : "clean"}.docx`);
    if (fs.existsSync(file)) throw new QError("E_EXISTS", "Output file exists: " + file + ". Choose another folder.");
    fs.writeFileSync(file, r.buffer); return { revision_id, file, applied: r.applied.length, not_matched: r.not_found, note: "Written at XML level into a copy; file properties unchanged. Save the final version yourself in Word after your own review." };
  }
  const file = path.join(out_dir, `${base}.quartile-clean.${/\.md$/i.test(rec.source.name) ? "md" : "txt"}`); if (fs.existsSync(file)) throw new QError("E_EXISTS", "Output file exists: " + file);
  fs.writeFileSync(file, text); return { revision_id, file, accepted: accepted.length };
}

/** §21 audit record per attempted edit. */
export function audit(revision_id) {
  const rec = load(revision_id);
  return { revision_id, author_id: rec.author_id, paper_id: rec.paper_id, software_version: rec.software_version, previous_revision_id: rec.previous_revision_id, profile_version: rec.profile_version, mode: rec.mode, status: rec.status, source: rec.source, rules_applied: rec.rules_applied,
    passages: rec.passages.map(p => ({ passage_id: p.passage_id, section: p.section, decision: p.decision, decision_reasons: p.decision_reasons, finding_ids: p.finding_ids, sha256: p.sha256, changed: p.current !== p.text })),
    units: rec.units.map(u => ({ unit_id: u.unit_id, passage_id: u.passage_id, original: u.original, candidate: u.candidate, accepted_passage: u.status === "accepted" ? u.candidate : null, justification: u.justification, original_sha256: u.source_sha256, candidate_sha256: u.candidate_sha256, kind: u.kind, actual_contributor: u.contributor, tools_used: u.tools_used, knowledge_item_ids: u.knowledge_item_ids, finding_ids: u.finding_ids, integrity: u.gate || null, independent_review: u.review || null, approval: u.approval || null, status: u.status, why: u.why || null, provenance: u.provenance_class || null, timestamp: u.at, profile_version: u.profile_version })),
    findings: rec.findings, history: rec.history };
}

export const PROVENANCE_CLASSES = ["verified original author text", "co-authored text", "translated author text", "human editorial revision", "AI-assisted editorial revision", "generated candidate text", "author-approved revision", "automated rule-based copyedit (Quartile)", "unknown provenance"];
/** PROV-01/02/05: provenance per passage and the editorial-assistance report, built from the audit only. */
export function provenance(revision_id, { source_provenance = "unknown provenance" } = {}) {
  const rec = load(revision_id); if (!PROVENANCE_CLASSES.includes(source_provenance)) throw new QError("E_SCHEMA", "source_provenance: " + PROVENANCE_CLASSES.join(", "));
  const passages = rec.passages.map(p => {
    const acc = rec.units.filter(u => u.passage_id === p.passage_id && u.status === "accepted"), last = acc[acc.length - 1];
    return { passage_id: p.passage_id, original_source: rec.source.name, original_checksum: p.sha256, revision_checksum: sha(p.current), authorship_status: last ? last.provenance_class : source_provenance, actual_contributor: last ? last.contributor : null, tools_used: last ? last.tools_used : [], type_of_assistance: last ? last.kind : null, revision_date: last ? last.accepted.at : null, author_approval: last?.approval?.record || null, profile_version: rec.profile_version, previous_revision_id: rec.previous_revision_id };
  });
  const counts = {}; passages.forEach(p => counts[p.authorship_status] = (counts[p.authorship_status] || 0) + 1);
  const acc = rec.units.filter(u => u.status === "accepted"), assisted = acc.filter(u => ["assistant", "local_model"].includes(u.contributor.type));
  return { revision_id, passages, counts, assistance_report: { accepted_changes: acc.length, ai_assisted_changes: assisted.length, human_editor_changes: acc.filter(u => u.contributor.type === "human_editor").length, rule_based_changes: acc.filter(u => u.contributor.type === "quartile").length, author_changes: acc.filter(u => u.contributor.type === "author").length, contributors: [...new Set(acc.map(u => `${u.contributor.type}: ${u.contributor.name || "unnamed"}`))], kinds_of_ai_assistance: [...new Set(assisted.map(u => u.kind))] },
    note: "Built from the audit record only; it lists every accepted change and never understates recorded assistance. Approval does not turn generated or AI-assisted text into original author text (PROV-03). The author decides the wording of any disclosure (PROV-05)." };
}

function summary(rec) {
  const by = {}; rec.passages.forEach(p => by[p.decision] = (by[p.decision] || 0) + 1); const st = {}; rec.units.forEach(u => st[u.status] = (st[u.status] || 0) + 1);
  return { revision_id: rec.revision_id, mode: rec.mode, status: rec.status, profile_version: rec.profile_version, source: { name: rec.source.name, kind: rec.source.kind, sha256: rec.source.sha256 },
    passages: rec.passages.map(p => ({ passage_id: p.passage_id, sha256: sha(p.current), original_sha256: p.sha256, section: p.section, decision: p.decision, reasons: p.decision_reasons, finding_ids: p.finding_ids, opening: p.current.slice(0, 80) })),
    decisions: by, units: st, findings: { consistency: rec.findings.consistency.length, redundancy: rec.findings.redundancy.length }, knowledge_map: rec.knowledge_map, activation: rec.activation,
    pending: rec.units.filter(u => ["awaiting_author", "awaiting_review", "objection"].includes(u.status)).map(u => ({ unit_id: u.unit_id, passage_id: u.passage_id, status: u.status, kind: u.kind, candidate_sha256: u.candidate_sha256, why: u.why })),
    note: "Clear paragraphs stay unchanged. Candidates are applied only after every check; substantive changes wait for the author. The original file is never modified." };
}
export const current = revision_id => textOf(load(revision_id));
export default { plan, apply, review, reviewPacket, approve, rollback, exportRevision, audit, provenance, load, current, MODES, REVIEW_QUESTIONS, PROVENANCE_CLASSES };
