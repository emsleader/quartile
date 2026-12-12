// LIB-11: screening workspace for systematic reviews, on top of the LIB-10 screening table.
// What it adds: a project per review with the protocol's exclusion codes and their order, reviewers with their own
// access tokens, blind mode, an audit log of every change, seeded calibration and verification samples,
// conflict lists and consensus decisions, keyword highlighting and rule-based suggestions, and an Excel export.
//
// Rule-based suggestions ("auto-selection") follow the owner's governance rules:
//   - Suggestions are stored apart from decisions and are never counted as a reviewer's decision.
//   - Only OBJECTIVE rules (document type, language, retraction) can be turned into decisions, in one batch, and
//     only when a named human reviewer confirms the batch (confirm: true). The decision is then recorded under that
//     reviewer's name, with the rule id in the note and in the audit log.
//   - JUDGEMENT rules (population, operational dependence, financial materiality, concept) only suggest. A record
//     that cannot be judged from the abstract is suggested "maybe" (go to full text), never "exclude".
//   - Suggestions can be hidden per reviewer, so an independent second reviewer screens without them.
// Agreement statistics (Cohen's kappa) are still computed in R (scripts/screening-agreement.R), not here.
import crypto from "node:crypto";
import { now } from "./normalize.js";
import { recordDecision, finalDecisions, STAGES, DECISIONS, CONSENSUS } from "./screening.js";

export const WS_SCHEMA = `
CREATE TABLE IF NOT EXISTS screening_projects (review TEXT PRIMARY KEY, config TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS screening_reviewers (review TEXT, reviewer TEXT, role TEXT, token_hash TEXT, show_suggestions INTEGER, created_at TEXT, PRIMARY KEY (review, reviewer));
CREATE TABLE IF NOT EXISTS screening_notes (item_id TEXT, review TEXT, stage TEXT, reviewer TEXT, note TEXT, PRIMARY KEY (item_id, review, stage, reviewer));
CREATE TABLE IF NOT EXISTS screening_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, review TEXT, item_id TEXT, stage TEXT, reviewer TEXT, action TEXT, before TEXT, after TEXT);
CREATE TABLE IF NOT EXISTS screening_suggestions (item_id TEXT, review TEXT, stage TEXT, suggestion TEXT, code TEXT, rule TEXT, kind TEXT, score REAL, evidence TEXT, created_at TEXT, PRIMARY KEY (item_id, review, stage));
CREATE TABLE IF NOT EXISTS screening_samples (review TEXT, name TEXT, item_id TEXT, seed INTEGER, created_at TEXT, PRIMARY KEY (review, name, item_id));
CREATE INDEX IF NOT EXISTS screening_audit_review ON screening_audit(review);
`;

