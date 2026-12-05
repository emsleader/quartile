// Argument Consistency Engine (Module 5; ARG-01…06) and the semantic checks of D11 that can be made deterministic.
// Findings are proposals: they never change text (ARG-05). Each states whether it was found by a deterministic rule
// or needs human judgement (ARG-04). Types that cannot be decided by rules (circular reasoning, premises that do not
// support a conclusion, methodological rules applied inconsistently, missing boundary conditions, different
// conclusions from equivalent evidence) are reported as "not checked deterministically"; they can be supplied as
// candidate findings by a reviewer and are then verified against the text.
import crypto from "node:crypto";
import K from "./knowledge.js";

export const TYPES = ["premises do not support the conclusion", "assumption presented as observation", "expected outcome presented as realised outcome", "approval confused with executable commitment", "availability confused with usability", "association confused with causation", "conceptual demonstration presented as empirical validation", "definition changes meaning", "contradiction between sections", "methodological rule applied inconsistently", "circular reasoning", "unsupported generalisation", "hypothesis contradicted by conclusion", "missing boundary condition", "inconsistent uncertainty", "different conclusions from equivalent evidence"];
const NOT_DETERMINISTIC = ["premises do not support the conclusion", "methodological rule applied inconsistently", "circular reasoning", "missing boundary condition", "different conclusions from equivalent evidence"];
const id = (...a) => "f-" + crypto.createHash("sha1").update(a.join("|")).digest("hex").slice(0, 10);
const STOP = new Set("the a an of to in on at by for with from and or but as that which who is are was were be been has have had it its this these those their our we i not no than its would could can may might will".split(" "));
const content = s => (s.toLowerCase().match(/\p{L}[\p{L}-]{3,}/gu) || []).filter(w => !STOP.has(w));
const loc = s => ({ section: s.section, char_start: s.start, char_end: s.end });
const ASSUME = /\bassum(e|es|ed|ing|ption)\b|\bsuppose\b|\bfor the illustration\b|\bhypothetical(ly)?\b|\bif\b/i;
const EXPECT = /\b(could|might|may|would|is expected to|are expected to|is likely to|plans? to|intends? to|promis(es|ed)|indicat(es|ed) that|communicat(es|ed) that|stat(es|ed) that|expects? that)\b/i;
const REALISED = /\b(meets|met|satisf(y|ies|ied)|is executable|was executed|is executed|has been executed|is available|became available|is usable|was usable|is approved|was approved|complet(es|ed)|arriv(es|ed)|delivers|delivered)\b/i;
const PARTICIPLE_STATE = { executed: "executable", approved: "approved", delivered: "delivered", completed: "completed", available: "available", usable: "usable", signed: "signed", disbursed: "disbursed" };

function sentences(text) {
  const t = String(text), secOf = K.sectionsOf(t);
  return K.sentencesWithOffsets(t).map(s => ({ ...s, section: secOf(s.start) }));
}

