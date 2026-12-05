// Adversarial Scientific Reviewer (1.0.0). A hostile but fair review committee of eight reviewer passes that tries to
// find every defensible reason to reject or substantially revise a manuscript. Rules:
//  - each pass sees only the manuscript and its own inputs, never author defences, internal scores or approvals;
//    findings are aggregated only after all passes have run;
//  - a mathematical statement is never "verified" because it looks plausible: numerical search can refute it or find
//    no counterexample in a region, which is reported as such; verification needs a proof;
//  - constructed examples are labelled analytical demonstrations; no empirical evidence, citation, dataset or
//    replication result is invented; an integration is reported as used only if it was invoked successfully;
//  - the score is traceable to issue ids, type-specific, separate from submission readiness, never a probability of
//    acceptance, and not raised on request;
//  - the second review reruns the check behind each earlier issue on the revised text and decides whether the
//    objection is resolved, acknowledged, still open, or only reworded.
// Repeated automated reviews are not independent human peer reviews, and the reports say so.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import P from "../text/parse.js";
import NET from "../net.js";
import REG from "../registry.js";
import RV from "./reviewers.js";

export const VERSION = "1.0.0";
export const SKILL_ID = "adversarial_scientific_reviewer";
export const LABEL = "Simulated adversarial review by automated reviewer passes. Not independent human peer review and not a journal decision.";
export const SEVERITIES = ["critical", "major", "moderate", "minor"];
const PENALTY = { critical: 50, major: 20, moderate: 7, minor: 2 };
export const WEIGHTS = {
  theoretical: { originality: 20, coherence: 20, validity: 20, measurement: 15, literature: 10, empirical: 10, writing: 5 },
  methodological: { originality: 20, coherence: 20, validity: 20, measurement: 15, literature: 10, empirical: 10, writing: 5 },
  empirical: { originality: 15, coherence: 10, validity: 15, measurement: 15, literature: 10, empirical: 30, writing: 5 },
  systematic_review: { originality: 10, coherence: 10, validity: 10, measurement: 20, literature: 25, empirical: 20, writing: 5 },
};
export const CRITERIA = { originality: "Originality and scientific significance", coherence: "Theoretical coherence", validity: "Mathematical and economic validity", measurement: "Measurement and falsifiability", literature: "Literature positioning and citation integrity", empirical: "Empirical evidence (complementary or primary)", writing: "Academic writing and structure" };
export const STRESS_TESTS = {
  "counterexample generation": ["R3.counterexample"], "boundary-condition testing": ["R3.generalisation"], "assumption relaxation": ["R3.hidden_independence", "R4.speed_without_costs"],
  "parameter sensitivity": ["R3.counterexample"], "mathematical limiting cases": ["R3.counterexample"], "alternative theoretical explanations": ["R2.possible_renaming"],
  "component ablation": [], "strongest competing-model comparison": ["R2.unsupported_novelty", "R2.key_reference_missing"], "evidence contradiction search": ["R7.contradicted", "R6.example_as_evidence"],
  "incremental decision-usefulness assessment": ["R6.no_simpler_benchmark"], "causal identification challenge": ["R4.causal_inference"], "measurement redundancy assessment": ["R3.probability_interpretation", "R8.repetition"],
};
const sha = t => crypto.createHash("sha256").update(t).digest("hex");
const now = () => new Date().toISOString();

// ---------- integrations (each call is logged; only successful calls count as used) ----------
function logger() { const log = []; return { log, add: (integration, purpose, fn) => { const e = { integration, purpose, started: now() }; log.push(e); return Promise.resolve().then(fn).then(r => { e.finished = now(); e.status = r?.__status || "success"; if (r?.__detail) e.detail = r.__detail; return r; }, err => { e.finished = now(); e.status = "failed"; e.detail = String(err?.message || err).slice(0, 300); return null; }); }, skip: (integration, purpose, reason) => log.push({ integration, purpose, status: "not_available", detail: reason, started: now(), finished: now() }) }; }