// ---------------------------------------------------------------------------------------------------------------
// Presets. "slr2" is the registered SLR2 protocol (10.5281/zenodo.24042293) with Amendment 1 (10.5281/zenodo.24227283).
// Terms are regular-expression fragments matched case-insensitively on title + abstract + keywords.
// ---------------------------------------------------------------------------------------------------------------
export const PRESETS = {
  slr2: {
    title: "SLR2 — Financing decisions in equipment- and high-cost-system-dependent service SMEs",
    protocol: "10.5281/zenodo.24042293; Amendment 1: 10.5281/zenodo.24227283",
    blind: true,
    codes: [
      { code: "D", label: "Duplicate", step: "source" },
      { code: "V2", label: "Venue not verifiable / not indexed", step: "source" },
      { code: "V3", label: "Conference paper", step: "source" },
      { code: "V4", label: "Working paper / preprint without indexed published version", step: "source" },
      { code: "V6", label: "Slides, abstract only, editorial, commentary", step: "source" },
      { code: "R1", label: "Retracted", step: "source" },
      { code: "L1", label: "Not in English", step: "language" },
      { code: "P1", label: "Not an SME / no small-firm subgroup / not a service SME (Amendment 1)", step: "population" },
      { code: "S1", label: "Gate 1 not met: no operational dependence", step: "gate1" },
      { code: "S2", label: "Gate 2 not met: no financial materiality", step: "gate2" },
      { code: "F1", label: "No financing, investment or contractual decision", step: "concept" },
      { code: "E1", label: "Evidence type outside protocol", step: "evidence" },
      { code: "PV", label: "Replaced by published version", step: "source" },
    ],
    order: ["source", "language", "population", "gate1", "gate2", "concept", "evidence"],
    highlight: {
      include: ["SMEs?", "small and medium", "small (?:business|firm|enterprise)s?", "micro[- ]?(?:firm|enterprise)s?", "independent practice", "leas(?:e|es|ing)", "hire purchase", "equipment", "machinery", "device", "loan", "credit", "financ\\w*", "investment", "clinic", "dental", "fitness", "gym", "beauty", "salon", "spa", "wellness", "hotel", "restaurant", "transport", "logistics", "repair", "rental", "veterinar\\w*", "physiotherap\\w*", "laborator\\w*"],
      exclude: ["manufactur\\w*", "factory", "agricultur\\w*", "farm\\w*", "mining", "construction (?:firm|company|sector)", "large firms?", "listed (?:firm|compan)\\w*", "multinational\\w*", "household\\w*", "consumer credit", "student"],
    },
    rules: [
      // objective (can be confirmed as decisions in one batch by a named reviewer)
      { id: "OBJ-RETRACTED", kind: "objective", code: "R1", test: { tag: "retracted" } },
      { id: "OBJ-CONFERENCE", kind: "objective", code: "V3", test: { type: ["paper-conference"] } },
      { id: "OBJ-PREPRINT", kind: "objective", code: "V4", test: { type: ["report", "manuscript", "thesis", "preprint"] } },
      { id: "OBJ-EDITORIAL", kind: "objective", code: "V6", test: { title: ["^(?:editorial|erratum|corrigendum|correction|book review|introduction to the special issue)\\b"] } },
      { id: "OBJ-LANGUAGE", kind: "objective", code: "L1", test: { language_not: ["en", "eng", "english"] } },
      // judgement (suggestion only)
      { id: "JDG-POPULATION", kind: "judgement", code: "P1", step: "population",
        signal: ["SMEs?\\b", "small and medium", "small (?:business|firm|enterprise)s?", "micro[- ]?(?:firm|enterprise|business)\\w*", "independent (?:practice|practitioner)s?", "family (?:firm|business)\\w*", "start-?ups?", "owner-managed", "sole proprietor\\w*", "small (?:clinic|practice|hotel|operator)s?"],
        against: ["large firms?", "listed (?:firm|compan)\\w*", "multinational\\w*", "S&P 500", "Fortune 500"] },
      { id: "JDG-SERVICE", kind: "judgement", code: "P1", step: "population",
        signal: ["servic\\w*", "clinic\\w*", "dental", "dentist\\w*", "hospital\\w*", "health ?care", "physiotherap\\w*", "veterinar\\w*", "laborator\\w*", "imaging", "radiolog\\w*", "fitness", "gym\\w*", "beauty", "salon\\w*", "spa\\b", "wellness", "hotel\\w*", "hospitality", "touris\\w*", "restaurant\\w*", "food service", "transport\\w*", "logistic\\w*", "truck\\w*", "taxi\\w*", "retail\\w*", "repair\\w*", "rental", "laundr\\w*", "ski(?:ing)? (?:resort|lift)\\w*", "information and communication", "professional services", "personal services"],
        against: ["manufactur\\w*", "factory", "factories", "agricultur\\w*", "farm\\w*", "mining", "construction (?:firm|company|sector|industry)"] },
      { id: "JDG-GATE1", kind: "judgement", code: "S1", step: "gate1",
        signal: ["equipment", "machinery", "machine\\w*", "device\\w*", "technolog\\w*", "system\\w*", "vehicle\\w*", "fleet\\w*", "asset\\w*", "scanner\\w*", "MRI", "laser\\w*", "chair\\w*", "infrastructure", "capital goods"] },
      { id: "JDG-GATE2", kind: "judgement", code: "S2", step: "gate2",
        signal: ["cost\\w*", "expensive", "capital[- ]intensive", "investment\\w*", "price\\w*", "capital expenditure", "capex", "sunk", "affordab\\w*", "high[- ]cost"] },
      { id: "JDG-CONCEPT", kind: "judgement", code: "F1", step: "concept",
        signal: ["leas(?:e|es|ing)", "hire purchase", "loan\\w*", "credit", "financ\\w*", "debt", "equity", "investment decision\\w*", "capital structure", "ownership", "contract\\w*", "rent(?:al|ing)", "vendor finance", "trade credit", "subsid\\w*", "grant\\w*", "guarantee\\w*", "funding"] },
    ],
    // decision logic for judgement rules (conservative; see header):
    // - an explicit "against" match with no signal in the same step  -> suggest exclude with that code
    // - no financing term at all (JDG-CONCEPT)                        -> suggest exclude F1
    // - population or gates not visible in the abstract               -> suggest maybe (full text)
    // - all steps signalled                                           -> suggest include
  },
};

// ---------------------------------------------------------------------------------------------------------------
const hash = s => crypto.createHash("sha256").update(String(s)).digest("hex");
const j = v => JSON.stringify(v ?? null);
const audit = (lib, raw, e) => (raw || lib.h).run("INSERT INTO screening_audit (at, review, item_id, stage, reviewer, action, before, after) VALUES (?,?,?,?,?,?,?,?)",
  [now(), e.review, e.item_id || null, e.stage || null, e.reviewer || null, e.action, j(e.before), j(e.after)]);

