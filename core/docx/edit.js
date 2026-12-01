// Format-preserving DOCX output (REV-03, REV-05, REV-06). Accepted passage replacements are written at XML level
// into a COPY of the original .docx: the paragraph keeps its properties and the first run's formatting; tables,
// headings, equations and every other part are copied byte for byte. File properties (docProps) are never touched:
// no author, date or editing time is written (REV-05). With tracked: true the change is recorded as w:del / w:ins
// with the actual contributor's name (REV-06). A paragraph whose text cannot be matched exactly is left unchanged and
// reported; a plain-text reconstruction is never presented as a Word revision.
import fs from "node:fs";
import JSZip from "jszip";

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unesc = s => String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const textOfPara = p => [...p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:t\/>/g)].map(m => unesc(m[1] || "")).join("");
const norm = s => s.replace(/\s+/g, " ").trim();

/**
 * replacements: [{ original, replacement, contributor }] (whole-paragraph texts).
 * Returns { buffer, applied: [...], not_found: [...] }.
 */
export async function applyToDocx(input, replacements, { tracked = false, date = new Date().toISOString().replace(/\.\d+Z$/, "Z") } = {}) {
  const buf = Buffer.isBuffer(input) ? input : fs.readFileSync(input), zip = await JSZip.loadAsync(buf);
  let xml = await zip.file("word/document.xml").async("string"); const applied = [], notFound = [];
  let revId = 9000;
  for (const r of replacements) {
    let done = false;
    xml = xml.replace(/<w:p(?:\s[^>]*)?>(?:(?!<w:p[\s>])[\s\S])*?<\/w:p>/g, p => {
      if (done || norm(textOfPara(p)) !== norm(r.original)) return p;
      if (/<w:ins\b|<w:del\b/.test(p)) return p; // already tracked: leave for the author
      const pPr = (p.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [""])[0], open = p.match(/^<w:p(?:\s[^>]*)?>/)[0];
      const rPr = (p.match(/<w:r(?:\s[^>]*)?>\s*(<w:rPr>[\s\S]*?<\/w:rPr>)/) || [, ""])[1];
      const runs = p.slice(open.length + pPr.length, -"</w:p>".length);
      const newRun = `<w:r>${rPr}<w:t xml:space="preserve">${esc(r.replacement)}</w:t></w:r>`;
      done = true;
      if (!tracked) return `${open}${pPr}${newRun}</w:p>`;
      const who = esc(r.contributor || "editor"), del = runs.replace(/<w:t(\s[^>]*)?>/g, "<w:delText$1>").replace(/<\/w:t>/g, "</w:delText>");
      return `${open}${pPr}<w:del w:id="${revId++}" w:author="${who}" w:date="${date}">${del}</w:del><w:ins w:id="${revId++}" w:author="${who}" w:date="${date}">${newRun}</w:ins></w:p>`;
    });
    (done ? applied : notFound).push({ original: r.original.slice(0, 120) });
  }
  zip.file("word/document.xml", xml); // every other part, including docProps, is copied unchanged
  const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return { buffer: out, applied, not_found: notFound };
}
export default { applyToDocx };