function runScript(s, dir) {
  const lang = (s.language || "").toLowerCase(), file = path.join(dir, s.name.replace(/[^\w.-]/g, "_") + (lang === "r" ? ".R" : ".py"));
  fs.writeFileSync(file, s.code);
  for (const d of s.data || []) fs.writeFileSync(path.join(dir, path.basename(d.name)), d.content);
  const cmd = lang === "r" ? ["Rscript", ["--vanilla", file]] : ["python3", ["-I", file]];
  try { const stdout = execFileSync(cmd[0], cmd[1], { cwd: dir, timeout: (s.timeout_s || 120) * 1000, encoding: "utf8", maxBuffer: 20e6, stdio: ["ignore", "pipe", "pipe"] }); return { name: s.name, language: lang, status: "ok", stdout, script_sha256: sha(s.code) }; }
  catch (e) { return { name: s.name, language: lang, status: "error", stderr: String(e.stderr || e.message).slice(0, 2000), script_sha256: sha(s.code) }; }
}

function prepare(text) {
  const doc = P.parseText(text);
  const body = doc.paragraphs.filter(p => !p.isHeading && !p.isRef && !p.isTable && p.section !== "references").map(p => ({ ...p }));
  return { doc, body, words: body.map(p => p.text).join(" ").split(/\s+/).filter(Boolean).length };
}

/**
 * review(opts)
 *  text | path                       manuscript (path: .docx, .pdf, .txt, .md)
 *  manuscript_type                   theoretical | methodological | empirical | systematic_review
 *  version_id                        manuscript version label (default: sha-based)
 *  claims                            formal claims to stress-test: { id, lhs, relation, rhs, domain, assumptions, central }
 *  evidence                          evidence register: { citation | doi, class F|AM|WP|A|T|S|N|C, passage, locator, support, accessibility }
 *  replication                       scripts: { name, language R|python, code, data: [{ name, content }], timeout_s }
 *  claimed_executions                statements from records: { tool, statement, source }
 *  prior_log                         execution log entries from earlier runs (successful entries count as evidence of a run)
 *  profile                           { name, competing_concepts, key_references, stress_questions: [{ id, question, look_for }] }
 *  live                              true: Crossref (DOIs, retractions) and OpenAlex (closest literature) are queried
 *  previous                          { issues } from an earlier run: triggers the second review on this (revised) text
 */
