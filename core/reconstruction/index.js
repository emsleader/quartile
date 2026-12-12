// Manuscript reconstruction workflow (RECON 1.0): a controlled protocol for rebuilding a frozen manuscript into a
// new master version without changing its science. Generic: everything specific to one paper (sources, gates,
// formal core, interpretation limits, journal) lives in a private profile outside the repository.
//
// What this module does: returns the protocol, writes empty working registers, scans prose for the voice rules
// (diagnostics only), counts words by part, reports gates exactly as the author defined them, and keeps decision
// packages whose outcome is recorded only with the author's approval.
// What it never does: edit a manuscript, invent a gate, decide a scientific question, submit or send anything.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { parseText, parseFile } from "../text/parse.js";
import { normaliseHeading } from "../text/sections.js";
import { needApproval } from "../governance/gatekeep.js";
import AU from "../governance/audit.js";

export const VERSION = "1.0.0";
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const err = (code, message) => Object.assign(new Error(message), { code });
const ID = /^[a-z0-9][a-z0-9._-]{1,60}$/i;

// ---------------------------------------------------------------- protocol
export const STEPS = [
  { step: 1, name: "Sources", do: "Locate and read every controlling source in full (frozen original, supplementary package, style records, the exact gate definitions and earlier gate records, approved declarations). Record identity, revision, hash and read completeness. Report access blockers; never substitute another project's gates or definitions." },
  { step: 2, name: "Lock and inventory", do: "Lock the originals and work on copies; keep every earlier version recoverable. Build the section map and the original-claim register (definitions, claims, assumptions, estimates, formal results, proof conditions, boundary cases, refutation conditions, limitations, implications) with stable locations. Annotate paragraph strategies and sentence roles in an internal file before editing." },
  { step: 3, name: "Reconstruct", do: "Rebuild the argument. Map every original substantive unit to its new location or log why it is non-essential. Apply editorial changes that keep the meaning; prepare a decision package for any change to a claim, proposition, assumption, model, estimand or interpretation ceiling and do not apply it before the author decides. Continue with unaffected work." },
  { step: 4, name: "Formal and computational integrity", do: "Compare every equation, symbol, domain and assumption with the frozen original; audit the proof logic and the conditions of each result. Re-run the archived scripts in their locked environment and compare with the archived output. No hand or substitute computation of scientific results. Not run means not run, never pass." },
  { step: 5, name: "Numbers and references", do: "Link every number to its archived output or authoritative source (population, period, unit, denominator, uncertainty, rounding, all occurrences). Verify every reference live (metadata, retraction, claim support, venue rules); separate metadata checks from reading the study. Invent nothing that is missing." },
  { step: 6, name: "Voice, counts, anonymisation, gates", do: "Run the voice rules on every paragraph and sentence (voice_scan for the automated part plus qualitative reading), word counts by part, anonymisation and file checks, and the author's gates exactly as defined. Missing evidence is NOT RUN, never pass. Internal checks are not new gates." },
  { step: 7, name: "Hand-over", do: "Deliver the fixed-name files only where and when the author authorised it, preserving history. Disclose unresolved items, failed or blocked checks, deviations, actual counts and any decision taken without explicit guidance. Never call a package ready while a required verification or decision is open." },
];
export const BOUNDARIES = [
  "Never edit the frozen original or the supplementary package.",
  "Never submit, pay, upload to or e-mail a journal.",
  "Never invent data, references, editor statements, gate definitions, decisions or results.",
  "Never imply editorial encouragement without a documentary record and the author's approval.",
  "A change to a claim, proposition, assumption, model, estimand or interpretation ceiling needs a decision package and the author's recorded decision.",
  "Scientific integrity, author decisions, source evidence and interpretation limits come before word count, style or journal format.",
  "Shortening never deletes qualifications or moves essential argument into appendices to meet a limit; report the actual count and the reason instead.",
  "Style statistics are diagnostics, not targets and not a detector-avoidance measure; no inserted errors, slang or invented personal experience.",
  "Communications to the author are labelled FACT / ANALYSIS / RECOMMENDATION / DECISION REQUIRED; publication prose carries no working labels.",
];
export const DELIVERABLES = code => [
  `${code}_Master_Manuscript_Anonymised.docx`, `${code}_Master_Title_Page.docx`, `${code}_Highlights.docx`,
  `${code}_Change_Log.xlsx`, `${code}_Verification_Report.docx`, `${code}_Cover_Letter.docx (draft only, never sent)`,
  `${code}_Decisions (multiple-choice decision packages; or an explicit statement that none are needed after the audit)`,
];
export function protocol({ paper_code = "PAPER" } = {}) {
  if (!ID.test(paper_code)) throw err("E_INPUT", "paper_code: 2-61 letters, digits, dot, dash or underscore");
  return { version: VERSION, steps: STEPS, boundaries: BOUNDARIES, deliverables: DELIVERABLES(paper_code), registers: Object.keys(REGISTERS),
    note: "This is a working protocol, not evidence that any verification has been done. Paper-specific sources, gates, formal core and journal rules come from the author's private profile (profile_check)." };
}