export async function ensureWorkspace(lib) { lib.h.ensure(WS_SCHEMA); return lib; }

export function getProject(lib, review) {
  const r = lib.h.get("SELECT * FROM screening_projects WHERE review = ?", [review]);
  if (!r) throw new Error(`No screening project "${review}". Create it with screening_project action create.`);
  return { review, ...JSON.parse(r.config), created_at: r.created_at, updated_at: r.updated_at };
}

export function createProject(lib, { review, preset = "slr2", collection, config = {}, owner }) {
  if (!review) throw new Error("review is required");
  if (lib.h.get("SELECT review FROM screening_projects WHERE review = ?", [review])) throw new Error(`Project "${review}" already exists.`);
  const base = preset ? PRESETS[preset] : { codes: [], order: [], rules: [], highlight: { include: [], exclude: [] }, blind: true };
  if (!base) throw new Error("Unknown preset: " + preset + ". Available: " + Object.keys(PRESETS).join(", "));
  const cfg = { ...structuredClone(base), ...config, collection: collection || review, preset: preset || null };
  validateConfig(cfg);
  const t = now();
  lib.h.run("INSERT INTO screening_projects (review, config, created_at, updated_at) VALUES (?,?,?,?)", [review, JSON.stringify(cfg), t, t]);
  audit(lib, null, { review, action: "project_created", after: { preset, collection: cfg.collection, owner: owner || null } });
  return { review, items: lib.idsIn(cfg.collection).length, ...summary(cfg) };
}

export function configureProject(lib, review, patch) {
  const p = getProject(lib, review); const { created_at, updated_at, review: _r, ...cfg } = p;
  const next = { ...cfg, ...patch }; validateConfig(next);
  lib.h.run("UPDATE screening_projects SET config = ?, updated_at = ? WHERE review = ?", [JSON.stringify(next), now(), review]);
  audit(lib, null, { review, action: "project_configured", before: pick(cfg, Object.keys(patch)), after: patch });
  return summary(next);
}
const pick = (o, ks) => Object.fromEntries(ks.map(k => [k, o[k]]));
const summary = c => ({ title: c.title, protocol: c.protocol, collection: c.collection, blind: !!c.blind, codes: c.codes.map(x => x.code), order: c.order, rules: c.rules.map(r => r.id) });

function validateConfig(c) {
  if (!Array.isArray(c.codes)) throw new Error("config.codes must be a list");
  const seen = new Set();
  for (const x of c.codes) { if (!x.code || seen.has(x.code)) throw new Error("Each code needs a unique code: " + j(x)); seen.add(x.code); if (x.step && c.order.length && !c.order.includes(x.step)) throw new Error(`Code ${x.code}: step ${x.step} is not in order`); }
  for (const r of c.rules || []) {
    if (!r.id || !["objective", "judgement"].includes(r.kind)) throw new Error("Each rule needs an id and kind objective|judgement: " + j(r));
    if (r.code && !seen.has(r.code)) throw new Error(`Rule ${r.id} uses unknown code ${r.code}`);
    for (const t of [...(r.signal || []), ...(r.against || []), ...(r.test?.title || [])]) new RegExp(t, "i");
  }
}

// ---------- reviewers and tokens ----------
export function addReviewer(lib, { review, reviewer, role = "reviewer", show_suggestions }) {
  getProject(lib, review);
  if (!reviewer || reviewer === CONSENSUS) throw new Error(`reviewer name is required and cannot be "${CONSENSUS}"`);
  if (!["owner", "reviewer", "adjudicator"].includes(role)) throw new Error("role must be owner, reviewer or adjudicator");
  const token = crypto.randomBytes(24).toString("base64url");
  const show = show_suggestions ?? (role === "owner");
  lib.h.run("INSERT OR REPLACE INTO screening_reviewers (review, reviewer, role, token_hash, show_suggestions, created_at) VALUES (?,?,?,?,?,?)", [review, reviewer, role, hash(token), show ? 1 : 0, now()]);
  audit(lib, null, { review, reviewer, action: "reviewer_added", after: { role, show_suggestions: show } });
  return { review, reviewer, role, show_suggestions: show, token, note: "The token is shown once. Give it only to this reviewer; it opens only this review." };
}
export function removeReviewer(lib, { review, reviewer }) {
  const n = lib.h.run("DELETE FROM screening_reviewers WHERE review = ? AND reviewer = ?", [review, reviewer]).changes;
  audit(lib, null, { review, reviewer, action: "reviewer_removed" });
  return { removed: n };
}
export const reviewers = (lib, review) => lib.h.all("SELECT reviewer, role, show_suggestions, created_at FROM screening_reviewers WHERE review = ? ORDER BY reviewer", [review]);
export function authenticate(lib, token) {
  if (!token) return null;
  const r = lib.h.get("SELECT review, reviewer, role, show_suggestions FROM screening_reviewers WHERE token_hash = ?", [hash(token)]);
  return r ? { ...r, show_suggestions: !!r.show_suggestions } : null;
}

