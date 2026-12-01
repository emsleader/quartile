// Knowledge Extractor (Module 4; KNW-01…06). Builds a KnowledgeMap of a manuscript or passage: paper-level research
// question, contribution, unit of analysis and population; and items (claims and their class, citations, numbers
// bound to the nearest variable, equations, definitions, hypotheses and propositions, assumptions, mechanisms,
// limitations, recommendations) with exact source spans. Extraction is deterministic and cue-based: every item is
// `explicit_in_text`, labelled heuristic, and `unreviewed` until the author approves the map. Candidate maps from an
// authorised person or assistant are accepted only when every span and citation is found in the text (KNW-03/04);
// they stay `candidate_interpretation` until approved. Nothing is inferred to fill gaps (KNW-05).
// The approved map is the protected contract for later revisions (KNW-06; used by the integrity gate).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import S from "./store.js";
import { QError } from "./auth.js";

export const CLASSES = ["FACT", "OBSERVATION", "ASSOCIATION", "ASSUMPTION", "HYPOTHESIS", "THEORETICAL_INTERPRETATION", "CAUSAL_CLAIM", "LIMITATION", "RECOMMENDATION", "DEFINITION", "PROPOSITION"];
const sha = t => crypto.createHash("sha256").update(String(t)).digest("hex");
const CITE = /\(([^()]*\b(?:19|20)\d{2}[a-z]?)[^()]*\)|\b(\p{Lu}[\p{L}'’-]+(?:\s+et al\.)?(?:\s+(?:and|&)\s+\p{Lu}[\p{L}'’-]+)?)\s+\(((?:19|20)\d{2}[a-z]?)\)/gu;
const STOP = new Set("the a an of to in on at by for with from and or but as that which who is are was were be been has have had it its this these those their our we i not no than per each any all some about into over under between within after before during".split(" "));
// cue lists, ordered by precedence (first match wins)
const CUES = [
  ["DEFINITION", /\b(is|are) defined as\b|\b(I|we) define\b|\brefers? to\b|\bdenotes?\b|\bhereafter\b|—\s*(any|the|a|an)\b[^—]{5,}—/i],
  ["PROPOSITION", /^\s*\(?P\d+\)?[:.)\s]|\bProposition\s+\d+\b/],
  ["HYPOTHESIS", /^\s*\(?H\d+[a-z]?\)?[:.)\s]|\bhypothes[ie]s\b|\bwe (expect|hypothesi[sz]e) that\b/i],
  ["ASSUMPTION", /\bassum(e|es|ed|ing|ption)\b|\bsuppose\b|\bfor the illustration\b|\btaken as given\b/i],
  ["LIMITATION", /\blimitation|\bcannot (show|identify|establish|observe)\b|\bdoes not (allow|show|establish)\b|\bwe do not (observe|measure|claim)\b|\bis limited to\b|\bdescriptive only\b|\bno data were collected\b/i],
  ["RECOMMENDATION", /\bshould\b|\bwe recommend\b|\b(policy ?makers|practitioners|lenders|managers) (can|could|should|may)\b/i],
  ["CAUSAL_CLAIM", /\b(causes?|caused|leads? to|led to|drives?|drove|results? in|resulted in|the effect of\b[^.]{1,60}\bon|increases?|reduces?|raises?|lowers?)\b/i],
  ["ASSOCIATION", /\b(is|are|was|were) (positively |negatively )?(associated|correlated) with\b|\brelated to\b|\blinked to\b/i],
  ["THEORETICAL_INTERPRETATION", /\bsuggests? that\b|\bimpl(y|ies) that\b|\bcan be (read|interpreted)\b|\bconsistent with\b|\bwe interpret\b|\bexplains? why\b/i],
  ["OBSERVATION", /\b(we|I) (find|found|observe|observed|record|recorded|identif(y|ied))\b|\b(studies|firms|respondents|records)\b[^.]{0,40}\b(support|report|show|use)\b|\b\d+(\.\d+)?%/i],
];
const MECH = /\bbecause\b|\bthrough\b|\bvia\b|\bby (reducing|increasing|shifting|delaying|lowering|raising)\b|\bmechanism\b/i;
const HEDGE = /\b(may|might|could|suggests?|appears?|likely|possibly|tentative)\b/i;

