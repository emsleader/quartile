// Track Changes import (D10): reads a .docx with WordprocessingML revisions and rebuilds the original and the
// revised text separately, paragraph by paragraph, with every revision element counted: w:ins, w:del, w:moveFrom,
// w:moveTo, w:rPrChange, w:pPrChange; comments; contributors (w:author, w:date); paragraph ids (w14:paraId);
// sections (headings); tables; references. The file is never changed; its SHA-256 and the document part's SHA-256
// are recorded. Two untracked versions can be compared the same way (compareVersions).
import fs from "node:fs";
import crypto from "node:crypto";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { diffWordsWithSpace } from "diff";

const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: "@", trimValues: false, parseTagValue: false });
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const tagOf = node => Object.keys(node).find(k => k !== ":@");
const attrs = node => node[":@"] || {};
const LIMIT = { bytes: 60 * 1024 * 1024, partBytes: 80 * 1024 * 1024, entries: 2000 };

async function openDocx(input) {
  const buf = Buffer.isBuffer(input) ? input : fs.readFileSync(input);
  if (buf.length > LIMIT.bytes) throw Object.assign(new Error("File too large for import."), { code: "E_LIMIT" });
  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files); if (names.length > LIMIT.entries) throw Object.assign(new Error("Too many parts in the archive."), { code: "E_LIMIT" });
  if (names.some(n => n.includes("..") || n.startsWith("/"))) throw Object.assign(new Error("Unsafe path inside the archive."), { code: "E_PATH" });
  const read = async n => { const f = zip.file(n); if (!f) return null; const s = await f.async("string"); if (s.length > LIMIT.partBytes) throw Object.assign(new Error("Archive part too large (possible zip bomb)."), { code: "E_LIMIT" }); return s; };
  const doc = await read("word/document.xml"); if (!doc) throw Object.assign(new Error("Not a Word document: word/document.xml missing."), { code: "E_SCHEMA" });
  return { buf, doc, comments: await read("word/comments.xml"), macros: names.some(n => /vbaProject\.bin$/i.test(n)) };
}

/** Walk a paragraph and collect text for the original (deleted + unchanged) and revised (inserted + unchanged) views. */
function walkParagraph(pNodes, counts, people) {
  let orig = "", rev = "", changed = false, fmt = false, moved = false; const comments = [], contributors = new Set();
  const visit = (nodes, mode) => {
    for (const n of nodes) {
      const t = tagOf(n); if (!t) continue; const kids = n[t], a = attrs(n);
      if (t === "#text") continue;
      if (t === "w:ins" || t === "w:moveTo") { counts[t === "w:ins" ? "ins" : "moveTo"]++; changed = true; if (t === "w:moveTo") moved = true; if (a["@w:author"]) { contributors.add(a["@w:author"]); people.add(a["@w:author"]); } visit(kids, "ins"); continue; }
      if (t === "w:del" || t === "w:moveFrom") { counts[t === "w:del" ? "del" : "moveFrom"]++; changed = true; if (t === "w:moveFrom") moved = true; if (a["@w:author"]) { contributors.add(a["@w:author"]); people.add(a["@w:author"]); } visit(kids, "del"); continue; }
      if (t === "w:rPrChange") { counts.rPrChange++; fmt = true; if (a["@w:author"]) people.add(a["@w:author"]); continue; }
      if (t === "w:pPrChange") { counts.pPrChange++; fmt = true; if (a["@w:author"]) people.add(a["@w:author"]); continue; }
      if (t === "w:commentRangeStart") { comments.push(a["@w:id"]); continue; }
      if (t === "w:t" || t === "w:delText" || t === "w:instrText") {
        if (t === "w:instrText") continue;
        const s = (kids || []).map(k => k["#text"] ?? "").join("");
        if (mode !== "ins") orig += s; if (mode !== "del") rev += s; continue;
      }
      if (t === "w:tab") { if (mode !== "ins") orig += "\t"; if (mode !== "del") rev += "\t"; continue; }
      if (t === "w:br" || t === "w:cr") { if (mode !== "ins") orig += "\n"; if (mode !== "del") rev += "\n"; continue; }
      if (t === "w:p" || t === "w:tbl") continue; // nested paragraphs (text boxes) are walked separately
      if (Array.isArray(kids)) visit(kids, mode);
    }
  };
  visit(pNodes, "both");
  return { orig, rev, changed: changed && orig !== rev, formatting: fmt, moved, comments, contributors: [...contributors] };
}

function styleOf(pNodes) {
  const pPr = pNodes.find(n => tagOf(n) === "w:pPr"); if (!pPr) return null;
  const st = pPr["w:pPr"].find(n => tagOf(n) === "w:pStyle"); return st ? attrs(st)["@w:val"] : null;
}