// ---------------------------------------------------------------- registers
export const REGISTERS = {
  source_inventory: ["Source ID", "Exact filename / member", "Location or locator", "Revision / date", "SHA-256", "Read completeness", "Evidence location", "Access blocker"],
  claim_register: ["Unit ID", "Original location", "Exact claim or qualification", "Type", "Source anchor", "New location", "Disposition", "Change ID", "Decision ID", "Verified?"],
  role_register: ["Original / revised", "Section", "Paragraph ID", "Strategy", "Sentence ID", "Role", "Specific element / anchor", "Topic or stress position", "Duplication / opener / frame issue", "Action", "Change ID"],
  change_log: ["Change ID", "Section", "Original text or location", "New text or location", "Type (merge, move, rewrite, cut, add, correction)", "Scientific reason", "Preserved content and location / non-essential reason", "Affected claim IDs", "Decision ID", "Date"],
  math_register: ["Item", "Original location", "Revised location", "Exact equation or result", "Symbols / domains", "Assumptions", "Proof / condition location", "Intuition location", "Limits preserved", "Outcome", "Evidence / decision"],
  execution_log: ["Run ID", "Script archive path", "Runtime version / lock file", "Inputs and hashes", "Command", "Start / finish", "Exit status", "Archived output", "Reproduced output", "Comparison", "Discrepancy / blocker"],
  number_registry: ["Number ID", "Displayed value", "Statistic / variable", "Unit", "Population / denominator", "Period", "Uncertainty", "Authoritative source / output cell", "Original occurrences", "Revised occurrences", "Rounding rule", "Match?"],
  reference_register: ["Ref ID", "Citation key", "Authors", "Year", "Title", "Journal", "Volume", "Issue", "Pages / article number", "DOI", "Metadata evidence", "Quartile / category / release", "Exception and rationale", "Retraction / correction check", "Claim and supporting passage", "Full-text access", "Checked date", "Status"],
  gate_report: ["Gate ID (as defined by the author)", "Exact criterion and source location", "Test performed", "Observed evidence", "PASS / FAIL / NOT RUN", "Blocker or corrective action", "Recheck evidence"],
};
const DECISION_TEMPLATE = `# Decision package: DECISION REQUIRED

**Decision ID / question:**

**Current position (FACT):** exact original claim, model, assumption, estimand or interpretation ceiling, with its source location.

**Evidence (FACT):** verified evidence with exact references or archived output; what remains uncertain.

**Analysis:** why the change matters; consequences for other sections, estimates, interpretation and gates.

**Options:** mutually exclusive choices, including keeping the original or deferring pending evidence.

**Recommendation:** option and scientific reason.

**Risk if adopted:**

**Risk if rejected:**

**Exact choice required:** A / B / C, with the exact wording or scope.

**Status:** pending until the author's recorded decision; no consequential edit applied.
`;
const csv = row => row.map(c => /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(",");
export function writeRegisters(outDir, paper_code) {
  if (!ID.test(paper_code || "")) throw err("E_INPUT", "paper_code: 2-61 letters, digits, dot, dash or underscore");
  const dir = path.join(outDir, `${paper_code}_registers_${new Date().toISOString().replace(/[:.]/g, "-")}`);
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  for (const [name, head] of Object.entries(REGISTERS)) { const f = path.join(dir, `${name}.csv`); fs.writeFileSync(f, csv(head) + "\n", { flag: "wx" }); files.push(f); }
  const d = path.join(dir, "decision_package_template.md"); fs.writeFileSync(d, DECISION_TEMPLATE, { flag: "wx" }); files.push(d);
  return { folder: dir, files, note: "Empty templates. Fill them from the actual sources; they are working records, not completed checks." };
}

// ---------------------------------------------------------------- voice scan (diagnostics only)
const STOCK = ["delve", "underscore", "showcase", "intricate", "meticulous", "commendable", "realm", "landscape", "tapestry", "pivotal", "nuanced", "multifaceted", "boast", "notably", "crucial"];
const stockRx = w => new RegExp(`\\b${w}(s|d|ed|es|ing|ly|ally)?\\b`, "gi");
const PHRASES = ["it is worth noting", "plays a vital role", "sheds light on", "shed light on", "in today's world", "has attracted increasing attention", "fills an important gap", "from this perspective", "in this sense"];
const REVIEW = [
  { id: "significant", rx: /\bsignificant(ly)?\b/gi, why: "use only in its statistical meaning" },
  { id: "potential", rx: /\bpotential(ly)?\b/gi, why: "use only where exact" },
  { id: "findings", rx: /\bfindings\b/gi, why: "use only where exact" },
  { id: "first_claim", rx: /\b(the first (study|paper|to)|first to)\b/gi, why: "a priority claim needs verification" },
  { id: "further_research", rx: /\bfurther research is (needed|required|warranted)\b/gi, why: "say which research and why" },
  { id: "not_x_but_y", rx: /\bnot (only |just |merely )?[^.;:]{1,60}?,? but (also )?\b/gi, why: "keep a contrast only if the negated view is actually held" },
  { id: "summary_closer", rx: /^(thus|overall|in sum|in summary|taken together|in short|to summari[sz]e)\b/i, why: "routine closing sentence", lastOnly: true },
];
const FIRST_PERSON_ACTION = /\b(I|we)\s+(develop|derive|estimate|show|prove|define|propose|test|build|construct|model|examine|analy[sz]e|compute|extend|argue|use|introduce|identify|document|measure|report)(s|ed)?\b/gi;
const CONNECT = /^(however|therefore|moreover|furthermore|additionally|thus|hence|consequently|nevertheless|nonetheless|in addition|similarly|likewise|accordingly)\b/i;
function openerType(s) {
  const t = s.replace(/^[^A-Za-z(]+/, "");
  if (/^(I|We|My|Our)\b/.test(t)) return "first_person";
  if (/^(This|These|That|Those|Such)\b/.test(t)) return "deictic";
  if (CONNECT.test(t)) return "connector";
  if (/^(The|A|An)\b/.test(t)) return "article";
  if (/^(In|For|At|On|With|By|Under|Within|Across|From|Because|When|If|Although|While|After|Before|Since|Unlike|As)\b/.test(t)) return "subordinate_or_prepositional";
  if (/^\(?[A-Z][a-z]+(\s+et al\.)?\s*\(?\d{4}/.test(t)) return "cited_author";
  return "other";
}
const stripQuotes = s => s.replace(/[“"][^”"]{0,400}[”"]/g, m => " ".repeat(m.length));
const words = s => s.split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length;
const median = a => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const r3 = x => x == null ? null : Math.round(x * 1000) / 1000;

export function voiceScan(doc, { sections = null, extra_banned = [] } = {}) {
  const skip = new Set(["references", "disclosure", "ethics", "data_avail", "funding"]);
  const sents = doc.sentences.filter(s => !skip.has(s.section) && (!sections || sections.includes(s.section)) && !/^appendix/i.test(sectionHeading(doc, s)));
  const hits = [], quoted = [], review = [];
  const banned = [...STOCK, ...extra_banned.map(w => String(w).toLowerCase())];
  const lastOfPara = new Set(); { const byP = new Map(); for (const s of sents) byP.set(s.paragraph, s.id); for (const v of byP.values()) lastOfPara.add(v); }
  for (const s of sents) {
    const plain = stripQuotes(s.text);
    for (const w of banned) {
      for (const m of s.text.matchAll(stockRx(w))) (plain.slice(m.index, m.index + m[0].length).trim() ? hits : quoted).push({ kind: "word", match: m[0], sentence: s.id, section: s.section, text: s.text });
    }
    for (const p of PHRASES) if (plain.toLowerCase().includes(p)) hits.push({ kind: "phrase", match: p, sentence: s.id, section: s.section, text: s.text });
    for (const r of REVIEW) { if (r.lastOnly && !lastOfPara.has(s.id)) continue; for (const m of plain.matchAll(new RegExp(r.rx.source, r.rx.flags.includes("g") ? r.rx.flags : r.rx.flags + "g"))) review.push({ check: r.id, match: m[0].trim(), why: r.why, sentence: s.id, section: s.section, text: s.text }); }
    const dashes = (plain.match(/—|–(?=\s)|\s--\s/g) || []).length;
    if (dashes >= 2) review.push({ check: "dash_chain", match: `${dashes} dashes`, why: "dash chain; choose the actual relation", sentence: s.id, section: s.section, text: s.text });
    if (/\?\s*$/.test(plain) && !/\b(RQ\d|research question)/i.test(s.text)) review.push({ check: "rhetorical_question", match: "?", why: "questions in the argument only as explicit research questions", sentence: s.id, section: s.section, text: s.text });
  }
  const lens = sents.map(s => words(s.text)), mean = lens.reduce((a, b) => a + b, 0) / (lens.length || 1);
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, lens.length - 1));
  const types = sents.map(s => openerType(s.text)), dist = {};
  types.forEach(t => { dist[t] = (dist[t] || 0) + 1; });
  const runs = []; for (let i = 1; i < sents.length; i++) if (types[i] === types[i - 1] && types[i] !== "other" && sents[i].paragraph === sents[i - 1].paragraph) runs.push({ type: types[i], sentences: [sents[i - 1].id, sents[i].id], text: [sents[i - 1].text, sents[i].text] });
  const actions = sents.flatMap(s => [...s.text.matchAll(FIRST_PERSON_ACTION)].map(m => ({ match: m[0], sentence: s.id })));
  const buckets = { "1-10": 0, "11-20": 0, "21-35": 0, "36-50": 0, ">50": 0 };
  lens.forEach(n => { buckets[n <= 10 ? "1-10" : n <= 20 ? "11-20" : n <= 35 ? "21-35" : n <= 50 ? "36-50" : ">50"]++; });
  return {
    scope: { sentences: sents.length, sections: [...new Set(sents.map(s => s.section))], excluded: "references, declarations, appendices; quoted text is reported apart and not counted as authored prose", method: "rule-based sentence split (core/text/sentences.js); words are whitespace tokens containing a letter or digit" },
    banned: { count: hits.length, matches: hits, in_quotations: quoted },
    review: { count: review.length, items: review, note: "Each item needs a reading: it may be correct use." },
    sentence_length: { median: median(lens), mean: r3(mean), cv: lens.length > 1 ? r3(sd / mean) : null, share_over_35: lens.length ? r3(lens.filter(n => n > 35).length / lens.length) : null, distribution: buckets },
    openers: { distribution: dist, adjacent_same_type: runs },
    first_person_research_actions: { count: actions.length, matches: actions },
    numbers: { share_of_sentences_with_a_number: sents.length ? r3(sents.filter(s => /\d/.test(s.text)).length / sents.length) : null },
    label: "Diagnostics for the author's voice rules. Not targets, not an acceptance threshold, not a detector score and not evidence of authorship. Rhetorical patterns are not detected perfectly; qualitative reading of every paragraph is still required.",
  };
}
function sectionHeading(doc, s) { const sec = doc.sections.find(x => x.start <= s.start && s.start <= x.end); return sec ? normaliseHeading(sec.heading) : ""; }

// ---------------------------------------------------------------- word counts by part
const DECL = /^(acknowledg|declaration|funding|conflicts? of interest|competing interest|data (availability|access)|ethic|author contributions|credit)/i;
export function wordCounts(doc) {
  const parts = { abstract: 0, main_text_prose: 0, main_text_tables: 0, headings: 0, declarations: 0, appendices: 0, references: 0, keywords_highlights: 0 };
  let zone = "main";
  for (const p of doc.paragraphs) {
    const n = words(p.text.replace(/^⟦TABLE⟧\s*/, "").replace(/\s\|\|?\s/g, " "));
    if (/^(keywords?|jel( codes?| classification)?|highlights?)\b/i.test(p.text.trim()) && (p.isHeading || /[:.]/.test(p.text.slice(0, 30)))) { parts.keywords_highlights += n; continue; }
    if (p.isHeading) { const h = normaliseHeading(p.text); zone = /^appendi(x|ces)\b/i.test(h) ? "appendix" : /^(references|bibliography)$/i.test(h) ? "refs" : DECL.test(h) ? "decl" : /^(abstract|summary)$/i.test(h) ? "abstract" : zone === "appendix" && /^[A-Z](\.\d+)*[.)]?\s/.test(p.text.trim()) ? "appendix" : "main"; parts.headings += n; continue; }
    if (p.isRef || zone === "refs") { parts.references += n; continue; }
    if (zone === "appendix") { parts.appendices += n; continue; }
    if (zone === "decl") { parts.declarations += n; continue; }
    if (zone === "abstract" || p.section === "abstract") { parts.abstract += n; continue; }
    if (p.isTable) { parts.main_text_tables += n; continue; }
    parts.main_text_prose += n;
  }
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  return { ...parts, total, method: "Paragraphs classified by headings: Abstract, References/Bibliography, Appendix/Appendices (and lettered sub-headings after it), declarations (acknowledgements, funding, conflicts, data, ethics, contributions); tables are counted apart; words are whitespace tokens containing a letter or digit. Equations in Office Math are not counted (the reader does not extract them). Heading words are reported apart. Check the boundaries against the document before relying on a count." };
}

// ---------------------------------------------------------------- gates
export function gateReport(definitions, results = []) {
  if (!Array.isArray(definitions) || !definitions.length) return { status: "BLOCKED", gates: [], note: "No gate definitions supplied. Retrieve the author's exact gate document; gates are never invented or reconstructed." };
  const known = new Map(definitions.map(g => [String(g.id), g]));
  const unknown = results.filter(r => !known.has(String(r.id))).map(r => r.id);
  const gates = definitions.map(g => {
    const r = results.find(x => String(x.id) === String(g.id));
    if (!r) return { id: g.id, criterion: g.criterion, source: g.source || null, outcome: "NOT RUN", evidence: null, note: "no result supplied" };
    const ev = (r.evidence || "").trim(), claimed = String(r.outcome || "").toUpperCase();
    const outcome = !ev ? "NOT RUN" : ["PASS", "FAIL"].includes(claimed) ? claimed : "NOT RUN";
    return { id: g.id, criterion: g.criterion, source: g.source || null, test: r.test || null, evidence: ev || null, outcome, note: !ev && claimed === "PASS" ? "PASS without evidence is recorded as NOT RUN" : r.note || null, blocker: r.blocker || null };
  });
  const count = k => gates.filter(g => g.outcome === k).length;
  return { status: count("FAIL") ? "FAIL" : count("NOT RUN") ? "INCOMPLETE" : "PASS", summary: { pass: count("PASS"), fail: count("FAIL"), not_run: count("NOT RUN") }, gates,
    refused_results: unknown.length ? { ids: unknown, note: "Results for gates that are not in the author's definitions were ignored; no new gates are created." } : null };
}

// ---------------------------------------------------------------- private profile
const PROFILE_KEYS = ["paper_code", "target_journal", "word_range", "sources", "gates", "formal_core", "interpretation_ceiling", "fixed_corrections"];
export function profileCheck(file) {
  const real = fs.realpathSync(path.resolve(file));
  if (real === REPO || real.startsWith(REPO + path.sep)) throw err("E_PRIVATE", "The reconstruction profile is private and must be kept outside the Quartile repository.");
  const p = JSON.parse(fs.readFileSync(real, "utf8")), missing = PROFILE_KEYS.filter(k => p[k] == null), warnings = [];
  for (const s of p.sources || []) if (!s.locator) warnings.push(`source ${s.id || s.name}: no locator`);
  if (Array.isArray(p.gates) && !p.gates.length) warnings.push("gates is empty: gate checks will be BLOCKED until the author's definitions are added");
  for (const g of p.gates || []) if (!g.criterion || g.criterion_status === "to_retrieve") warnings.push(`gate ${g.id}: criterion not yet retrieved from the author's gate document`);
  if (p.word_range && !(Array.isArray(p.word_range) && p.word_range.length === 2 && p.word_range[0] <= p.word_range[1])) warnings.push("word_range must be [min, max]");
  const sha = crypto.createHash("sha256").update(fs.readFileSync(real)).digest("hex");
  return { path: real, sha256: sha, paper_code: p.paper_code || null, target_journal: p.target_journal || null, present: PROFILE_KEYS.filter(k => p[k] != null), missing, warnings,
    counts: { sources: (p.sources || []).length, gates: (p.gates || []).length, formal_core: (p.formal_core || []).length, interpretation_ceiling: (p.interpretation_ceiling || []).length, fixed_corrections: (p.fixed_corrections || []).length },
    profile: p, note: "Dated, author-supplied information is not independently verified by loading it. Journal requirements still need checking against the current official guide." };
}

// ---------------------------------------------------------------- decisions
function ddir(paper_code) {
  if (!ID.test(paper_code || "")) throw err("E_INPUT", "paper_code: 2-61 letters, digits, dot, dash or underscore");
  const d = path.join(process.env.QUARTILE_HOME || path.join(os.homedir(), ".quartile"), "reconstruction", paper_code); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); return d;
}
const loadD = code => { try { return JSON.parse(fs.readFileSync(path.join(ddir(code), "decisions.json"), "utf8")); } catch { return []; } };
const saveD = (code, list) => fs.writeFileSync(path.join(ddir(code), "decisions.json"), JSON.stringify(list, null, 2), { mode: 0o600 });
const NEED = ["decision_id", "question", "current_position", "evidence", "analysis", "options", "recommendation", "risk_if_adopted", "risk_if_rejected"];
export function decisionDraft(paper_code, pkg) {
  const missing = NEED.filter(k => pkg[k] == null || pkg[k] === "" || (Array.isArray(pkg[k]) && !pkg[k].length));
  if (missing.length) throw err("E_INPUT", "Decision package incomplete: " + missing.join(", "));
  if (!Array.isArray(pkg.options) || pkg.options.length < 2) throw err("E_INPUT", "options: at least two mutually exclusive choices (keeping the original counts as one).");
  const opts = pkg.options.map((o, i) => ({ key: o.key || String.fromCharCode(65 + i), text: o.text || String(o) }));
  if (!opts.some(o => o.key === pkg.recommendation?.option)) throw err("E_INPUT", "recommendation.option must be one of the option keys.");
  const list = loadD(paper_code);
  if (list.some(d => d.decision_id === pkg.decision_id && d.status === "decided")) throw err("E_EXISTS", `${pkg.decision_id} is already decided; reopen it with a new decision id and the new evidence.`);
  const entry = { ...pkg, options: opts, status: "pending", drafted_at: new Date().toISOString() };
  saveD(paper_code, [...list.filter(d => d.decision_id !== pkg.decision_id), entry]);
  AU.append("reconstruction.decision_draft", { paper_code, decision_id: pkg.decision_id });
  return { status: "pending", decision: entry, markdown: renderDecision(entry), note: "DECISION REQUIRED. Nothing is applied until the author's decision is recorded with decision_record." };
}
export function decisionRecord(paper_code, decision_id, choice, scope, approval_request_id) {
  const list = loadD(paper_code), d = list.find(x => x.decision_id === decision_id);
  if (!d) throw err("E_NOT_FOUND", `No decision package ${decision_id}.`);
  if (d.status === "decided") throw err("E_EXISTS", `${decision_id} is already decided.`);
  if (!d.options.some(o => o.key === choice)) throw err("E_INPUT", `choice must be one of ${d.options.map(o => o.key).join(", ")}.`);
  const payload = { paper_code, decision_id, choice, scope: scope || "" };
  const g = needApproval("reconstruction_decision", payload, `${paper_code} ${decision_id}: option ${choice} (${d.options.find(o => o.key === choice).text})${scope ? " — scope: " + scope : ""}`, approval_request_id);
  if (g.needs_approval) return g;
  d.status = "decided"; d.decision = { choice, scope: scope || "", date: new Date().toISOString().slice(0, 10), approval_request_id };
  saveD(paper_code, list); AU.append("reconstruction.decision_record", payload);
  return { status: "decided", decision: d, record: `USER DECISION — ${d.decision.date}: option ${choice}${scope ? " — " + scope : ""}` };
}
export function decisionList(paper_code) { const l = loadD(paper_code); return { paper_code, pending: l.filter(d => d.status === "pending").map(d => d.decision_id), decided: l.filter(d => d.status === "decided").map(d => ({ id: d.decision_id, ...d.decision })), decisions: l }; }
function renderDecision(d) {
  return [`# ${d.decision_id}: DECISION REQUIRED`, `**Question:** ${d.question}`, `**Current position (FACT):** ${d.current_position}`, `**Evidence (FACT):** ${d.evidence}`, `**Analysis:** ${d.analysis}`,
    `**Options:**\n${d.options.map(o => `- ${o.key}. ${o.text}`).join("\n")}`, `**Recommendation:** ${d.recommendation.option}. ${d.recommendation.reason || ""}`.trim(),
    `**Risk if adopted:** ${d.risk_if_adopted}`, `**Risk if rejected:** ${d.risk_if_rejected}`, `**Exact choice required:** ${d.options.map(o => o.key).join(" / ")}`, `**Status:** pending; no consequential edit applied.`].join("\n\n");
}

export async function loadDoc({ text, path: file }) { return file ? parseFile(file) : parseText(text); }
export default { VERSION, STEPS, BOUNDARIES, DELIVERABLES, REGISTERS, protocol, writeRegisters, voiceScan, wordCounts, gateReport, profileCheck, decisionDraft, decisionRecord, decisionList, loadDoc };