function sentencesWithOffsets(text) {
  const out = []; const t = String(text);
  // boundaries: newline, or . ! ? followed by space and an upper-case letter, digit, quote or bracket; not after "et al." or common abbreviations
  const re = /\n+|(?<=[.!?])\s+(?=[\p{Lu}\d“"(\[])/gu; let last = 0, m;
  const push = (a, b) => { const raw = t.slice(a, b), lead = raw.length - raw.trimStart().length, txt = raw.trim(); if (txt) out.push({ text: txt, start: a + lead, end: a + lead + txt.length }); };
  while ((m = re.exec(t))) { const before = t.slice(Math.max(0, m.index - 8), m.index); if (/\b(et al|e\.g|i\.e|cf|vs|No|Fig|Eq|pp|p)\.$/.test(before)) continue; push(last, m.index); last = m.index + m[0].length; }
  push(last, t.length);
  return out.filter(o => o.text.split(/\s+/).length >= 3);
}
function sectionsOf(text) {
  const marks = []; const re = /^(?:#+\s*)?(\d+(?:\.\d+)*\.?\s+)?(Abstract|Introduction|Literature(?: review)?|Background|Theory|Methods?|Methodology|Data(?: and methods)?|Results|Findings|Discussion|Conclusions?|Limitations|References)\b.*$/gim; let m;
  while ((m = re.exec(text))) marks.push({ at: m.index, name: m[2].toLowerCase().replace(/^method$|^methodology$|^data.*/, "methods").replace(/^conclusions$/, "conclusion").replace(/^findings$/, "results").replace(/^literature.*/, "literature") });
  return at => { let s = "body"; for (const k of marks) if (k.at <= at) s = k.name; return s; };
}
const numbersOf = sent => {
  const out = []; const re = /(?<![\p{L}\d.])([−-]?\d+(?:[.,]\d+)*)\s?(%|percent|per cent|pp|EUR|USD|HUF|€|\$|£|days?|months?|years?|weeks?)?/gu; let m;
  const clean = sent.replace(CITE, s => " ".repeat(s.length));
  while ((m = re.exec(clean))) {
    if (/^(19|20)\d{2}$/.test(m[1]) && !m[2]) { /* a year: keep as a date */ out.push({ value: m[1], unit: "year", bound_variable: null, at: m.index }); continue; }
    const before = clean.slice(Math.max(0, m.index - 80), m.index).toLowerCase().match(/[\p{L}-]+/gu) || [], after = clean.slice(m.index + m[0].length, m.index + m[0].length + 40).toLowerCase().match(/[\p{L}-]+/gu) || [];
    const noun = after.filter(w => !STOP.has(w)).slice(0, 2).join(" "), ctx = before.filter(w => !STOP.has(w)).slice(-2).join(" ");
    out.push({ value: m[1].replace("−", "-"), unit: m[2] || null, bound_variable: [ctx, noun].filter(Boolean).join(" | ") || null, at: m.index });
  }
  return out;
};
const citesOf = s => { const out = []; for (const m of s.matchAll(CITE)) { if (m[1]) m[1].split(";").map(x => x.replace(/^\s*(?:e\.g\.,?|for example,?|see)\s*/i, "").trim()).filter(x => /(?:19|20)\d{2}/.test(x)).forEach(x => out.push(x)); else out.push(`${m[2]}, ${m[3]}`); } return out; };
const EQ = /(?:\$[^$]+\$|\\\([^)]*\\\)|\b[A-Za-z][\w()]*\s*[=≤≥≈]\s*[-−]?[\w.(),^ +*/−-]+|\b[A-Z]\([a-z, ]+\)\s*=)/g;

export function extract(text, { paper_id = null, file = null, section: forced = null } = {}) {
  const t = String(text), secOf = sectionsOf(t), paraStarts = [0]; for (const m of t.matchAll(/\n\s*\n/g)) paraStarts.push(m.index + m[0].length);
  const paraOf = at => paraStarts.filter(p => p <= at).length;
  const items = [];
  for (const s of sentencesWithOffsets(t)) {
    const cls = CUES.find(([, re]) => re.test(s.text)); const nums = numbersOf(s.text), cites = citesOf(s.text), eqs = s.text.match(EQ) || [];
    if (!cls && !nums.some(n => n.unit !== "year") && !cites.length && !eqs.length) continue;
    let k = cls ? cls[0] : cites.length ? "FACT" : "OBSERVATION";
    if (k === "CAUSAL_CLAIM" && /\b(associated|correlated) with\b/i.test(s.text)) k = "ASSOCIATION";
    const section = forced || secOf(s.start);
    items.push({ item_id: "k-" + sha(s.start + ":" + s.text).slice(0, 10), original_text: s.text, source_location: { file, section, paragraph: paraOf(s.start), char_start: s.start, char_end: s.end },
      class: k, evidence_status: cites.length ? "cited" : nums.some(n => n.unit !== "year") ? "reported data in text" : "no evidence in the passage", evidence_strength: HEDGE.test(s.text) ? "hedged" : k === "CAUSAL_CLAIM" ? "causal wording" : "unhedged",
      citations: cites, numbers: nums.map(({ at, ...n }) => n), equations: eqs.map(e => e.trim()), mechanism: MECH.test(s.text) ? s.text : null, assumptions: k === "ASSUMPTION" ? [s.text] : [], competing_explanations: /\brival|alternative explanation|competing explanation\b/i.test(s.text) ? [s.text] : [],
      protected: ["DEFINITION", "HYPOTHESIS", "PROPOSITION", "LIMITATION", "ASSUMPTION"].includes(k) || nums.length > 0 || eqs.length > 0 || cites.length > 0,
      origin: "explicit_in_text", confidence: cls ? 0.6 : 0.4, confidence_method: "cue-based heuristic (deterministic)", review_status: "unreviewed" });
  }
  const all = sentencesWithOffsets(t), first = re => all.find(x => re.test(x.text))?.text || null;
  return { schema_version: 1, paper_id, file, text_sha256: sha(t), built: new Date().toISOString(), method: "deterministic cue-based extraction; semantic interpretation only from approved candidate maps",
    paper: { research_question: first(/\?|\b(this|the) (paper|study|review|article) (asks|examines|investigates|addresses)\b|\bresearch question\b/i), central_contribution: first(/\bcontribut(e|es|ion|ions)\b|\bthis (paper|study|review) (proposes|develops|offers)\b/i), unit_of_analysis: first(/\bunit of (analysis|observation)\b|\broute-by-episode\b/i), population_scope: first(/\b(SMEs?|firms|enterprises|respondents)\b[^.]{0,60}\b(in|from|across)\b\s+\p{Lu}/u) },
    items };
}

/** Accept a candidate map (KNW-03/04): every item's span and citations must be found in the text. */
export function mergeCandidate(map, text, candidate = [], { contributor = "assistant" } = {}) {
  const t = String(text), accepted = [], rejected = [];
  for (const c of candidate) {
    const span = t.slice(c.source_location?.char_start ?? -1, c.source_location?.char_end ?? -1);
    const where = span === c.original_text ? c.source_location.char_start : t.indexOf(c.original_text || "\u0000");
    if (!c.original_text || where < 0) { rejected.push({ item: c.original_text?.slice(0, 80) || null, reason: "span not found in the text" }); continue; }
    if (!CLASSES.includes(c.class)) { rejected.push({ item: c.original_text.slice(0, 80), reason: "unknown class" }); continue; }
    const badCite = (c.citations || []).find(x => !t.includes(String(x).split(",")[0])); if (badCite) { rejected.push({ item: c.original_text.slice(0, 80), reason: "citation not in the text: " + badCite }); continue; }
    accepted.push({ ...c, item_id: c.item_id || "c-" + sha(where + c.original_text).slice(0, 10), source_location: { ...(c.source_location || {}), char_start: where, char_end: where + c.original_text.length }, origin: "candidate_interpretation", review_status: "unreviewed", contributor });
  }
  return { ...map, items: [...map.items, ...accepted], candidate_report: { accepted: accepted.length, rejected } };
}

// versioned storage per paper in the author's folder (deleted with the profile)
const kdir = paper => { if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(paper || "")) throw new QError("E_SCHEMA", "paper_id: lowercase letters, digits and hyphens."); return path.join(S.authorDir(), "knowledge", paper); };
export function save(map, reason = "extracted") {
  const d = kdir(map.paper_id), n = fs.existsSync(d) ? fs.readdirSync(d).filter(f => /^v\d{4}\.json$/.test(f)).length : 0;
  const rec = { ...map, version: n + 1, reason, saved: new Date().toISOString() }; S.writeJson(path.join(d, `v${String(n + 1).padStart(4, "0")}.json`), rec); return rec;
}
export function load(paper_id, version) {
  const d = kdir(paper_id); if (!fs.existsSync(d)) throw new QError("E_NOT_FOUND", "No KnowledgeMap for " + paper_id);
  const vs = fs.readdirSync(d).filter(f => /^v\d{4}\.json$/.test(f)).sort(); const f = version ? `v${String(version).padStart(4, "0")}.json` : vs[vs.length - 1];
  return JSON.parse(fs.readFileSync(path.join(d, f), "utf8"));
}
/** Author approval of items (by id) or of the whole map; approved items become the protected contract. */
export function approve(paper_id, { item_ids, all = false, dispute = [] }, approver) {
  if (!String(approver || "").trim()) throw new QError("E_APPROVAL_REQUIRED", "Name the author who approves.");
  const m = load(paper_id); for (const i of m.items) { if (all || (item_ids || []).includes(i.item_id)) i.review_status = "author_approved"; if (dispute.includes(i.item_id)) i.review_status = "disputed"; }
  m.approval = { by: approver.trim(), at: new Date().toISOString(), record: `USER DECISION — ${new Date().toISOString().slice(0, 10)} — ${approver.trim()}: approved KnowledgeMap items (${all ? "all" : (item_ids || []).length})` };
  return save(m, "author approval");
}
/** The protected contract: approved (or, if none approved yet, all) protected items. */
export function contract(map) { const ap = map.items.filter(i => i.review_status === "author_approved"); return (ap.length ? ap : map.items).filter(i => i.protected && i.review_status !== "disputed"); }
export default { extract, mergeCandidate, save, load, approve, contract, CLASSES, sentencesWithOffsets, sectionsOf };