export async function parseTracked(input, { document_id } = {}) {
  const { buf, doc, comments: cxml, macros } = await openDocx(input);
  const tree = parser.parse(doc), counts = { ins: 0, del: 0, moveFrom: 0, moveTo: 0, rPrChange: 0, pPrChange: 0 }, people = new Set();
  const paragraphs = []; let section = "front", inRefs = false;
  const walk = (nodes, ctx) => {
    for (const n of nodes) {
      const t = tagOf(n); if (!t || t === "#text") continue;
      if (t === "w:p") {
        const kids = n[t], r = walkParagraph(kids, counts, people), style = styleOf(kids) || "", text = r.rev.trim() || r.orig.trim();
        const isHeading = /^(Heading|Title)/i.test(style) || (/^\d+(\.\d+)*\.?\s+\S/.test(text) && text.length < 120 && !/[.;:]$/.test(text));
        if (isHeading && text) { section = text.replace(/^\d+(\.\d+)*\.?\s+/, "").toLowerCase().slice(0, 80); inRefs = /^(references|bibliography|reference list)$/i.test(section); }
        paragraphs.push({ index: paragraphs.length, para_id: attrs(n)["@w14:paraId"] || null, style, section, heading: isHeading, in_table: ctx.table, reference: inRefs && !isHeading, original: r.orig, revised: r.rev, text_changed: r.changed, formatting_changed: r.formatting, moved: r.moved, comments: r.comments, contributors: r.contributors });
        continue;
      }
      if (t === "w:tbl") { walk(n[t], { ...ctx, table: true }); continue; }
      if (Array.isArray(n[t])) walk(n[t], ctx);
    }
  };
  walk(tree, { table: false });
  // comments
  const commentText = {};
  if (cxml) for (const c of (parser.parse(cxml).find(n => tagOf(n) === "w:comments")?.["w:comments"] || [])) {
    if (tagOf(c) !== "w:comment") continue; const a = attrs(c); let s = ""; const v = ns => ns.forEach(x => { const t = tagOf(x); if (t === "w:t") s += (x[t] || []).map(k => k["#text"] ?? "").join(""); else if (Array.isArray(x[t])) v(x[t]); }); v(c["w:comment"]);
    commentText[a["@w:id"]] = { author: a["@w:author"] || null, date: a["@w:date"] || null, text: s };
  }
  paragraphs.forEach(p => { p.comments = p.comments.map(id => ({ id, ...(commentText[id] || {}) })); });
  const changedText = paragraphs.filter(p => p.text_changed);
  return {
    kind: "tracked_import", document_id: document_id || null, file_sha256: sha(buf), document_xml_sha256: sha(doc), macros_present: macros,
    counts: { insertion_elements: counts.ins, deletion_elements: counts.del, move_from: counts.moveFrom, move_to: counts.moveTo, character_formatting_changes: counts.rPrChange, paragraph_formatting_changes: counts.pPrChange,
      paragraphs: paragraphs.length, paragraphs_with_text_changes: changedText.length, changed_reference_paragraphs: changedText.filter(p => p.reference).length, changed_table_paragraphs: changedText.filter(p => p.in_table).length, changed_body_paragraphs_before_references: changedText.filter(p => !p.reference && !p.in_table).length, comments: Object.keys(commentText).length },
    contributors: [...people], original_text: paragraphs.map(p => p.original).join("\n"), revised_text: paragraphs.map(p => p.revised).join("\n"), paragraphs,
    note: "Counts are of WordprocessingML elements in this file. They show what the file records, not who wrote each passage.",
  };
}

/** Edit pairs: one per changed sentence-sized region, with context. */
export function extractPairs(imported) {
  const pairs = [];
  for (const p of imported.paragraphs.filter(x => x.text_changed)) {
    const parts = diffWordsWithSpace(p.original, p.revised);
    // group neighbouring changes into one region with their sentence context
    const sentOf = (t, i) => { const s = t.lastIndexOf(". ", i) + 1, e = t.indexOf(". ", i); return [s ? s + 1 : 0, e < 0 ? t.length : e + 1]; };
    let oPos = 0, rPos = 0; const regions = [];
    for (const d of parts) {
      if (!d.added && !d.removed) { oPos += d.value.length; rPos += d.value.length; continue; }
      const last = regions[regions.length - 1];
      if (last && oPos - last.oEnd < 25) { if (d.removed) { last.oEnd = oPos + d.value.length; } else last.rEnd = rPos + d.value.length; }
      else regions.push({ oStart: oPos, oEnd: oPos + (d.removed ? d.value.length : 0), rStart: rPos, rEnd: rPos + (d.added ? d.value.length : 0) });
      if (d.removed) oPos += d.value.length; else rPos += d.value.length;
    }
    for (const g of regions) {
      const [os, oe] = sentOf(p.original, g.oStart), [rs, re] = sentOf(p.revised, g.rStart);
      pairs.push({ paragraph: p.index, para_id: p.para_id, section: p.section, in_table: p.in_table, reference: p.reference, moved: !!p.moved, original: p.original.slice(os, Math.max(oe, g.oEnd)).trim(), revised: p.revised.slice(rs, Math.max(re, g.rEnd)).trim(), removed: p.original.slice(g.oStart, g.oEnd).trim(), added: p.revised.slice(g.rStart, g.rEnd).trim(), contributors: p.contributors, comments: p.comments.map(c => c.text).filter(Boolean) });
    }
  }
  // the same sentence pair can come from neighbouring regions: keep one
  const seen = new Set(); return pairs.filter(x => { const k = [x.paragraph, x.removed, x.added].join("\u0000"); return seen.has(k) ? false : seen.add(k); });
}