// ---------- items, highlighting, queue ----------
const textOf = csl => [csl.title, csl.abstract, csl.keyword].filter(Boolean).join(" \n ");
const authorsOf = csl => (csl.author || []).map(a => a.literal || [a.family, a.given].filter(Boolean).join(", ")).join("; ");
const rx = list => list && list.length ? new RegExp("\\b(?:" + list.join("|") + ")", "gi") : null;

export function highlights(text, hl) {
  const out = [];
  for (const [kind, list] of [["include", hl?.include], ["exclude", hl?.exclude]]) {
    const r = rx(list); if (!r) continue;
    for (const m of String(text || "").matchAll(r)) out.push({ kind, start: m.index, end: m.index + m[0].length, term: m[0] });
  }
  return out.sort((a, b) => a.start - b.start);
}

export function itemView(lib, review, item_id, { reviewer, stage = "title_abstract", show_suggestions = false } = {}) {
  const p = getProject(lib, review); const it = lib.get(item_id);
  if (!it) throw new Error("Item not found: " + item_id);
  const c = it.csl;
  const own = reviewer ? lib.h.get("SELECT decision, reason AS code FROM screening WHERE item_id = ? AND review = ? AND stage = ? AND reviewer = ?", [item_id, review, stage, reviewer]) : null;
  const note = reviewer ? lib.h.get("SELECT note FROM screening_notes WHERE item_id = ? AND review = ? AND stage = ? AND reviewer = ?", [item_id, review, stage, reviewer]) : null;
  const view = {
    item_id, title: c.title || "", abstract: c.abstract || "", keywords: c.keyword || "", authors: authorsOf(c), year: it.year, venue: it.venue, type: it.type,
    doi: it.doi, link: it.doi ? "https://doi.org/" + it.doi : (c.URL || null), quartile: it.quartile, tags: it.tags,
    highlights: { title: highlights(c.title, p.highlight), abstract: highlights(c.abstract, p.highlight) },
    my_decision: own ? { ...own, note: note?.note || null } : null,
  };
  if (show_suggestions) view.suggestion = lib.h.get("SELECT suggestion, code, rule, kind, score, evidence FROM screening_suggestions WHERE item_id = ? AND review = ? AND stage = ?", [item_id, review, stage]) || null;
  if (view.suggestion?.evidence) view.suggestion.evidence = JSON.parse(view.suggestion.evidence);
  if (!p.blind) view.others = lib.h.all("SELECT reviewer, decision, reason AS code FROM screening WHERE item_id = ? AND review = ? AND stage = ? AND reviewer <> ?", [item_id, review, stage, reviewer || ""]);
  return view;
}

/** Items of the project for one reviewer: still to screen first, by suggestion score (if visible) or record order. */
export function queue(lib, review, { reviewer, stage = "title_abstract", sample, only = "todo", order = "default", limit = 50, offset = 0 } = {}) {
  const p = getProject(lib, review);
  let ids = sample ? lib.h.all("SELECT item_id FROM screening_samples WHERE review = ? AND name = ? ORDER BY item_id", [review, sample]).map(r => r.item_id) : lib.idsIn(p.collection);
  if (stage === "full_text") {
    const ta = new Map(finalDecisions(lib, review).filter(f => f.stage === "title_abstract").map(f => [f.item_id, f.decision]));
    ids = ids.filter(id => ["include", "maybe"].includes(ta.get(id)));
  }
  const done = new Set(lib.h.all("SELECT item_id FROM screening WHERE review = ? AND stage = ? AND reviewer = ?", [review, stage, reviewer || ""]).map(r => r.item_id));
  if (only === "todo") ids = ids.filter(id => !done.has(id)); else if (only === "done") ids = ids.filter(id => done.has(id));
  if (order === "score") {
    const sc = new Map(lib.h.all("SELECT item_id, score FROM screening_suggestions WHERE review = ? AND stage = ?", [review, stage]).map(r => [r.item_id, r.score]));
    ids = [...ids].sort((a, b) => (sc.get(b) ?? -1) - (sc.get(a) ?? -1) || a.localeCompare(b));
  }
  const total = (sample ? lib.h.all("SELECT item_id FROM screening_samples WHERE review = ? AND name = ?", [review, sample]).length : lib.idsIn(p.collection).length);
  return { review, stage, reviewer, remaining: ids.length, screened: done.size, total, items: ids.slice(offset, offset + limit) };
}