/** text, knowledge_map (optional), candidates (reviewer-supplied findings, verified against the text). */
export function check(text, { knowledge_map = null, candidates = [] } = {}) {
  const S = sentences(text), out = [];
  const add = (type, passages, explanation, severity, detection, correction, confidence = 0.6) => out.push({ finding_id: id(type, ...passages.map(p => p.start)), passages: passages.map(p => ({ text: p.text, location: loc(p) })), type, explanation, severity, confidence, detection, proposed_minimal_correction: correction, requires_author_approval: true });

  // expected outcome presented as realised outcome (ARG-06, GBER Episode B); also assumption presented as observation
  for (let i = 0; i < S.length; i++) {
    const a = S[i]; if (!EXPECT.test(a.text) || ASSUME.test(a.text)) continue;
    const ma = a.text.match(/\b(?:could|might|may|would)\s+be\s+(\w+)|\b(?:expected|likely)\s+to\s+be\s+(\w+)/i), state = ma ? (ma[1] || ma[2]).toLowerCase() : null;
    const nouns = content(a.text).filter(w => !/^(communicat|indicat|stat|expect|propos|could|might)/.test(w));
    for (let j = i + 1; j < S.length; j++) {
      const b = S[j]; if (!REALISED.test(b.text) || ASSUME.test(b.text) || EXPECT.test(b.text)) continue;
      const shared = nouns.filter(w => content(b.text).includes(w)); if (!shared.length) continue;
      const head = shared[0], st = state ? PARTICIPLE_STATE[state] || state : "as stated", date = /\b(by|on|before)\s+(\d{1,2}\s+\p{Lu}\p{Ll}+|\p{Lu}\p{Ll}+\s+\d{1,2}|the deadline|that date)\b/u.test(a.text) ? " by that date" : "";
      add("expected outcome presented as realised outcome", [a, b], `The first passage reports an expectation ("${a.text.match(EXPECT)[0]}"); the later passage treats it as realised ("${b.text.match(REALISED)[0]}"). A statement of expected ${st === "as stated" ? "outcome" : st + "ity"} does not establish the actual outcome.`, "major", "deterministic", `Assume, for the illustration, that the ${head} would in fact be ${st}${date}.`, 0.7);
      break;
    }
  }
  // approval confused with executable commitment; availability confused with usability
  for (const s of S) {
    if (/\b(approved|approval|loan indication|offer(ed)?|sanctioned)\b/i.test(s.text) && /\b(so|therefore|thus|hence|and)\b[^.]{0,60}\b(can|could|was able to)\s+(place|order|pay|execute|draw|use)\b/i.test(s.text) && !ASSUME.test(s.text))
      add("approval confused with executable commitment", [s], "Approval or an offer is treated as if the funds could already be used for the commitment.", "major", "semantic_requires_judgement", "State separately when the approved finance becomes executable for the commitment, or mark it as an assumption.");
    if (/\bavailab(le|ility)\b/i.test(s.text) && /\b(so|therefore|thus|hence|and)\b[^.]{0,60}\b(usable|can be used|could be used|was used)\b/i.test(s.text))
      add("availability confused with usability", [s], "Availability of finance is taken to mean that it could be used in time for the need.", "major", "semantic_requires_judgement", "Distinguish available finance from finance usable by the date it is needed.");
  }
  // association confused with causation: the same pair of terms is associative in one place and causal in another
  const assoc = S.filter(s => /\b(associated|correlated) with\b/i.test(s.text)), causal = S.filter(s => /\b(causes?|leads? to|drives?|results? in|increases?|reduces?)\b/i.test(s.text) && !/\b(associated|correlated) with\b/i.test(s.text));
  for (const a of assoc) for (const c of causal) { const sh = content(a.text).filter(w => content(c.text).includes(w)); if (sh.length >= 2) add("association confused with causation", [a, c], `"${sh.slice(0, 3).join('", "')}" are described as associated in one passage and causally in another.`, "major", "deterministic", "Keep the associative wording unless the design identifies a causal effect.", 0.6); }
  // conceptual demonstration presented as empirical validation (also conceptual propositions read as empirical results, T28)
  const conceptual = S.find(s => /\b(conceptual (paper|framework|study)|no data were collected|illustrat(ive|ion)|constructed (case|example)|hypothetical (case|firm|example))\b/i.test(s.text));
  if (conceptual) for (const s of S) if (/\b(empirically (validat|confirm|show)\w*|validat(es|ed) the (framework|model|propositions?)|(results|findings|data) (show|confirm|prove)|is (confirmed|proven))\b/i.test(s.text))
    add("conceptual demonstration presented as empirical validation", [conceptual, s], "The paper is conceptual or illustrative, but this passage presents the illustration as empirical validation.", "major", "deterministic", "Describe the propositions as conceptual implications to be tested, not as validated results.", 0.7);
  // hypotheses contradicted by conclusions
  const hyp = {}; for (const s of S) for (const m of s.text.matchAll(/\b([HP]\d+[a-z]?)\b[^.]{0,40}\b(is|was|are|were)\s+(not supported|rejected|supported|confirmed)\b/gi)) (hyp[m[1].toUpperCase()] ||= []).push({ s, v: /not supported|rejected/i.test(m[3]) ? "no" : "yes" });
  for (const s of S) for (const m of s.text.matchAll(/\b(support(s|ed)?|confirm(s|ed)?)\s+([HP]\d+[a-z]?)\b/gi)) (hyp[m[4].toUpperCase()] ||= []).push({ s, v: /\bnot\b/i.test(s.text) ? "no" : "yes" });
  for (const [h, list] of Object.entries(hyp)) { const yes = list.find(x => x.v === "yes"), no = list.find(x => x.v === "no"); if (yes && no) add("hypothesis contradicted by conclusion", [no.s, yes.s], `${h} is reported as not supported in one passage and as supported in another.`, "blocking", "deterministic", `Report the same verdict for ${h} throughout.`, 0.8); }
  // contradiction between sections: the same quantity stated with different numbers (key: word before + noun after)
  const nums = new Map(); for (const s of S) for (const m of s.text.matchAll(/\b([\p{L}-]{4,})\s+(\d+(?:[.,]\d+)?)\s+([\p{L}-]{4,})/gu)) { const k = (m[1] + " _ " + m[3]).toLowerCase(); if (STOP.has(m[1].toLowerCase())) continue; (nums.get(k) || nums.set(k, []).get(k)).push({ s, v: m[2] }); }
  for (const [k, list] of nums) { const vals = [...new Set(list.map(x => x.v))]; if (vals.length > 1) { const a = list.find(x => x.v === vals[0]), b = list.find(x => x.v === vals[1]); if (a.s.section !== b.s.section || a.s !== b.s) add("contradiction between sections", [a.s, b.s], `"${k.replace("_", a.v)}" and "${k.replace("_", b.v)}": the same quantity is reported with different values.`, "blocking", "deterministic", "Check the source output and report one value, or name the different populations.", 0.75); } }
  // definition changes meaning: the same term defined twice differently
  const defs = new Map(); for (const s of S) { const m = s.text.match(/\b(?:we define|I define)\s+(?:an?\s+|the\s+)?([\p{L} -]{3,40}?)\s+as\b|\b(?:an?\s+|the\s+)?([\p{L} -]{3,40}?)\s+(?:is|are) defined as\b/iu); if (m) { const term = (m[1] || m[2]).trim().toLowerCase(); (defs.get(term) || defs.set(term, []).get(term)).push(s); } }
  for (const [term, list] of defs) if (list.length > 1 && list[0].text !== list[1].text) add("definition changes meaning", [list[0], list[1]], `"${term}" is defined more than once with different wording.`, "major", "deterministic", "Keep one definition and refer back to it.", 0.7);
  // inconsistent uncertainty: hedged in results, unhedged in abstract or conclusion (same key terms)
  const hedged = S.filter(s => /results|discussion/.test(s.section) && /\b(may|might|suggests?|appears?|tentative|preliminary)\b/i.test(s.text));
  for (const s of S.filter(x => /abstract|conclusion/.test(x.section) && /\b(shows?|demonstrates?|proves?|establish(es)?|confirms?)\b/i.test(x.text))) for (const h of hedged) { const sh = content(s.text).filter(w => content(h.text).includes(w)); if (sh.length >= 3) { add("inconsistent uncertainty", [h, s], "The result is hedged in the body but stated without qualification in the summary.", "major", "semantic_requires_judgement", "Use the same strength of claim in the summary as in the results.", 0.5); break; } }
  // unsupported generalisation
  for (const s of S) if (/\b(all|every|always|never|universally|in all cases)\b\s+(\p{L}+\s+){0,3}(firms|SMEs|companies|lenders|banks|markets|countries)\b/iu.test(s.text) && !/\(([^()]*\b(19|20)\d{2})/.test(s.text) && !/\bincluded stud/i.test(s.text))
    add("unsupported generalisation", [s], "A general claim about all units without a citation or a stated scope.", "minor", "semantic_requires_judgement", "Limit the claim to the units studied, or cite the evidence.", 0.4);
  // assumption presented as observation: an assumed state later reported as observed
  const assumed = S.filter(s => /\b(we assume|assume|assuming|suppose)\b/i.test(s.text));
  for (const a of assumed) { const ns = content(a.text).filter(w => !/^(assum|suppos|illustrat)/.test(w)); for (const b of S.filter(x => x.start > a.start && /\b(we (observe|observed|find|found)|data show|is observed|was observed)\b/i.test(x.text))) { const sh = ns.filter(w => content(b.text).includes(w)); if (sh.length >= 2) { add("assumption presented as observation", [a, b], "A state introduced as an assumption is later reported as observed.", "major", "semantic_requires_judgement", "Keep it marked as an assumption, or cite the observation.", 0.5); break; } } }
  // reviewer-supplied candidates, verified against the text
  const t = String(text), verified = [], rejected = [];
  for (const c of candidates) { const ok = (c.passages || []).every(p => t.includes(p.text)); if (!ok || !TYPES.includes(c.type)) { rejected.push({ type: c.type, reason: ok ? "unknown type" : "passage not found in the text" }); continue; } verified.push({ finding_id: id(c.type, ...c.passages.map(p => p.text)), passages: c.passages.map(p => ({ text: p.text, location: { char_start: t.indexOf(p.text), char_end: t.indexOf(p.text) + p.text.length } })), type: c.type, explanation: c.explanation || "", severity: c.severity || "major", confidence: c.confidence ?? 0.5, detection: "semantic_requires_judgement", proposed_minimal_correction: c.proposed_minimal_correction || null, requires_author_approval: true, contributor: c.contributor || "reviewer" }); }
  const findings = [...new Map([...out, ...verified].map(f => [f.finding_id, f])).values()];
  return { kind: "argument_consistency", findings, counts: { deterministic: findings.filter(f => f.detection === "deterministic").length, semantic_requires_judgement: findings.filter(f => f.detection !== "deterministic").length }, candidates_rejected: rejected,
    not_checked_deterministically: NOT_DETERMINISTIC, knowledge_map_used: !!knowledge_map,
    note: "Findings are proposals for the author; none is applied. Deterministic rules find textual patterns; they do not understand the science (NG-06)." };
}
export default { check, TYPES };
