// Detector report ingestion and alignment (detector_reliability_audit). Isolated from every revision path (DET-00):
// nothing outside core/detector and the audit tool imports this module, and nothing here edits text.
//
// What it does: reads the words of a detector report (a PDF, where the tool marks words by text colour, or plain
// segments with labels), aligns them with the manuscript at 10-, 25- and 40-word windows, and compares an original
// with a revised version to count matched, kept and changed sentences and the label of each in the two reports.
// What it does not do: explain the detector, attribute scores to features, or suggest edits. Colours are mapped to
// labels only by the user (colour_map); unknown colours are listed, never guessed.
import fs from "node:fs";

const norm = w => w.toLowerCase().normalize("NFKC").replace(/[’']/g, "'").replace(/[^\p{L}\p{N}']+/gu, "");
export const wordsOf = t => String(t).split(/\s+/).map(norm).filter(Boolean);

let pdfjs = null;
async function loadPdf() {
  if (!pdfjs) { const w = console.warn, l = console.log; console.warn = () => {}; console.log = () => {}; try { pdfjs = (await import("pdfjs-dist/legacy/build/pdf.js")).default; } finally { console.warn = w; console.log = l; } }
  return pdfjs;
}

/** Words of a PDF with the text fill colour in force when each was drawn. Background highlights are not read. */
export async function pdfColouredWords(data) {
  const P = await loadPdf(), OPS = P.OPS;
  const pdf = await P.getDocument({ data: new Uint8Array(data), disableFontFace: true, isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise;
  const runs = []; let colour = "#000000";
  const hex = a => typeof a[0] === "string" ? a[0].toLowerCase() : "#" + Array.from(a).slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, "0")).join(""); // pdf.js gives 0-255 values
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i), ops = await page.getOperatorList();
    for (let k = 0; k < ops.fnArray.length; k++) {
      const fn = ops.fnArray[k], a = ops.argsArray[k];
      if (fn === OPS.setFillRGBColor) colour = hex(a);
      else if (fn === OPS.setFillGray) { const g = Math.round((typeof a[0] === "number" ? a[0] : 0) * 255).toString(16).padStart(2, "0"); colour = `#${g}${g}${g}`; }
      else if (fn === OPS.showText || fn === OPS.showSpacedText) {
        let s = ""; for (const g of a[0] || []) { if (g == null) continue; if (typeof g === "number") { if (g < -200) s += " "; continue; } s += g.unicode ?? ""; if (g.isSpace) s += ""; }
        if (s) runs.push({ text: s, colour, page: i });
      } else if (fn === OPS.endText) runs.push({ text: " ", colour, page: i });
    }
  }
  // merge runs into words, each word taking the colour of most of its characters
  const words = []; let cur = "", tally = {};
  const flush = () => { const w = cur.trim(); if (w) { const c = Object.entries(tally).sort((x, y) => y[1] - x[1])[0][0]; words.push({ word: w, colour: c }); } cur = ""; tally = {}; };
  for (const r of runs) for (const ch of r.text) { if (/\s/.test(ch)) flush(); else { cur += ch; tally[r.colour] = (tally[r.colour] || 0) + 1; } }
  flush();
  return { pages: pdf.numPages, words };
}

/**
 * Report → labelled words. input: { path | segments: [{ text, label }] }, colour_map: { "#ff0000": "ai", ... }.
 * Returns words with labels, the colours found and their counts, and the colours the user has not mapped.
 */
export async function ingest({ path, segments, colour_map = {}, tool = null }) {
  let words = [], source;
  if (segments) { source = "segments"; for (const s of segments) for (const w of wordsOf(s.text)) words.push({ word: w, label: s.label ?? null }); }
  else if (path) {
    source = "pdf"; const data = fs.readFileSync(path), r = await pdfColouredWords(data);
    const map = Object.fromEntries(Object.entries(colour_map).map(([k, v]) => [k.toLowerCase(), v]));
    words = r.words.map(w => ({ word: norm(w.word), colour: w.colour, label: map[w.colour] ?? null })).filter(w => w.word);
  } else throw new Error("Give the report as `path` (PDF) or `segments`.");
  const colours = {}; for (const w of words) if (w.colour) colours[w.colour] = (colours[w.colour] || 0) + 1;
  const unmapped = Object.keys(colours).filter(c => !(c in Object.fromEntries(Object.entries(colour_map).map(([k, v]) => [k.toLowerCase(), v]))));
  return { tool, source, words, word_count: words.length, colours, unmapped_colours: unmapped, labelled: words.filter(w => w.label != null).length,
    note: unmapped.length ? "Some colours have no label. Map them in colour_map after checking the report's own legend; Quartile does not guess what a colour means." : null };
}