export async function review(opts = {}) {
  const started = now(), L = logger();
  let text = opts.text;
  if (!text && opts.path) text = (await P.parseFile(opts.path)).paragraphs.map(p => p.text).join("\n\n");
  if (!text) throw new Error("adversarial_scientific_reviewer: give text or path");
  const type = WEIGHTS[opts.manuscript_type] ? opts.manuscript_type : "theoretical";
  const manuscript_sha256 = sha(text), version_id = opts.version_id || "sha-" + manuscript_sha256.slice(0, 12);
  const { doc, body, words } = prepare(text);
  if (opts.requested_score != null) L.skip("score request", "ignored", "A requested score is never used: scores follow the issues found.");

  // --- integrations ---
  let live = null, overlap = null;
  if (opts.live) {
    live = await L.add("Crossref", "DOI resolution, metadata match, retractions and corrections (R7)", async () => { const r = await NET.verifyReferences(text, { max: opts.max_references || 120 }); return r.results.every(x => x.status === "lookup failed") && r.results.length ? { ...r, __status: "failed", __detail: "every lookup failed" } : r; });
    overlap = await L.add("OpenAlex", "closest published literature for the originality audit (R2)", async () => { const r = await NET.literatureOverlap(text, { maxQueries: 12 }); return r?.error || r?.__error ? { ...r, __status: "failed", __detail: r.error || r.__error } : r; });
  } else { L.skip("Crossref", "DOI and retraction checks", "live checks not requested (live: false)"); L.skip("OpenAlex", "closest literature search", "live checks not requested (live: false)"); }
  for (const t of ["Scite", "Consensus", "Elicit", "SciSpace", "Semantic Scholar", "Unpaywall", "Paperpal", "Zotero", "Wolfram", "SymPy"]) if ((opts.requested_integrations || []).includes(t)) L.skip(t, "requested", "no connection to this service from the Quartile server; not used");
  const replicationResults = [];
  if (opts.replication?.length) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "asr-rep-"));
    for (const s of opts.replication) {
      const r = await L.add(s.language?.toLowerCase() === "r" ? "R" : "Python", `replication script ${s.name}`, () => { const x = runScript(s, dir); return x.status === "ok" ? x : { ...x, __status: "failed", __detail: x.stderr?.slice(0, 200) }; });
      if (!r) continue;
      if (r.status === "ok") { const reg = REG.registry(text, [{ name: s.name, text: r.stdout }]); r.reproduced = reg.rows.filter(x => x.status === "matched").length; r.unmatched = reg.rows.filter(x => x.status !== "matched" && !x.table && (s.check_all_numbers || /coefficient|estimate|β|mean|odds|effect/i.test(x.context))).map(x => ({ value: x.text, context: x.context })); r.reported_numbers = reg.numbers; }
      replicationResults.push(r);
    }
  }

  // --- independent reviewer passes ---
  const math = [], register = [], paragraphTable = [], passes = [];
  const base = () => ({ doc, body, text, words, profile: opts.profile || null });
  const run = (id, fn, extra) => { const t0 = now(); const issues = fn({ ...base(), ...extra }); passes.push({ reviewer: id, name: RV.REVIEWERS[id], started: t0, finished: now(), issues_raised: issues.length, inputs: Object.keys(extra || {}).filter(k => extra[k] != null && !(Array.isArray(extra[k]) && !extra[k].length)) }); return issues; };
  const raw = [
    ...run("R1", RV.R1), ...run("R2", RV.R2), ...run("R3", RV.R3, { claims: opts.claims || [], math }), ...run("R4", RV.R4),
    ...run("R5", RV.R5, { replication: opts.replication || [], replicationResults }), ...run("R6", RV.R6),
    ...run("R7", RV.R7, { evidence: opts.evidence || [], live, register }), ...run("R8", RV.R8, { paragraphTable }),
  ];
  if (opts.claims?.length) L.log.push({ integration: "Quartile formal engine", purpose: `numerical counterexample search on ${opts.claims.length} claim(s)`, status: "success", started: passes[2].started, finished: passes[2].finished });
  // execution claims are checked against the log, after every integration has run
  raw.push(...RV.executionClaims({ body, claimed: opts.claimed_executions || [], log: [...L.log, ...(opts.prior_log || [])] }));

  // --- aggregation (after all passes) ---
  const seen = new Set(), issues = [];
  for (const r of raw) { const k = r.check + "|" + r.passage + "|" + JSON.stringify(r.verification?.params || {}); if (seen.has(k)) continue; seen.add(k); issues.push(r); }
  const order = { critical: 0, major: 1, moderate: 2, minor: 3 }, count = {};
  issues.sort((a, b) => order[a.severity] - order[b.severity] || a.reviewer.localeCompare(b.reviewer));
  for (const i of issues) { count[i.reviewer] = (count[i.reviewer] || 0) + 1; i.issue_id = `ASR-${i.reviewer}-${String(count[i.reviewer]).padStart(3, "0")}`; i.fingerprint = sha(i.check + "|" + i.passage).slice(0, 16); delete i.p; }

  // --- second review ---
  let verification = null;
  if (opts.previous?.issues?.length) verification = verify(opts.previous.issues, issues, text, math.map(m => m.id));

  // --- profile stress questions (evidence gathered; judgement stays with the reviewer) ---
  const stress_questions = (opts.profile?.stress_questions || []).map(q => {
    const re = q.look_for ? new RegExp(q.look_for, "i") : null, passages = re ? body.filter(p => re.test(p.text)).slice(0, 6).map(p => ({ paragraph: p.index + 1, section: p.section, text: p.text.slice(0, 300) })) : [];
    const related = re ? issues.filter(i => re.test(i.passage)).map(i => i.issue_id) : [];
    return { id: q.id, question: q.question, passages, related_issues: related, status: passages.length ? "requires reviewer judgement (passages located)" : "no passage located: check whether the manuscript addresses it" };
  });

  const scorecard = score(issues, type, verification);
  const coverage = Object.fromEntries(Object.entries(STRESS_TESTS).map(([k, checks]) => [k, { checks, applied: checks.length ? (checks.some(c => c === "R3.counterexample") ? (opts.claims?.length ? "applied" : "needs formal claims (claims input)") : "applied") : "not automated: reviewer judgement", issues: issues.filter(i => checks.includes(i.check)).map(i => i.issue_id) }]));
  const result = {
    skill: SKILL_ID, version: VERSION, label: LABEL, manuscript: { version_id, sha256: manuscript_sha256, words, paragraphs: body.length, type }, started, finished: now(),
    passes, issues, counts: Object.fromEntries(SEVERITIES.map(s => [s, issues.filter(i => i.severity === s).length])),
    claim_register: register, paragraph_review: paragraphTable, math_stress_tests: math, replication: replicationResults.map(r => ({ name: r.name, language: r.language, status: r.status, reproduced_numbers: r.reproduced ?? 0, unmatched: r.unmatched || [], script_sha256: r.script_sha256 })),
    literature: overlap ? { source: "OpenAlex", closest: (overlap.results || overlap.matches || []).slice?.(0, 15) || overlap } : null,
    stress_tests: coverage, stress_questions, scorecard, verification, execution_log: L.log,
    repeat_until: { critical_resolved_or_acknowledged: !issues.some(i => i.severity === "critical" && !["resolved", "acknowledged"].includes(i.status)), major_resolved_or_justified: !issues.some(i => i.severity === "major" && i.status === "open") },
  };
  if (opts.out_dir) result.files = writeOutputs(result, opts.out_dir);
  return result;
}