// ---------- decisions with protocol codes, order check, notes and audit ----------
export function decide(lib, { review, item_id, stage = "title_abstract", reviewer, decision, code = null, note = null, source = "manual" }) {
  const p = getProject(lib, review);
  if (!STAGES.includes(stage)) throw new Error("stage must be title_abstract or full_text");
  if (!DECISIONS.includes(decision)) throw new Error("decision must be include, exclude or maybe");
  if (!reviewer) throw new Error("reviewer is required");
  if (reviewer !== CONSENSUS && !lib.h.get("SELECT 1 AS ok FROM screening_reviewers WHERE review = ? AND reviewer = ?", [review, reviewer])) throw new Error(`Reviewer "${reviewer}" is not registered for ${review}. Add them with screening_project add_reviewer.`);
  const codes = new Map(p.codes.map(c => [c.code, c]));
  if (decision === "exclude") { if (!code) throw new Error("An exclusion needs one primary code: " + [...codes.keys()].join(", ")); if (!codes.has(code)) throw new Error("Unknown code " + code + ". Codes: " + [...codes.keys()].join(", ")); }
  else if (code) throw new Error("A code is given only with exclude.");
  if (!lib.idsIn(p.collection).includes(item_id)) throw new Error(`Item ${item_id} is not in the project collection "${p.collection}".`);
  const warnings = orderWarnings(lib, p, item_id, stage, code);
  const before = lib.h.get("SELECT decision, reason AS code FROM screening WHERE item_id = ? AND review = ? AND stage = ? AND reviewer = ?", [item_id, review, stage, reviewer]);
  const res = recordDecision(lib, { item_id, review, stage, decision, reason: code, reviewer });
  if (note) lib.h.run("INSERT OR REPLACE INTO screening_notes (item_id, review, stage, reviewer, note) VALUES (?,?,?,?,?)", [item_id, review, stage, reviewer, note]);
  audit(lib, null, { review, item_id, stage, reviewer, action: before ? "decision_changed" : "decision_recorded", before, after: { decision, code, note, source } });
  return { ...res, code, note, warnings };
}

/** Warn when the chosen code belongs to a later step than an objective rule that fires on the record. */
function orderWarnings(lib, p, item_id, stage, code) {
  if (!code || !p.order?.length) return [];
  const step = p.codes.find(c => c.code === code)?.step; if (!step) return [];
  const s = lib.h.get("SELECT code, rule, kind FROM screening_suggestions WHERE item_id = ? AND review = ? AND stage = ?", [item_id, p.review, stage]);
  if (!s || !s.code || s.code === code) return [];
  const sStep = p.codes.find(c => c.code === s.code)?.step;
  if (s.kind === "objective" && p.order.indexOf(sStep) < p.order.indexOf(step))
    return [`Order check: rule ${s.rule} suggests ${s.code} (${sStep}), which comes before ${code} (${step}) in the protocol order ${p.order.join(" → ")}. Check whether ${s.code} applies.`];
  return [];
}

// ---------- rule-based suggestions ----------
export function suggestOne(p, it) {
  const c = it.csl, text = textOf(c), ev = [];
  for (const r of (p.rules || []).filter(r => r.kind === "objective")) {
    const t = r.test || {}; let hit = null;
    if (t.tag && it.tags?.includes(t.tag)) hit = "tag " + t.tag;
    if (!hit && t.type && t.type.includes(it.type)) hit = "type " + it.type;
    if (!hit && t.title) for (const re of t.title) if (new RegExp(re, "i").test(c.title || "")) { hit = "title matches /" + re + "/"; break; }
    if (!hit && t.language_not && c.language && !t.language_not.includes(String(c.language).toLowerCase())) hit = "language " + c.language;
    if (hit) return { suggestion: "exclude", code: r.code, rule: r.id, kind: "objective", score: 0, evidence: [hit] };
  }
  const steps = {}; let firstAgainst = null;
  for (const r of (p.rules || []).filter(r => r.kind === "judgement")) {
    const sig = [...text.matchAll(rx(r.signal) || /$^/g)].map(m => m[0]);
    const ag = r.against ? [...text.matchAll(rx(r.against))].map(m => m[0]) : [];
    steps[r.id] = { rule: r, sig: [...new Set(sig.map(s => s.toLowerCase()))], ag: [...new Set(ag.map(s => s.toLowerCase()))] };
    ev.push(`${r.id}: ${sig.length ? "signal " + [...new Set(sig)].slice(0, 6).join(", ") : "no signal"}${ag.length ? "; against " + [...new Set(ag)].slice(0, 4).join(", ") : ""}`);
    if (!firstAgainst && ag.length && !sig.length) firstAgainst = r;
  }
  const js = Object.values(steps);
  const score = js.length ? Math.round(100 * js.filter(s => s.sig.length).length / js.length) / 100 : 0;
  if (firstAgainst) return { suggestion: "exclude", code: firstAgainst.code, rule: firstAgainst.id, kind: "judgement", score, evidence: ev };
  const concept = js.find(s => s.rule.step === "concept");
  if (concept && !concept.sig.length && (c.abstract || "").length > 200) return { suggestion: "exclude", code: concept.rule.code, rule: concept.rule.id, kind: "judgement", score, evidence: ev };
  if (js.length && js.every(s => s.sig.length)) return { suggestion: "include", code: null, rule: "all-steps-signalled", kind: "judgement", score, evidence: ev };
  return { suggestion: "maybe", code: null, rule: "not-judgeable-from-abstract", kind: "judgement", score, evidence: ev };
}