/** Align report words with the manuscript: share of report words inside a matched window of n words (n = 10, 25, 40). */
export function align(reportWords, manuscript, windows = [10, 25, 40]) {
  const m = wordsOf(manuscript), rw = reportWords.map(w => (typeof w === "string" ? w : w.word));
  const out = {};
  for (const n of windows) {
    if (rw.length < n || m.length < n) { out[n] = { window: n, matched_words: 0, report_words: rw.length, share: 0, note: "text shorter than the window" }; continue; }
    const grams = new Map(); for (let i = 0; i + n <= m.length; i++) { const k = m.slice(i, i + n).join(" "); if (!grams.has(k)) grams.set(k, i); }
    const hit = new Array(rw.length).fill(false), pos = new Array(rw.length).fill(-1);
    for (let i = 0; i + n <= rw.length; i++) { const at = grams.get(rw.slice(i, i + n).join(" ")); if (at != null) for (let j = 0; j < n; j++) { hit[i + j] = true; if (pos[i + j] < 0) pos[i + j] = at + j; } }
    const k = hit.filter(Boolean).length;
    out[n] = { window: n, matched_words: k, report_words: rw.length, share: rw.length ? +(k / rw.length).toFixed(4) : 0 };
    if (n === windows[0]) out.positions = pos;
  }
  return out;
}

const splitSentences = t => String(t).replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[\p{Lu}\d(“"])/u).map(s => s.trim()).filter(s => wordsOf(s).length >= 3);
const key = s => wordsOf(s).join(" ");
function jaccard(a, b) { const x = new Set(wordsOf(a)), y = new Set(wordsOf(b)); let i = 0; for (const w of x) if (y.has(w)) i++; return i / (x.size + y.size - i || 1); }

/**
 * Original vs revised: sentence matching with duplicate classes.
 *  kept     — the revised sentence is identical (after normalising case, punctuation and spacing) to its match
 *  changed  — matched (Jaccard ≥ min_similarity) but edited
 *  duplicates — sentences that occur more than once in a version are counted once per class and reported apart
 *               (exact_in_original, exact_in_revised), so a repeated sentence is not counted as several matches
 * With labelled reports for both versions, each matched sentence gets its majority label in each report.
 */
export function compare(original, revised, { min_similarity = 0.5, report_original, report_revised } = {}) {
  const so = splitSentences(original), sr = splitSentences(revised);
  const dup = arr => { const c = new Map(); for (const s of arr) c.set(key(s), (c.get(key(s)) || 0) + 1); return [...c.entries()].filter(([, n]) => n > 1).map(([k, n]) => ({ sentence: k.slice(0, 120), occurrences: n })); };
  const uo = [...new Map(so.map(s => [key(s), s])).values()], ur = [...new Map(sr.map(s => [key(s), s])).values()];
  const used = new Set(), pairs = [];
  for (const o of uo) {
    const exact = ur.findIndex((r, i) => !used.has(i) && key(r) === key(o));
    if (exact >= 0) { used.add(exact); pairs.push({ original: o, revised: ur[exact], class: "kept", similarity: 1 }); continue; }
    let best = -1, bs = 0; ur.forEach((r, i) => { if (used.has(i)) return; const j = jaccard(o, r); if (j > bs) { bs = j; best = i; } });
    if (best >= 0 && bs >= min_similarity) { used.add(best); pairs.push({ original: o, revised: ur[best], class: "changed", similarity: +bs.toFixed(3) }); }
  }
  const kept = pairs.filter(p => p.class === "kept").length, changed = pairs.length - kept;
  const out = { sentences: { original: so.length, revised: sr.length, original_unique: uo.length, revised_unique: ur.length },
    matched: pairs.length, kept, changed, changed_share: pairs.length ? +(100 * changed / pairs.length).toFixed(2) : null,
    unmatched_original: uo.length - pairs.length, unmatched_revised: ur.length - pairs.length,
    duplicates: { exact_in_original: dup(so), exact_in_revised: dup(sr) }, min_similarity };
  if (report_original && report_revised) {
    const lab = (rep, text) => { const a = align(rep, text, [10]), pos = a.positions || [], m = wordsOf(text), byPos = new Map(); pos.forEach((p, i) => { if (p >= 0) byPos.set(p, rep[i].label); }); return { m, byPos }; };
    const LO = lab(report_original, original), LR = lab(report_revised, revised);
    const labelOf = (L, s) => { const w = wordsOf(s), n = w.length; for (let i = 0; i + n <= L.m.length; i++) if (L.m[i] === w[0] && L.m.slice(i, i + n).join(" ") === w.join(" ")) { const c = {}; for (let j = i; j < i + n; j++) { const l = L.byPos.get(j); if (l != null) c[l] = (c[l] || 0) + 1; } const top = Object.entries(c).sort((x, y) => y[1] - x[1])[0]; return top ? top[0] : null; } return null; };
    const table = {};
    for (const p of pairs) { p.label_original = labelOf(LO, p.original); p.label_revised = labelOf(LR, p.revised); const k = `${p.class}: ${p.label_original ?? "unaligned"} → ${p.label_revised ?? "unaligned"}`; table[k] = (table[k] || 0) + 1; }
    out.label_transitions = table;
    const keptAligned = pairs.filter(p => p.class === "kept" && p.label_original && p.label_revised);
    out.instability_on_unchanged_text = { n: keptAligned.length, flipped: keptAligned.filter(p => p.label_original !== p.label_revised).length,
      note: "Sentences that did not change but got a different label measure the detector's instability, not anything about the text." };
  }
  out.pairs = pairs.map(p => ({ class: p.class, similarity: p.similarity, original: p.original.slice(0, 200), revised: p.revised.slice(0, 200), label_original: p.label_original, label_revised: p.label_revised }));
  return out;
}
export default { ingest, align, compare, pdfColouredWords, wordsOf };