// ---------- second review ----------
const jac = (a, b) => { const x = new Set(String(a).toLowerCase().match(/\p{L}{4,}/gu) || []), y = new Set(String(b).toLowerCase().match(/\p{L}{4,}/gu) || []); let i = 0; for (const w of x) if (y.has(w)) i++; return i / Math.max(1, Math.min(x.size, y.size)); };
export function verify(prev, current, revisedText, testedClaims = []) {
  const LIMIT = /\b(limitation|we acknowledge|does not (hold|apply)|only (holds|applies)|under the (stated )?assumption|is restricted to|caveat)\b/i;
  const sents = revisedText.split(/(?<=[.!?])\s+/);
  return prev.map(o => {
    const same = current.filter(c => c.check === o.check);
    const exact = same.find(c => jac(c.passage, o.passage) >= 0.85);
    let status, how;
    if (exact) { status = "not_resolved"; how = `${o.check} still fires on the revised text (${exact.issue_id}).`; }
    else if (same.some(c => jac(c.passage, o.passage) >= 0.25)) { const c = same.find(x => jac(x.passage, o.passage) >= 0.25); status = "reworded_not_resolved"; how = `The passage was reworded, but ${o.check} still fires on the new wording (${c.issue_id}).`; }
    else if (o.check === "R3.counterexample" && !testedClaims.includes(o.verification?.params?.claim_id)) { status = "not_retested"; how = "The corrected claim was not supplied again, so it was not re-tested."; }
    else { const ack = sents.find(s => LIMIT.test(s) && jac(s, o.passage) >= 0.3); status = ack && revisedText.includes(String(o.passage).slice(0, 60)) ? "acknowledged" : "resolved"; how = status === "acknowledged" ? `The passage remains, with an explicit limitation: "${ack.slice(0, 160)}"` : `${o.check} was rerun on the revised text and no longer fires.`; }
    return { issue_id: o.issue_id, check: o.check, severity: o.severity, original_passage: o.passage, status, verification: how };
  });
}