const FUNC = new Set("a an the of to in on at by for with from and or but as that which who is are was were be been has have had it its this these those their our we i not no".split(" "));
const words = t => (String(t).toLowerCase().match(/[\p{L}\p{N}'-]+/gu) || []);
/** Category of an edit: formatting | reference | grammatical | lexical | conceptual_clarification | structural | substantive, with tags. */
export function classify(pair) {
  const tags = [], o = pair.original, r = pair.revised, rem = words(pair.removed), add = words(pair.added);
  if (pair.reference) return { category: "reference", tags };
  if (pair.moved) return { category: "structural", tags: ["move"] };
  const numsO = (o.match(/\d+(?:[.,]\d+)*/g) || []).join(" "), numsR = (r.match(/\d+(?:[.,]\d+)*/g) || []).join(" ");
  const neg = t => (t.match(/\b(not|no|never|none|without|cannot)\b/gi) || []).length;
  if (/\b(was|were|is|are|been|be)\s+(\w+ly\s+)?\w+(ed|en|t)\b/i.test(pair.removed || o) && /\b(we|I)\s+\w+/i.test(pair.added || r) && !/\b(we|I)\b/i.test(pair.removed)) tags.push("agency_active_voice");
  if (/^,$/.test(pair.added.trim()) || (/,\s+(and|or)\s/.test(r) && !/,\s+(and|or)\s/.test(o))) tags.push("serial_comma");
  if (rem.length === 1 && add.length === 1 && rem[0] !== add[0] && rem[0].replace(/z/g, "s").replace(/or$/, "our") === add[0].replace(/z/g, "s").replace(/or$/, "our")) tags.push("spelling");
  if (add.length < rem.length) tags.push("concision");
  // a whole sentence removed, or a disclosure, positionality, limitation, funding or conflict statement changed, is
  // a change of content, never a style preference (it must not teach "concision")
  const DISC = /\b(first|second|corresponding) author\b|\bauthors? (works?|is|are|declares?|reports?)\b|\bconflicts? of interest\b|\bcompeting interests?\b|\bfund(ed|ing)\b|\bpositionality\b|\blimitations?\b|\bcannot\b|\bethic(s|al)\b|\bconsent\b|\bdisclos/i;
  const wholeSentenceRemoved = rem.length >= 5 && /[.!?]\s*$/.test(pair.removed.trim()) && /^\s*\p{Lu}/u.test(pair.removed) && !add.length;
  if (DISC.test(pair.removed || "") || DISC.test(pair.added || "")) tags.push("disclosure_or_limitation");
  if (wholeSentenceRemoved) tags.push("sentence_removed");
  if (tags.includes("disclosure_or_limitation") || wholeSentenceRemoved) return { category: "substantive", tags: tags.filter(t => t !== "concision") };
  if (numsO !== numsR || neg(o) !== neg(r) || add.length > 25) return { category: "substantive", tags };
  if (!rem.length && !add.length) return { category: "grammatical", tags: [...tags, "punctuation"] }; // punctuation only
  if (tags.includes("spelling") || [...rem, ...add].every(w => FUNC.has(w))) return { category: "grammatical", tags };
  const contentRem = rem.filter(w => !FUNC.has(w)), contentAdd = add.filter(w => !FUNC.has(w));
  if (tags.includes("agency_active_voice")) return { category: "grammatical", tags };
  // a term made more specific: a short expression expanded into a longer noun phrase, or a qualifier added
  if (contentAdd.length > contentRem.length && contentRem.length <= 2 && contentAdd.length - contentRem.length <= 6) return { category: "conceptual_clarification", tags };
  return { category: "lexical", tags };
}

/** Compare two untracked versions (original and revised .docx or text). */
export async function compareVersions(a, b) {
  const text = async x => typeof x === "string" && !/\.docx$/i.test(x) ? x : (await parseTracked(x)).revised_text;
  const A = (await text(a)).split(/\n/), B = (await text(b)).split(/\n/), paragraphs = [];
  const n = Math.max(A.length, B.length);
  for (let i = 0; i < n; i++) paragraphs.push({ index: i, para_id: null, style: "", section: "body", heading: false, in_table: false, reference: false, original: A[i] || "", revised: B[i] || "", text_changed: (A[i] || "") !== (B[i] || ""), formatting_changed: false, comments: [], contributors: [] });
  return { kind: "version_comparison", paragraphs, note: "Paragraphs are aligned by position; insert or delete whole paragraphs only at the end for exact pairing." };
}
export default { parseTracked, extractPairs, classify, compareVersions };
