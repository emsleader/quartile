// Conceptual Redundancy Detector (Module 6; RED-01…05). Finds paragraphs that carry the same scientific content:
// repeated contribution statements, definitions, method explanations, limitations, summaries, and overlap between
// introduction, discussion and conclusion. It combines exact 8-word sequences (shingles from voice.js) and
// content-word similarity; semantic analysis is used only when an authorised assessment is supplied (RED-02).
// Necessary repetition is protected (RED-04) and similarity never authorises deletion (RED-05): every finding is a
// suggestion with its information-loss risk.
import crypto from "node:crypto";
import { shingles } from "../proofread/voice.js";
import K from "./knowledge.js";

const STOP = new Set("the a an of to in on at by for with from and or but as that which who is are was were be been has have had it its this these those their our we i not no than can may might will would could also more most such each other into over under between within study paper review".split(" "));
const words = t => (t.toLowerCase().match(/\p{L}[\p{L}-]{2,}/gu) || []).filter(w => !STOP.has(w)).map(w => w.replace(/(ies|es|s)$/, ""));
const cosine = (a, b) => { const A = new Map(), B = new Map(); a.forEach(w => A.set(w, (A.get(w) || 0) + 1)); b.forEach(w => B.set(w, (B.get(w) || 0) + 1)); let dot = 0; for (const [w, x] of A) dot += x * (B.get(w) || 0); const n = v => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0)); return dot / (n(A) * n(B) || 1); };
const id = (...a) => "r-" + crypto.createHash("sha1").update(a.join("|")).digest("hex").slice(0, 10);
const ORDER = ["abstract", "introduction", "literature", "methods", "results", "discussion", "limitations", "conclusion", "body"];
const KIND = [["contribution statement", /\bcontribut(e|es|ion|ions)\b/i], ["definition", /\b(is|are) defined as\b|\b(we|I) define\b|—\s*(any|the|a)\b/i], ["limitation", /\blimitation|\bcannot\b|\bdo(es)? not (allow|show|establish)\b/i], ["method explanation", /\b(we|I) (screened|searched|coded|extracted|estimated|used|applied|appraised)\b/i], ["proposition", /\bP\d+\b|\bproposition\b/i]];
const PRIMARY = { "contribution statement": "introduction", definition: "methods", limitation: "limitations", "method explanation": "methods", proposition: "introduction" };

export function detect(text, { scope = "manuscript", threshold = 0.55, semantic_assessments = [] } = {}) {
  const t = String(text), secOf = K.sectionsOf(t), paras = [];
  let at = 0; for (const p of t.split(/\n\s*\n/)) { const start = t.indexOf(p, at); at = start + p.length; const txt = p.trim(); if (txt.split(/\s+/).length >= 12 && !/^#|^\d+(\.\d+)*\.?\s+\p{Lu}[\p{L} ]{0,60}$/u.test(txt)) paras.push({ text: txt, start, section: secOf(start), w: words(txt), sh: shingles(txt) }); }
  const findings = [];
  for (let i = 0; i < paras.length; i++) for (let j = i + 1; j < paras.length; j++) {
    const a = paras[i], b = paras[j], cos = cosine(a.w, b.w), shared8 = [...a.sh].filter(x => b.sh.has(x)).length, exact = shared8 / Math.max(1, Math.min(a.sh.size, b.sh.size));
    const kindA = KIND.find(([, re]) => re.test(a.text))?.[0], kindB = KIND.find(([, re]) => re.test(b.text))?.[0], kind = kindA && kindA === kindB ? kindA : null;
    const sem = semantic_assessments.find(s => (s.a === a.text && s.b === b.text) || (s.a === b.text && s.b === a.text));
    if (!(cos >= threshold || exact >= 0.3 || (kind && cos >= threshold - 0.15) || sem?.same_meaning)) continue;
    // protected repetition (RED-04)
    let protected_reason = null;
    if (a.section === "abstract" || b.section === "abstract") protected_reason = "the abstract must stand alone";
    else if ((a.section === "results" && b.section === "discussion") && /\d/.test(b.text)) protected_reason = "results referred to in the discussion";
    else if (/[“"][^”"]{40,}[”"]/.test(a.text + b.text)) protected_reason = "verbatim quotation";
    else if (/\b(funding|conflict of interest|ethic|data availability|declaration)\b/i.test(a.text + b.text)) protected_reason = "required disclosure";
    else if (kind === "proposition" && /conclusion|discussion/.test(b.section)) protected_reason = "proposition restated by convention";
    else if (kind === "definition" && a.section === "methods") protected_reason = "necessary method definition";
    const nA = (a.text.match(/\d+(?:[.,]\d+)?/g) || []), nB = (b.text.match(/\d+(?:[.,]\d+)?/g) || []), cA = (a.text.match(/\b(19|20)\d{2}\b/g) || []), cB = (b.text.match(/\b(19|20)\d{2}\b/g) || []);
    const onlyB = [...nB.filter(x => !nA.includes(x)), ...cB.filter(x => !cA.includes(x))], onlyA = [...nA.filter(x => !nB.includes(x)), ...cA.filter(x => !cB.includes(x))];
    const primarySection = kind ? PRIMARY[kind] : ORDER.indexOf(a.section) <= ORDER.indexOf(b.section) ? a.section : b.section;
    const risk = onlyA.length || onlyB.length ? "high" : cos > 0.8 || exact > 0.6 ? "low" : "medium";
    const shared = [...new Set(a.w.filter(w => b.w.includes(w)))].slice(0, 8);
    findings.push({ finding_id: id(a.start, b.start), passages: [{ text: a.text, section: a.section }, { text: b.text, section: b.section }], kind: kind || (a.section !== b.section ? `${a.section}/${b.section} overlap` : "same content restated"),
      shared_meaning: `shared content words: ${shared.join(", ")}` + (sem ? `; assessment: ${sem.note || "same meaning"} (${sem.assessor || "assessor"})` : ""), differences_in_evidence_or_scope: onlyA.length || onlyB.length ? `numbers or years only in the first: ${onlyA.join(", ") || "none"}; only in the second: ${onlyB.join(", ") || "none"}` : "none found by the deterministic comparison",
      recommended_primary_location: primarySection, suggested_action: protected_reason ? "retain both (necessary repetition)" : risk === "high" ? "keep both, or merge only after moving the extra evidence into the primary passage" : "merge into the primary passage and refer back to it", confidence: +Math.min(0.9, Math.max(cos, exact)).toFixed(2),
      similarity: { content_cosine: +cos.toFixed(2), shared_8word_share: +exact.toFixed(2), semantic: sem ? "assessed" : "not used" }, information_loss_risk: risk, ...(protected_reason ? { protected_reason } : {}) });
  }
  return { kind: "conceptual_redundancy", scope, paragraphs: paras.length, findings, note: "Suggestions only. Similar wording is not the same meaning, and similarity never authorises deleting a passage (RED-05)." };
}
export default { detect };