// ---------- scoring ----------
export function score(issues, type, verification) {
  const W = WEIGHTS[type], open = issues.filter(i => !["resolved"].includes(i.status));
  const criteria = Object.entries(W).map(([k, w]) => {
    const hit = open.filter(i => i.criterion === k), pen = hit.reduce((s, i) => s + PENALTY[i.severity], 0);
    return { criterion: k, label: CRITERIA[k], weight: w, score: Math.max(0, 100 - pen), penalty: pen, issues: hit.map(i => `${i.issue_id} (${i.severity}, −${PENALTY[i.severity]})`) };
  });
  const total = +(criteria.reduce((s, c) => s + c.score * c.weight, 0) / 100).toFixed(1);
  const crit = open.filter(i => i.severity === "critical").length, maj = open.filter(i => i.severity === "major").length;
  return {
    manuscript_type: type, weights: W, criteria, scientific_quality_score: total, scale: "0–100: 100 minus traceable penalties per criterion (critical 50, major 20, moderate 7, minor 2), weighted by manuscript type",
    submission_readiness: crit ? "not ready: unresolved critical issues" : maj ? "not ready: unresolved major issues" : open.some(i => i.severity === "moderate") ? "revise before submission" : "ready for submission review by the author",
    interpretation: "Quality and readiness are separate. The score is not a probability of acceptance and is never raised on request. A low penalty can also mean a check was not applicable; see stress-test coverage.",
    verification_status: verification ? Object.fromEntries(["resolved", "acknowledged", "not_resolved", "reworded_not_resolved", "not_retested"].map(s => [s, verification.filter(v => v.status === s).length])) : null,
  };
}

