// Office Math (OMML) extraction from .docx. Converts each m:oMath in word/document.xml into a linear expression with
// its paragraph and surrounding text, so formal claims can be written from the author's own equations. The output is
// a transcription for a person to check against the rendered document; it is never fed to the counterexample search
// until someone has confirmed it (status "unverified" until then).
import fs from "node:fs";
import crypto from "node:crypto";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";

const P = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: "@", trimValues: false });
const tag = n => Object.keys(n).find(k => k !== ":@");
const kids = n => { const v = n[tag(n)]; return Array.isArray(v) ? v : []; };
const child = (n, t) => kids(n).find(c => tag(c) === t);
const textOf = n => { const t = tag(n); if (t === "#text") return String(n["#text"]); return kids(n).map(textOf).join(""); };
const NARY = { "∑": "sum", "∏": "prod", "∫": "int", "⋃": "union", "⋂": "intersection" };
const OPS = { "−": "-", "–": "-", "×": "*", "·": "*", "⋅": "*", "÷": "/", "≤": "<=", "≥": ">=", "≠": "!=", "∙": "*" };
const balancedGroup = s => { if (!/^\(.*\)$/.test(s)) return false; let d = 0; for (let i = 0; i < s.length; i++) { d += s[i] === "(" ? 1 : s[i] === ")" ? -1 : 0; if (d === 0 && i < s.length - 1) return false; } return true; };
const wrap = s => /^[\w.′']+$/.test(s) || balancedGroup(s) ? s : `(${s})`;

function lin(nodes) { return (nodes || []).map(node).join(""); }
function node(n) {
  const t = tag(n), c = kids(n), g = name => lin(kids(child(n, name) || { x: [] }));
  switch (t) {
    case "m:r": return (c.filter(x => tag(x) === "m:t").map(textOf).join(""));
    case "m:f": return `${wrap(g("m:num"))}/${wrap(g("m:den"))}`;
    case "m:sSup": return `${wrap(g("m:e"))}^${wrap(g("m:sup"))}`;
    case "m:sSub": return `${g("m:e")}_${wrap(g("m:sub")).replace(/^\((.*)\)$/, "{$1}")}`;
    case "m:sSubSup": return `${g("m:e")}_${wrap(g("m:sub")).replace(/^\((.*)\)$/, "{$1}")}^${wrap(g("m:sup"))}`;
    case "m:sPre": return `{}_${wrap(g("m:sub"))}^${wrap(g("m:sup"))}${g("m:e")}`;
    case "m:rad": { const deg = g("m:deg"); return deg ? `root(${deg}, ${g("m:e")})` : `sqrt(${g("m:e")})`; }
    case "m:d": {
      const pr = child(n, "m:dPr"), at = k => { const x = pr && kids(pr).find(y => tag(y) === k); return x && x[":@"] && x[":@"]["@m:val"]; };
      const beg = at("m:begChr") ?? "(", end = at("m:endChr") ?? ")", sep = at("m:sepChr") ?? ",";
      return beg + c.filter(x => tag(x) === "m:e").map(x => lin(kids(x))).join(sep) + end;
    }
    case "m:nary": {
      const pr = child(n, "m:naryPr"), chr = pr && kids(pr).find(y => tag(y) === "m:chr"), sym = (chr && chr[":@"]?.["@m:val"]) || "∫";
      const sub = g("m:sub"), sup = g("m:sup");
      return `${NARY[sym] || sym}${sub ? `_{${sub}}` : ""}${sup ? `^{${sup}}` : ""}(${g("m:e")})`;
    }
    case "m:func": return `${g("m:fName").trim()}(${g("m:e")})`;
    case "m:limLow": return `${g("m:e")}_{${g("m:lim")}}`;
    case "m:limUpp": return `${g("m:e")}^{${g("m:lim")}}`;
    case "m:acc": case "m:bar": case "m:groupChr": case "m:box": case "m:borderBox": case "m:phant": return g("m:e");
    case "m:eqArr": return c.filter(x => tag(x) === "m:e").map(x => lin(kids(x))).join("; ");
    case "m:m": return "[" + c.filter(x => tag(x) === "m:mr").map(r => "[" + kids(r).filter(x => tag(x) === "m:e").map(x => lin(kids(x))).join(", ") + "]").join(", ") + "]";
    case "m:e": case "m:oMath": case "m:num": case "m:den": case "m:sup": case "m:sub": case "m:deg": case "m:fName": case "m:lim": return lin(c);
    case "m:oMathPara": return c.filter(x => tag(x) === "m:oMath").map(x => lin(kids(x))).join("; ");
    case "#text": return "";
    default: return t?.startsWith("m:") && !/Pr$/.test(t) ? lin(c) : "";
  }
}

/** Normalised form for the expression parser (unicode operators to ASCII; subscripts kept as names). */
export function normalise(s) {
  let x = String(s); for (const [k, v] of Object.entries(OPS)) x = x.split(k).join(v);
  return x.replace(/_\{([^{}]+)\}/g, (m, a) => "_" + a.replace(/[^\w]/g, "")).replace(/\s+/g, " ").trim();
}

function walk(nodes, out, ctx) {
  for (const n of nodes || []) {
    const t = tag(n);
    if (t === "w:p") {
      ctx.para++; const pi = ctx.para, before = out.length;
      walk(kids(n), out, ctx);
      const text = kids(n).map(x => { const tt = tag(x); return tt === "m:oMath" || tt === "m:oMathPara" ? "⟨EQ⟩" : textOf(x); }).join("").replace(/\s+/g, " ").trim();
      for (let i = before; i < out.length; i++) if (out[i].paragraph === pi) out[i].context = text.slice(0, 400);
      continue;
    }
    if (t === "m:oMath" || t === "m:oMathPara") {
      const linear = node(n).replace(/\s+/g, " ").trim(); if (!linear) continue;
      out.push({ eq_id: `EQ-${String(out.length + 1).padStart(3, "0")}`, paragraph: ctx.para, display: t === "m:oMathPara", linear, normalised: normalise(linear), status: "unverified", sha256: crypto.createHash("sha256").update(linear).digest("hex").slice(0, 16) });
      continue;
    }
    walk(kids(n), out, ctx);
  }
}

/** Extract every Office Math object from a .docx (path or Buffer). Text-only equations (typed as ordinary text) are not OMML and are not found here. */
export async function extractEquations(input) {
  const buf = Buffer.isBuffer(input) ? input : fs.readFileSync(input);
  const zip = await JSZip.loadAsync(buf), xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new Error("not a .docx: word/document.xml missing");
  const out = []; walk(P.parse(xml), out, { para: 0 });
  return { file_sha256: crypto.createHash("sha256").update(buf).digest("hex"), equations: out, count: out.length,
    note: "Transcriptions for manual checking against the rendered document. Mark each as verified (or correct it) before writing a formal claim; unverified equations are never stress-tested." };
}
export default { extractEquations, normalise };