export function runSuggestions(lib, review, { stage = "title_abstract" } = {}) {
  const p = getProject(lib, review); const ids = lib.idsIn(p.collection); const tally = {};
  lib.h.tx(raw => {
    raw.run("DELETE FROM screening_suggestions WHERE review = ? AND stage = ?", [review, stage]);
    for (const id of ids) {
      const s = suggestOne(p, lib.get(id)); const k = s.suggestion + (s.code ? " " + s.code : ""); tally[k] = (tally[k] || 0) + 1;
      raw.run("INSERT INTO screening_suggestions (item_id, review, stage, suggestion, code, rule, kind, score, evidence, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
        [id, review, stage, s.suggestion, s.code, s.rule, s.kind, s.score, JSON.stringify(s.evidence), now()]);
    }
    audit(lib, raw, { review, stage, action: "suggestions_run", after: { items: ids.length, tally } });
  });
  return { review, stage, items: ids.length, suggestions: tally, note: "Suggestions are not decisions. Only objective-rule suggestions can be confirmed as decisions (screening_auto apply_objective, confirm: true, by a named reviewer)." };
}

export function listSuggestions(lib, review, { stage = "title_abstract", suggestion, rule, limit = 200 } = {}) {
  const rows = lib.h.all("SELECT * FROM screening_suggestions WHERE review = ? AND stage = ? ORDER BY score DESC, item_id", [review, stage])
    .filter(r => (!suggestion || r.suggestion === suggestion) && (!rule || r.rule === rule));
  return { total: rows.length, items: rows.slice(0, limit).map(r => ({ item_id: r.item_id, title: lib.get(r.item_id)?.csl.title, suggestion: r.suggestion, code: r.code, rule: r.rule, kind: r.kind, score: r.score, evidence: JSON.parse(r.evidence || "[]") })) };
}

/** Turn objective-rule suggestions into decisions of a named human reviewer. Preview unless confirm: true. */
/** The objective-rule exclusions a confirmation would record, item by item (what an approval binds to). */
export function objectiveTodo(lib, { review, reviewer, stage = "title_abstract", rules }) {
  const p = getProject(lib, review);
  const objective = new Set(p.rules.filter(r => r.kind === "objective").map(r => r.id));
  const wanted = rules?.length ? rules : [...objective];
  const bad = wanted.filter(r => !objective.has(r)); if (bad.length) throw new Error("Only objective rules can be applied as decisions. Not objective: " + bad.join(", "));
  const rows = lib.h.all("SELECT * FROM screening_suggestions WHERE review = ? AND stage = ? AND kind = 'objective'", [review, stage]).filter(r => wanted.includes(r.rule));
  const done = new Set(lib.h.all("SELECT item_id FROM screening WHERE review = ? AND stage = ? AND reviewer = ?", [review, stage, reviewer]).map(r => r.item_id));
  return rows.filter(r => !done.has(r.item_id)).map(r => ({ item_id: r.item_id, rule: r.rule, code: r.code })).sort((a, b) => a.item_id.localeCompare(b.item_id));
}
export function applyObjective(lib, { review, reviewer, stage = "title_abstract", rules, confirm = false }) {
  const p = getProject(lib, review);
  if (!reviewer || reviewer === CONSENSUS) throw new Error("A named human reviewer must confirm the batch.");
  const objective = new Set(p.rules.filter(r => r.kind === "objective").map(r => r.id));
  const wanted = rules?.length ? rules : [...objective];
  const bad = wanted.filter(r => !objective.has(r)); if (bad.length) throw new Error("Only objective rules can be applied as decisions. Not objective: " + bad.join(", "));
  const rows = lib.h.all("SELECT * FROM screening_suggestions WHERE review = ? AND stage = ? AND kind = 'objective'", [review, stage]).filter(r => wanted.includes(r.rule));
  const done = new Set(lib.h.all("SELECT item_id FROM screening WHERE review = ? AND stage = ? AND reviewer = ?", [review, stage, reviewer]).map(r => r.item_id));
  const todo = rows.filter(r => !done.has(r.item_id));
  if (!confirm) return { status: "preview", would_record: todo.length, already_decided_by_reviewer: rows.length - todo.length, by_rule: count(todo, "rule"), sample: todo.slice(0, 20).map(r => ({ item_id: r.item_id, title: lib.get(r.item_id)?.csl.title, code: r.code, rule: r.rule, evidence: JSON.parse(r.evidence) })), note: `Nothing changed. Check the list; call again with confirm: true to record these exclusions as ${reviewer}'s decisions.` };
  for (const r of todo) decide(lib, { review, item_id: r.item_id, stage, reviewer, decision: "exclude", code: r.code, note: `Rule-assisted (${r.rule}: ${JSON.parse(r.evidence).join("; ")}), confirmed by ${reviewer}`, source: "rule:" + r.rule });
  return { status: "recorded", recorded: todo.length, by_rule: count(todo, "rule"), reviewer };
}
const count = (rows, k) => rows.reduce((a, r) => (a[r[k]] = (a[r[k]] || 0) + 1, a), {});