// ---------- output files ----------
const csv = rows => { if (!rows.length) return ""; const keys = Object.keys(rows[0]); const q = v => { const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; return [keys.join(","), ...rows.map(r => keys.map(k => q(r[k])).join(","))].join("\n") + "\n"; };
function section(res, reviewer, title, intro) {
  const its = res.issues.filter(i => i.reviewer === reviewer);
  const L = [`# ${title}`, "", `Manuscript version: ${res.manuscript.version_id} (SHA-256 ${res.manuscript.sha256.slice(0, 16)}…) · Review run ${res.started} · ${SKILL_ID} ${VERSION}`, "", `_${LABEL}_`, "", intro, "", `Issues raised: ${its.length}.`, ""];
  for (const i of its) L.push(`## ${i.issue_id} · ${i.severity.toUpperCase()}`, "", `- Location: ${i.section || "–"}${i.paragraph ? `, paragraph ${i.paragraph}` : ""}`, `- Passage: "${i.passage}"`, `- Objection: ${i.objection}`, `- Evidence or counterexample: ${i.evidence}`, `- Recommended correction: ${i.correction}`, `- Consequence if unresolved: ${i.consequence}`, `- Verification procedure: rerun check \`${i.verification?.check}\`${i.verification?.params ? " with " + JSON.stringify(i.verification.params) : ""}`, `- Status: ${i.status}`, "");
  return L.join("\n");
}
export function writeOutputs(res, outDir) {
  const dir = path.join(outDir, `${res.manuscript.version_id}_${res.started.replace(/[:.]/g, "-")}`);
  if (fs.existsSync(dir)) throw Object.assign(new Error(`${dir} exists; review outputs are never overwritten`), { code: "E_EXISTS" });
  fs.mkdirSync(dir, { recursive: true });
  const w = (n, c) => { fs.writeFileSync(path.join(dir, n), c, { flag: "wx" }); return n; };
  const files = [];
  files.push(w("Editorial_Assessment.md", section(res, "R1", "Editorial assessment", "Scope, significance, strength of the central contribution, desk-rejection risk, classification, length and independence from future research.") + `\n\nWords: ${res.manuscript.words}; paragraphs: ${res.manuscript.paragraphs}; type assessed as: ${res.manuscript.type}.\n`));
  files.push(w("Theoretical_Originality_Audit.md", section(res, "R2", "Theoretical originality audit", "Construct originality, closest competing concepts, renaming, novelty claims, integration versus discovery.") + (res.literature ? `\n\n## Closest literature (OpenAlex, queried ${res.finished})\n\n\`\`\`json\n${JSON.stringify(res.literature.closest, null, 1).slice(0, 8000)}\n\`\`\`\n` : "\n\nNo live literature search was run in this review (see Tool_Execution_Log.json).\n")));
  files.push(w("Mathematical_Stress_Test.md", section(res, "R3", "Mathematical stress test", "Definitions, conditions, hidden assumptions, generalisations, probabilities, dimensions and numerical counterexample search. Numerical search can refute a statement; finding no counterexample is not a proof.") + "\n\n## Formal claims tested\n\n" + (res.math_stress_tests.length ? res.math_stress_tests.map(m => `- ${m.id}: **${m.status}**${m.counterexample ? ` — counterexample ${JSON.stringify(m.counterexample.values)} (analytical demonstration)` : ""}${m.reason ? " — " + m.reason : ""}${m.evaluated ? ` (${m.evaluated} points evaluated)` : ""}`).join("\n") : "No formal claims were supplied; the numerical search did not run.") + "\n"));
  files.push(w("Economic_Reasoning_Audit.md", section(res, "R4", "Economic reasoning audit", "Costs, outside options, preference versus participation, alternative explanations and causal language.")));
  files.push(w("Econometric_Replication_Report.md", section(res, "R5", "Econometric and replication report", "Recomputed statistics, significance reporting, small samples, multiple testing and reproduction of reported numbers. Reproduced and merely reported results are kept apart.") + "\n\n## Replication runs\n\n" + (res.replication.length ? res.replication.map(r => `- ${r.name} (${r.language}): ${r.status}; numbers reproduced ${r.reproduced_numbers}; not reproduced ${r.unmatched.length}; script SHA-256 ${r.script_sha256}`).join("\n") : "No replication scripts were supplied. All numerical results are reported by the author only.") + "\n"));
  files.push(w("Measurement_Validity_Audit.md", section(res, "R6", "Measurement and validity audit", "Construct validity, unit of analysis, falsification, constructed examples versus evidence, simpler benchmarks, circularity and aggregate evidence.")));
  files.push(w("Claim_Level_Citation_Audit.md", section(res, "R7", "Claim-level citation audit", "Evidence classes: F full text, AM accepted manuscript, WP working paper, A abstract only, T metadata only, S secondary, N not verified, C contradictory. Abstract or metadata evidence is never counted as full-text verification.") + `\n\n## Register summary\n\n${Object.entries(res.claim_register.reduce((a, r) => (a[r.evidence_class] = (a[r.evidence_class] || 0) + 1, a), {})).map(([k, v]) => `- ${k} (${RV.EVIDENCE_CLASSES[k]}): ${v}`).join("\n") || "- no cited claims found"}\n\nThe full register is in Claim_Level_Citation_Register.csv.\n`));
  files.push(w("Claim_Level_Citation_Register.csv", csv(res.claim_register)));
  files.push(w("Paragraph_Level_Review.md", section(res, "R8", "Paragraph-level review", "Each paragraph is read for its own job; no universal template is applied. Strong original writing is preserved.") + "\n\n## Paragraph table\n\n| ¶ | Section | Function(s) | Central claim | Evidence | Link prev / next |\n|---|---|---|---|---|---|\n" + res.paragraph_review.map(r => `| ${r.paragraph} | ${r.section} | ${r.functions.join(", ")} | ${String(r.central_claim).replace(/\|/g, "/")} | ${r.evidence} | ${r.link_previous ?? "–"} / ${r.link_next ?? "–"} |`).join("\n") + "\n"));
  const cxRows = res.math_stress_tests.map(m => ({ claim_id: m.id, status: m.status, counterexample: m.counterexample?.values || null, lhs: m.counterexample?.lhs ?? null, rhs: m.counterexample?.rhs ?? null, points_evaluated: m.evaluated ?? null, nature: m.status === "refuted" ? "analytical demonstration" : null, note: m.reason || m.note || null }))
    .concat(res.issues.filter(i => ["R3.generalisation", "R4.speed_without_costs", "R3.hidden_independence"].includes(i.check)).map(i => ({ claim_id: i.issue_id, status: "argued counterexample", counterexample: i.evidence, lhs: null, rhs: null, points_evaluated: null, nature: "analytical argument", note: i.objection })));
  files.push(w("Counterexample_Register.csv", csv(cxRows) || "claim_id,status\n"));
  const issueRows = res.issues.map(i => ({ issue_id: i.issue_id, reviewer: `${i.reviewer} ${i.reviewer_name}`, severity: i.severity, section: i.section, paragraph: i.paragraph, passage: i.passage, objection: i.objection, evidence: i.evidence, correction: i.correction, consequence: i.consequence, verification: i.verification?.check, status: i.status, stress_test: i.stress_test || "", criterion: i.criterion }));
  files.push(w("Reviewer_Issue_Register.csv", csv(issueRows) || "issue_id\n"));
  files.push(w("Revision_Verification_Register.csv", csv(res.verification || []) || "issue_id,check,severity,original_passage,status,verification\n(no earlier review supplied: first review)\n"));
  files.push(w("Scientific_Quality_Scorecard.json", JSON.stringify({ ...res.scorecard, manuscript: res.manuscript, generated: res.finished, label: LABEL }, null, 2)));
  files.push(w("Tool_Execution_Log.json", JSON.stringify({ skill: SKILL_ID, version: VERSION, run_started: res.started, run_finished: res.finished, node: process.version, reviewer_passes: res.passes, integrations: res.execution_log, note: "An integration counts as used only with status success." }, null, 2)));
  const crit = res.issues.filter(i => i.severity === "critical"), maj = res.issues.filter(i => i.severity === "major");
  files.push(w("Final_Pre_Submission_Report.md", [`# Final pre-submission report`, "", `Manuscript version ${res.manuscript.version_id} · ${res.manuscript.type} · review ${res.started}`, "", `_${LABEL}_`, "", `## Verdict`, "", `Submission readiness: **${res.scorecard.submission_readiness}**. Scientific quality score: ${res.scorecard.scientific_quality_score}/100 (${res.scorecard.scale}). ${res.scorecard.interpretation}`, "", `Issues: ${res.counts.critical} critical, ${res.counts.major} major, ${res.counts.moderate} moderate, ${res.counts.minor} minor.`, "", "## Critical issues", "", ...(crit.length ? crit.map(i => `- **${i.issue_id}** (${i.reviewer_name}): ${i.objection} — ${i.correction}`) : ["None found by the automated checks."]), "", "## Major issues", "", ...(maj.length ? maj.map(i => `- **${i.issue_id}** (${i.reviewer_name}): ${i.objection}`) : ["None found by the automated checks."]), "", "## Stress-test coverage", "", ...Object.entries(res.stress_tests).map(([k, v]) => `- ${k}: ${v.applied}${v.issues.length ? " — " + v.issues.join(", ") : ""}`), "", ...(res.stress_questions.length ? ["## Profile questions (reviewer judgement)", "", ...res.stress_questions.map(q => `- **${q.id}** ${q.question} — ${q.status}${q.related_issues.length ? "; related: " + q.related_issues.join(", ") : ""}`), ""] : []), ...(res.verification ? ["## Second review", "", ...res.verification.map(v => `- ${v.issue_id}: **${v.status}** — ${v.verification}`), ""] : []), "## What this review did not do", "", "- It did not read cited full texts unless an evidence register was supplied; unverified citations are class N or T.", "- It did not judge scope fit for a named journal beyond length and structure.", "- Automated checks miss problems that need subject expertise; absence of an issue is not evidence of correctness.", "- Integrations not listed as success in Tool_Execution_Log.json were not used.", ""].join("\n")));
  return { dir, files };
}
export default { review, verify, score, writeOutputs, VERSION, SKILL_ID, LABEL, WEIGHTS, CRITERIA, STRESS_TESTS };