// ---------- samples (calibration, verification) ----------
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function drawSample(lib, { review, name, n, percent, seed, stage, from, overwrite = false }) {
  const p = getProject(lib, review);
  if (!name) throw new Error("name is required (for example calibration or verification-10pct)");
  if (!Number.isInteger(seed)) throw new Error("seed (integer) is required so the sample can be reproduced");
  if (lib.h.get("SELECT 1 AS x FROM screening_samples WHERE review = ? AND name = ?", [review, name]) && !overwrite) throw new Error(`Sample ${name} exists. Use another name or overwrite: true.`);
  let pool = [...lib.idsIn(p.collection)].sort();
  if (from) { const fd = new Map(finalDecisions(lib, review).filter(f => f.stage === (stage || "title_abstract")).map(f => [f.item_id, f.decision])); pool = pool.filter(id => [].concat(from).includes(fd.get(id))); }
  const k = n ?? Math.ceil(pool.length * (percent || 0) / 100);
  if (!k || k > pool.length) throw new Error(`Sample size ${k} is not possible from ${pool.length} records.`);
  const rnd = mulberry32(seed); const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) { const jx = Math.floor(rnd() * (i + 1)); [a[i], a[jx]] = [a[jx], a[i]]; }
  const chosen = a.slice(0, k).sort();
  lib.h.tx(raw => {
    raw.run("DELETE FROM screening_samples WHERE review = ? AND name = ?", [review, name]);
    for (const id of chosen) raw.run("INSERT INTO screening_samples VALUES (?,?,?,?,?)", [review, name, id, seed, now()]);
    audit(lib, raw, { review, action: "sample_drawn", after: { name, n: k, pool: pool.length, seed, from: from || null, method: "mulberry32 Fisher-Yates over sorted item ids" } });
  });
  return { review, name, n: k, pool: pool.length, seed, items: chosen };
}

// ---------- conflicts and consensus ----------
export function conflicts(lib, review, { stage = "title_abstract", sample } = {}) {
  const inSample = sample ? new Set(lib.h.all("SELECT item_id FROM screening_samples WHERE review = ? AND name = ?", [review, sample]).map(r => r.item_id)) : null;
  const rows = lib.h.all("SELECT * FROM screening WHERE review = ? AND stage = ? ORDER BY item_id, reviewer", [review, stage]);
  const by = new Map(); for (const r of rows) { if (!by.has(r.item_id)) by.set(r.item_id, []); by.get(r.item_id).push(r); }
  const out = [];
  for (const [id, list] of by) {
    if (inSample && !inSample.has(id)) continue;
    if (list.some(r => r.reviewer === CONSENSUS)) continue;
    const people = list.filter(r => r.reviewer !== CONSENSUS); if (people.length < 2) continue;
    const keys = new Set(people.map(r => r.decision + "|" + (r.decision === "exclude" ? r.reason : "")));
    if (keys.size > 1) out.push({ item_id: id, title: lib.get(id)?.csl.title, decisions: people.map(r => ({ reviewer: r.reviewer, decision: r.decision, code: r.reason })), type: new Set(people.map(r => r.decision)).size > 1 ? "decision" : "code" });
  }
  return { review, stage, conflicts: out.length, items: out };
}
export function resolve(lib, { review, item_id, stage = "title_abstract", decision, code, note, resolved_by }) {
  if (!resolved_by) throw new Error("resolved_by (a human name) is required");
  return decide(lib, { review, item_id, stage, reviewer: CONSENSUS, decision, code, note: `Resolved by ${resolved_by}${note ? ": " + note : ""}`, source: "consensus" });
}

// ---------- blind mode, progress ----------
export function setBlind(lib, review, blind, by) { const r = configureProject(lib, review, { blind: !!blind }); audit(lib, null, { review, reviewer: by || null, action: blind ? "blinded" : "unblinded" }); return r; }
export function progress(lib, review, { stage = "title_abstract" } = {}) {
  const p = getProject(lib, review); const total = lib.idsIn(p.collection).length;
  const per = lib.h.all("SELECT reviewer, decision, COUNT(*) AS n FROM screening WHERE review = ? AND stage = ? GROUP BY reviewer, decision", [review, stage]);
  const by = {}; for (const r of per) { by[r.reviewer] ||= { include: 0, exclude: 0, maybe: 0 }; by[r.reviewer][r.decision] = r.n; }
  return { review, stage, total, by_reviewer: by, conflicts: conflicts(lib, review, { stage }).conflicts, blind: !!p.blind };
}
export const auditLog = (lib, review, { limit = 500 } = {}) => lib.h.all("SELECT * FROM screening_audit WHERE review = ? ORDER BY id DESC LIMIT ?", [review, limit]);

// ---------- Excel export ----------
export async function exportXlsx(lib, review, file) {
  const ExcelJS = (await import("exceljs")).default; const p = getProject(lib, review);
  const wb = new ExcelJS.Workbook(); wb.creator = ""; wb.created = new Date();
  const people = reviewers(lib, review).map(r => r.reviewer);
  const fin = new Map(finalDecisions(lib, review).map(f => [f.item_id + "|" + f.stage, f]));
  const header = (ws, cols) => { ws.columns = cols; ws.getRow(1).font = { bold: true }; ws.views = [{ state: "frozen", ySplit: 1 }]; };
  for (const stage of STAGES) {
    const ws = wb.addWorksheet(stage === "title_abstract" ? "Title-abstract" : "Full text");
    const cols = [{ header: "Item ID", key: "id", width: 28 }, { header: "Title", key: "title", width: 60 }, { header: "Year", key: "year", width: 6 }, { header: "Venue", key: "venue", width: 30 }, { header: "DOI", key: "doi", width: 28 }];
    for (const r of people) cols.push({ header: r + " decision", key: r + "_d", width: 12 }, { header: r + " code", key: r + "_c", width: 8 }, { header: r + " note", key: r + "_n", width: 30 });
    cols.push({ header: "Consensus decision", key: "cons_d", width: 14 }, { header: "Consensus code", key: "cons_c", width: 10 }, { header: "Final", key: "fin", width: 10 }, { header: "Rule suggestion", key: "sug", width: 14 }, { header: "Rule", key: "rule", width: 22 });
    header(ws, cols);
    for (const id of lib.idsIn(p.collection)) {
      const it = lib.get(id); const row = { id, title: it.csl.title, year: it.year, venue: it.venue, doi: it.doi };
      const ds = lib.h.all("SELECT s.reviewer, s.decision, s.reason, n.note FROM screening s LEFT JOIN screening_notes n ON n.item_id = s.item_id AND n.review = s.review AND n.stage = s.stage AND n.reviewer = s.reviewer WHERE s.item_id = ? AND s.review = ? AND s.stage = ?", [id, review, stage]);
      if (stage === "full_text" && !ds.length) continue;
      for (const d of ds) { const k = d.reviewer === CONSENSUS ? "cons" : d.reviewer; row[k + "_d"] = d.decision; row[k + "_c"] = d.reason; if (k !== "cons") row[k + "_n"] = d.note; }
      const f = fin.get(id + "|" + stage); row.fin = f?.decision || "";
      const s = lib.h.get("SELECT suggestion, code, rule FROM screening_suggestions WHERE item_id = ? AND review = ? AND stage = ?", [id, review, stage]);
      if (s) { row.sug = s.suggestion + (s.code ? " " + s.code : ""); row.rule = s.rule; }
      ws.addRow(row);
    }
  }
  const wc = wb.addWorksheet("Codes"); header(wc, [{ header: "Code", key: "code", width: 8 }, { header: "Meaning", key: "label", width: 70 }, { header: "Step", key: "step", width: 12 }]);
  p.codes.forEach(c => wc.addRow(c));
  const wa = wb.addWorksheet("Audit log"); header(wa, [{ header: "When", key: "at", width: 24 }, { header: "Item", key: "item_id", width: 28 }, { header: "Stage", key: "stage", width: 14 }, { header: "Reviewer", key: "reviewer", width: 14 }, { header: "Action", key: "action", width: 20 }, { header: "Before", key: "before", width: 40 }, { header: "After", key: "after", width: 60 }]);
  for (const a of auditLog(lib, review, { limit: 1e9 }).reverse()) wa.addRow(a);
  await wb.xlsx.writeFile(file);
  return { file, sheets: wb.worksheets.map(w => w.name), reviewers: people };
}

export default { objectiveTodo, WS_SCHEMA, PRESETS, ensureWorkspace, createProject, configureProject, getProject, addReviewer, removeReviewer, reviewers, authenticate, itemView, queue, decide, suggestOne, runSuggestions, listSuggestions, applyObjective, drawSample, conflicts, resolve, setBlind, progress, auditLog, exportXlsx, highlights };
