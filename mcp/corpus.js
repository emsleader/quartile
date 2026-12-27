// Quartile corpus: a private, local library of full-text Q1 papers (PDF, DOCX, Markdown or text) in a folder on the
// user's own computer. Quartile downloads open-access articles into it, extracts and measures every section, and
// compares manuscripts with the result. Full texts never leave the folder; only measurements are written to
// corpus-profile.json inside it.
import fs from "fs";
import path from "path";
import L from "../core/lib.js";
import SM from "../core/stylemetrics.js";
import { fileURLToPath } from "node:url";
import Benchmark from "../core/benchmark.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OA_KEY = () => process.env.OPENALEX_API_KEY ? "api_key=" + encodeURIComponent(process.env.OPENALEX_API_KEY) + "&" : ""; // required by OpenAlex since 13 Feb 2026 (free key)
const ROLES = ["abstract", "introduction", "literature", "methods", "results", "discussion", "conclusion"];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const safe = s => String(s).replace(/^https?:\/\/doi\.org\//, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 120);
const job = { running: false, phase: "idle", done: 0, total: 0, log: [], startedAt: null, error: null };
const say = m => { if (!m.startsWith("skip ")) console.error("[corpus]",m); job.log.push(new Date().toISOString().slice(11, 19) + " " + m); if (job.log.length > 60) job.log.shift(); };

import { atomic, read, isolate } from "./checkpoints.js";
function folder() {
  let dir = process.env.QUARTILE_CORPUS_DIR || process.env.QUARTILE_CORPUS;
  if (!dir || dir.startsWith("$"+"{")) dir = null;
  if (!dir) return null;
  const f = path.resolve(dir);
  for (const d of ["pdf","text","measures"]) fs.mkdirSync(path.join(f,d),{recursive:true});
  return f;
}
const indexPath = f => path.join(f, "corpus-index.json");
function readIndex(f) { return read(indexPath(f),{papers:[]}); }
function writeIndex(f, idx) { atomic(indexPath(f),JSON.stringify(idx)); }

// ---------- text extraction ----------
let pdfjs = null;
async function pdfToText(file) {
  if (!pdfjs) { const warn = console.warn, log = console.log; console.warn = () => {}; console.log = () => {}; pdfjs = (await import("pdfjs-dist/legacy/build/pdf.js")).default; console.warn = warn; console.log = log; }
  const data = new Uint8Array(fs.readFileSync(file));
  const pdf = await pdfjs.getDocument({ data, disableFontFace: true, isEvalSupported: false, useSystemFonts: false, stopAtErrors: false, maxImageSize: 1, verbosity: 0 }).promise, lines = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n), tc = await page.getTextContent(), rows = new Map();
    tc.items.forEach(it => { if (!it.str || !it.str.trim()) return; const y = Math.round(it.transform[5]), h = Math.abs(it.transform[3]) || it.height; const k = [...rows.keys()].find(z => Math.abs(z - y) <= 2) ?? y; const r = rows.get(k) || { y: k, h: 0, parts: [] }; r.parts.push({ x: it.transform[4], s: it.str }); r.h = Math.max(r.h, h); rows.set(k, r); });
    const vh = (page.view && page.view[3]) || 842; page.cleanup();
    [...rows.values()].sort((a, b) => b.y - a.y).forEach(r => lines.push({ page: n, x: Math.min(...r.parts.map(p => p.x)), y: r.y, edge: r.y > vh * 0.92 || r.y < vh * 0.08, h: r.h, t: r.parts.sort((a, b) => a.x - b.x).map(p => p.s).join(" ").replace(/\s+/g, " ").trim() }));
  }
  await pdf.destroy();
  const hs = lines.map(l => l.h).sort((a, b) => a - b), body = hs[Math.floor(hs.length / 2)] || 10, freq = new Map();
  const xs = new Map(); lines.forEach(l => { const k = Math.round(l.x); xs.set(k, (xs.get(k) || 0) + 1); }); const left = +([...xs.entries()].sort((a, b) => b[1] - a[1])[0] || [0])[0];
  lines.forEach(l => { const k = l.t.replace(/\d+/g, "#"); freq.set(k, (freq.get(k) || 0) + 1); });
  const out = []; let prev = null, para = ""; const flush = () => { if (para.trim()) out.push(para.trim(), ""); para = ""; };
  const HEAD = /^(\d+(\.\d+)*\.?\s+)?(abstract|introduction|literature review|theory|theoretical|background|hypothes|data|method|methodology|research design|sample|results|findings|empirical|analysis|discussion|conclusions?|implications|limitations|references|bibliography)\b/i;
  for (const l of lines) {
    if ((l.edge && /^\d{1,4}$/.test(l.t)) || (l.edge && pdf.numPages > 3 && freq.get(l.t.replace(/\d+/g, "#")) >= pdf.numPages * 0.5)) continue; // page numbers and running headers sit at the page edges
    const big = l.h >= body * 1.12 && l.t.split(" ").length <= 14 && !/[.,;]$/.test(l.t);
    if ((big || (HEAD.test(l.t) && l.t.split(" ").length <= 10 && !/[.,;]$/.test(l.t)))) { flush(); out.push("# " + l.t, ""); prev = null; continue; }
    const gap = prev && prev.page === l.page ? prev.y - l.y : 0;
    const indent = l.x > left + body * 0.8 && l.x < left + body * 4;
    if (prev && (gap > body * 1.9 || (/[.!?:]$/.test(prev.t) && (gap > body * 1.45 || indent)))) flush();
    para = /-$/.test(para) && /^[a-z]/.test(l.t) ? para.slice(0, -1) + l.t : (para ? para + " " : "") + l.t;
    prev = l;
  }
  flush();
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
async function docxToText(file) {
  const mammoth = (await import("mammoth")).default; const r = await mammoth.convertToMarkdown({ path: file });
  return r.value.replace(/^(#{1,6})\s*\*\*(.*?)\*\*\s*$/gm, "$1 $2").replace(/\\([.#()\-_*\[\]])/g, "$1");
}
async function fileText(file) {
  const root = folder();
  const cache = root && path.resolve(file).startsWith(root + path.sep)
    ? path.join(root,"text",path.relative(root,file) + ".txt") : file + ".quartile.txt";
  if (fs.existsSync(cache) && fs.statSync(cache).mtimeMs >= fs.statSync(file).mtimeMs) return fs.readFileSync(cache, "utf8");
  const ext = path.extname(file).toLowerCase();
  const t = ext === ".pdf" ? await pdfToText(file) : ext === ".docx" ? await docxToText(file) : fs.readFileSync(file, "utf8");
  atomic(cache, t); return t;
}

// ---------- measurement of one paper ----------
function measurePaper(text) {
  const d = L.parse(text), out = { roles: {}, totalWords: 0 };
  const body = d.sections.filter(s => !["references", "declarations"].includes(s.role));
  const words = t => (t.match(/[\p{L}\p{N}'’-]+/gu) || []).length;
  body.forEach(s => { s.text = s.paras.map(id => d.byId(id)).filter(p => !p.isTable).map(p => p.text).join("\n\n"); s.w = words(s.text); out.totalWords += s.w; });
  for (const role of ROLES) {
    const secs = body.filter(s => s.role === role); if (!secs.length) continue;
    const text = secs.map(s => s.text).join("\n\n"), paras = secs.flatMap(s => s.paras.map(id => d.byId(id)).filter(p => !p.isTable && !p.isHeading));
    const w = words(text); if (w < 40) continue;
    const m = SM.measure(text), cites = L.Core.citations(text).filter(c => !c.startsWith("10.")).length;
    out.roles[role] = { words: w, share: 0, paragraphs: paras.length, paragraphWords: +(w / Math.max(paras.length, 1)).toFixed(1), citationsPer1k: +(1000 * cites / w).toFixed(2),
      meanSentence: m.meanSentence, longSentenceShare: m.longSentenceShare, weShare: m.weShare, passiveShare: m.passiveShare, hedgesPer100: m.hedgesPer100, causalPer100: m.causalPer100, stockPer1k: m.stockPer1k,
      paragraphMoves: role === "introduction" ? paras.slice(0, 8).map(p => SM.measure(p.text.split(/(?<=[.!?])\s/)[0] || p.text).firstMove).join(">") : undefined };
  }
  for (const r of Object.keys(out.roles)) out.roles[r].share = +(out.roles[r].words / Math.max(out.totalWords, 1)).toFixed(3);
  out.refs = d.paras.filter(p => p.isRef).length; out.recognised = Object.keys(out.roles).length;
  return out;
}
const KEYS = ["words", "share", "paragraphs", "paragraphWords", "citationsPer1k", "meanSentence", "longSentenceShare", "weShare", "passiveShare", "hedgesPer100", "causalPer100", "stockPer1k"];
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return +(s[lo] + (s[hi] - s[lo]) * (i - lo)).toFixed(3); };
function summarise(papers) {
  const res = { n: papers.length, totalWords: { p25: q(papers.map(p => p.m.totalWords), .25), median: q(papers.map(p => p.m.totalWords), .5), p75: q(papers.map(p => p.m.totalWords), .75) }, references: { median: q(papers.map(p => p.m.refs), .5) }, roles: {} };
  for (const role of ROLES) {
    const rows = papers.map(p => p.m.roles[role]).filter(Boolean); if (rows.length < 5) continue;
    const r = { present: +(rows.length / papers.length).toFixed(3) };
    KEYS.forEach(k => { const v = rows.map(x => x[k]).filter(x => typeof x === "number"); r[k] = { p25: q(v, .25), median: q(v, .5), p75: q(v, .75) }; });
    if (role === "introduction") { const c = {}; rows.forEach(x => { const f = (x.paragraphMoves || "").split(">")[0]; if (f) c[f] = (c[f] || 0) + 1; }); r.firstParagraphMove = Object.fromEntries(Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(v / rows.length).toFixed(3)])); }
    res.roles[role] = r;
  }
  return res;
}

// ---------- building the corpus ----------
const FIELDS = {
  finance: j => (j.c || []).some(c => c[0] === "Finance" && c[1] === "1"),
  small_business: j => /small business|entrepreneur|ventur|family business|smes?\b/i.test(j.t) && j.q === "Q1",
  management: j => (j.c || []).some(c => ["Strategy and Management", "Organizational Behavior and Human Resource Management", "Management of Technology and Innovation"].includes(c[0]) && c[1] === "1") && !/small business|entrepreneur|ventur|family business/i.test(j.t) && !(j.c || []).some(c => c[0] === "Finance")
};
const LICENSES = ["cc-by", "cc-by-sa", "cc0", "public-domain", "cc-by-nc", "cc-by-nd", "cc-by-nc-sa", "cc-by-nc-nd"];
const PACE = +process.env.QUARTILE_DOWNLOAD_PACE_MS || 2000; // pause between two downloads of a topic set
let OA_FAIL = 0;
async function getJSON(url) { for (let i = 0; i < 4; i++) { try { const r = await fetch(url, { headers: { "User-Agent": "Quartile corpus builder (https://github.com/emsleader/quartile)" } }); if (r.ok) { OA_FAIL = 0; return r.json(); }
  if ([401, 403, 409, 429].includes(r.status)) { OA_FAIL++; say(`OpenAlex refused the request (HTTP ${r.status})` + (process.env.OPENALEX_API_KEY ? ": daily budget used up or key invalid" : ": set a free OPENALEX_API_KEY (required since February 2026)")); if (OA_FAIL >= 3) throw new Error("OpenAlex is refusing requests" + (process.env.OPENALEX_API_KEY ? " (daily budget used up?)" : "; set OPENALEX_API_KEY, a free key from openalex.org/settings/api")); return null; } } catch (e) { if (/OpenAlex is refusing/.test(e.message)) throw e; } await sleep(1500 * (i + 1)); } return null; }
async function download(url, file) {
  try {
    const r = await fetch(url,{redirect:"follow",signal:AbortSignal.timeout(60000),headers:{"User-Agent":"Mozilla/5.0 (Quartile research corpus; open-access text and data mining)",Accept:"application/pdf,*/*"}});
    if (!r.ok) { await r.body?.cancel(); return "http " + r.status; }
    const chunks = []; let size = 0;
    for await (const chunk of r.body) {
      size += chunk.length;
      if (size > 30000000) return "too large";
      chunks.push(chunk);
    }
    const buf = Buffer.concat(chunks);
    if (buf.length < 20000 || buf.slice(0, 5).toString() !== "%PDF-") return "not a pdf"; if (buf.length > 30e6) return "too large";
    atomic(file, buf); return "ok";
  } catch (e) { return "error " + (e.name || ""); }
}
async function build({ target = 500, fields = Object.keys(FIELDS), perJournal = 6, fromYear = 2019, newest = false, licenses = LICENSES } = {}) {
  const f = folder(); if (!f) throw new Error(status().note);
  if (job.running) return status();
  Object.assign(job, { running: true, phase: "downloading", done: 0, total: target, log: [], startedAt: new Date().toISOString(), error: null });
  // a free hosted instance sleeps after 15 idle minutes; ping our own public URL while the job runs
  const keep = process.env.RENDER_EXTERNAL_URL ? setInterval(() => { if (!job.running) return clearInterval(keep); fetch(process.env.RENDER_EXTERNAL_URL + "/").catch(() => {}); }, 4 * 60 * 1000) : null;
  (async () => {
    try {
      L.loadBank(); const bank = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "bank.json"), "utf8"));
      const idx = readIndex(f); idx.downloadErrors = []; const have = new Set(idx.papers.map(p => p.doi)); const per = Math.ceil(target / fields.length);
      for (const field of fields) {
        fs.mkdirSync(path.join(f, "pdf", field), { recursive: true });
        let got = idx.papers.filter(p => p.field === field && p.file).length;
        const journals = bank.filter(j => j.ty === "j" && FIELDS[field](j)).sort((a, b) => b.s - a.s);
        say(`${field}: ${got} already in the folder; ${journals.length} Q1 journals to try`);
        for (const j of journals) {
          if (got >= per) break; let took = idx.papers.filter(p=>p.field===field && p.journal===j.t).length; if(took >= perJournal) continue;
          const issns = (j.i || []).map(x => x.slice(0, 4) + "-" + x.slice(4)).join("|");
          const url = `https://api.openalex.org/works?${OA_KEY()}filter=primary_location.source.issn:${issns},from_publication_date:${fromYear}-01-01,type:article,is_oa:true&sort=${newest ? "publication_date:desc" : "cited_by_count:desc"}&per_page=25&select=doi,title,publication_year,best_oa_location,open_access`;
          const res = await getJSON(url); if (!res) continue;
          for (const w of res.results || []) {
            if (got >= per || took >= perJournal) break;
            const doi = (w.doi || "").replace("https://doi.org/", ""), loc = w.best_oa_location || {}, lic = loc.license || "";
            if (!doi || have.has(doi) || !loc.pdf_url || !licenses.includes(lic)) continue;
            const file = path.join(f, "pdf", field, safe(doi) + ".pdf"), st = await download(loc.pdf_url, file);
            if (st !== "ok") {
              const issue = { file:path.relative(f,file),reason:st };
              (idx.downloadErrors ||= []).push(issue);
              console.error("[corpus] download",issue.file,issue.reason);
              say(`skip ${doi}: ${st}`); continue;
            }
            idx.papers.push({ doi, title: w.title, year: w.publication_year, journal: j.t, field, license: lic, source: loc.pdf_url, file: path.relative(f, file) });
            have.add(doi); got++; took++; job.done++; writeIndex(f, idx);
            await sleep(300);
          }
          await sleep(200);
        }
        say(`${field}: ${got} papers`);
      }
      writeIndex(f,idx);
      await analyse();
    } catch (e) { job.error = e.message; say("error: " + e.message); }
    job.running = false; job.phase = job.error ? "failed" : "done"; clearInterval(keep); report();
  })();
  return status();
}
// ---------- topic sets ----------
// A named set of papers on one topic or from one journal (Q1 or Q2), kept beside the general Q1 corpus: it has its own
// profile and never changes the general one, so Q2 papers do not move the Q1 medians.
const quartilesOf = list => new Map(list.filter(j => j.ty === "j").flatMap(j => (j.i || []).map(x => [x, j])));
const stemOf = t => t.toLowerCase().trim().replace(/(ing|ees?|ors?|ed|es|e|s)$/, "");
// on topic: a query term in the title, or at least twice in the abstract
function onTopic(w, terms) {
  if (!terms.length) return true;
  const re = new RegExp("^(" + terms.map(t => stemOf(t).replace(/[^\p{L}\p{N} -]/gu, "")).filter(Boolean).join("|") + ")", "i");
  const hits = list => list.filter(x => re.test(x));
  if (hits((w.title || "").split(/[^\p{L}\p{N}-]+/u)).length) return true;
  return hits(Object.keys(w.abstract_inverted_index || {})).reduce((n, k) => n + w.abstract_inverted_index[k].length, 0) >= 2;
}
// One open copy per paper, chosen before any download: a repository's Creative Commons copy if there is one, otherwise
// the publisher's. A copy that is refused is counted and left.
function openCopy(w, licenses) {
  const open = (w.locations || []).filter(l => l && l.is_oa && l.pdf_url && licenses.includes(l.license) && l.version !== "submittedVersion");
  const rank = l => (l.source?.type === "repository" ? 0 : 2) + (l.version === "publishedVersion" ? 0 : 1);
  return open.sort((a, b) => rank(a) - rank(b))[0] || null;
}
async function buildTopic({ topic, query, issn = [], target = 30, perJournal, fromYear = 2019, newest = false, quartiles = ["Q1", "Q2"], licenses = LICENSES } = {}) {
  const f = folder(); if (!f) throw new Error(status().note);
  if (!/^[a-z][a-z0-9_]{2,39}$/.test(topic || "") || Object.hasOwn(FIELDS, topic) || topic === "user") throw new Error("Give the topic a short name in lower case, such as franchising (letters, digits and _).");
  const terms = String(query || "").split("|").map(t => t.trim()).filter(Boolean), codes = issn.map(x => x.replace("-", "").toUpperCase());
  if (!terms.length && !codes.length) throw new Error("A topic needs search words, ISSNs, or both.");
  if (job.running) return status();
  const cap = perJournal || (codes.length ? target : 6);
  Object.assign(job, { running: true, phase: "downloading", done: 0, total: target, log: [], startedAt: new Date().toISOString(), error: null });
  const keep = process.env.RENDER_EXTERNAL_URL ? setInterval(() => { if (!job.running) return clearInterval(keep); fetch(process.env.RENDER_EXTERNAL_URL + "/").catch(() => {}); }, 4 * 60 * 1000) : null;
  const run = (async () => {
    try {
      const bank = quartilesOf(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "bank.json"), "utf8")));
      const idx = readIndex(f), byDoi = new Map(idx.papers.filter(p => p.doi).map(p => [p.doi.toLowerCase(), p]));
      const set = { query: query || null, issn, found: 0, offTopic: 0, otherQuartile: 0, noOpenCopy: 0, alreadyInCorpus: 0, downloaded: 0, refused: 0, errors: [], ran: new Date().toISOString().slice(0, 10) };
      const before = idx.papers.filter(p => (p.topics || []).includes(topic)), took = new Map(); let got = before.length;
      before.forEach(p => took.set(p.journal, (took.get(p.journal) || 0) + 1));
      const save = () => { (idx.topicSets ||= {})[topic] = set; writeIndex(f, idx); };
      fs.mkdirSync(path.join(f, "pdf", "topics", topic), { recursive: true });
      say(`${topic}: ${got} already in the set`);
      const filter = [`from_publication_date:${fromYear}-01-01`, "type:article", "is_oa:true", "is_retracted:false",
        ...(codes.length ? ["primary_location.source.issn:" + codes.map(x => x.slice(0, 4) + "-" + x.slice(4)).join("|")] : []),
        ...(terms.length ? ["title_and_abstract.search:" + terms.map(encodeURIComponent).join("|")] : [])].join(",");
      for (let page = 1; page <= 10 && got < target; page++) {
        const res = await getJSON(`https://api.openalex.org/works?${OA_KEY()}filter=${filter}&sort=${newest ? "publication_date:desc" : "cited_by_count:desc"}&per_page=100&page=${page}&select=doi,title,publication_year,primary_location,locations,abstract_inverted_index`);
        const works = res?.results || []; if (!works.length) break;
        for (const w of works) {
          if (got >= target) break;
          const doi = (w.doi || "").replace("https://doi.org/", ""); if (!doi) continue;
          set.found++;
          const journal = (w.primary_location?.source?.issn || []).map(x => bank.get(x.replace("-", ""))).find(Boolean);
          if (!journal || !quartiles.includes(journal.q)) { set.otherQuartile++; continue; }
          if (!onTopic(w, terms)) { set.offTopic++; continue; }
          if ((took.get(journal.t) || 0) >= cap) continue;
          const old = byDoi.get(doi.toLowerCase());
          if (old) { if (!(old.topics || []).includes(topic)) { (old.topics ||= []).push(topic); old.quartile ||= journal.q; set.alreadyInCorpus++; got++; took.set(journal.t, (took.get(journal.t) || 0) + 1); save(); } continue; }
          const copy = openCopy(w, licenses); if (!copy) { set.noOpenCopy++; continue; }
          const file = path.join(f, "pdf", "topics", topic, safe(doi) + ".pdf"), st = await download(copy.pdf_url, file);
          if (st !== "ok") { set.refused++; set.errors.push({ doi, journal: journal.t, host: new URL(copy.pdf_url).hostname, reason: st }); say(`skip ${doi}: ${st}`); save(); await sleep(PACE); continue; }
          const paper = { doi, title: w.title, year: w.publication_year, journal: journal.t, quartile: journal.q, field: "topic", topics: [topic], license: copy.license, version: copy.version, source: copy.pdf_url, file: path.relative(f, file) };
          idx.papers.push(paper); byDoi.set(doi.toLowerCase(), paper); set.downloaded++; got++; job.done++; took.set(journal.t, (took.get(journal.t) || 0) + 1); save();
          await sleep(PACE);
        }
      }
      say(`${topic}: ${got} papers, ${set.refused} refused`); save();
      await analyse();
    } catch (e) { job.error = e.message; say("error: " + e.message); }
    job.running = false; job.phase = job.error ? "failed" : "done"; clearInterval(keep); report();
  })();
  buildTopic.running = run; // for tests
  return status();
}
// Measure every paper in the folder (downloaded or added by the user) and write corpus-profile.json
// Starts the analysis in the background and returns at once (hosted clients time out on long calls).
function analyseInBackground() {
  if (!folder()) return status();
  if (job.running) return status();
  Object.assign(job, { running: true, phase: "analysing", done: 0, total: 0, startedAt: new Date().toISOString(), error: null });
  const keep = process.env.RENDER_EXTERNAL_URL ? setInterval(() => { if (!job.running) return clearInterval(keep); fetch(process.env.RENDER_EXTERNAL_URL + "/").catch(() => {}); }, 4 * 60 * 1000) : null;
  analyse().catch(e => { job.error = e.message; console.error("[corpus]",e.message); }).finally(() => { job.running = false; job.phase = job.error ? "failed" : "done"; clearInterval(keep); report(); });
  return status();
}
async function analyse() {
  const f = folder(); if (!f) throw new Error("No corpus folder is set.");
  const marker = path.join(f, "analysis.pending");
  atomic(marker, "running");
  INDEX = GRAMS = null;
  job.phase = "analysing";
  const idx = readIndex(f);
  const known = new Set(idx.papers.map(p => p.file));
  // Quartile's own memory (QUARTILE_HOME) may be on the same disk: it is never read as a paper
  const home = process.env.QUARTILE_HOME ? path.resolve(process.env.QUARTILE_HOME) : null;
  function scan(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes:true })) {
      const file = path.join(dir, e.name), rel = path.relative(f, file);
      if (e.isDirectory()) {
        if (!["text","measures","lost+found"].includes(rel) && !e.name.startsWith(".") && file !== home) scan(file);
      } else if (e.isFile() && /\.(pdf|docx|md|txt)$/i.test(rel) && !/\.quartile\.txt$/i.test(rel) && !known.has(rel)) {
        const field = rel.split(path.sep)[rel.startsWith("pdf/") ? 1 : 0];
        idx.papers.push({ file:rel, title:e.name, field:Object.hasOwn(FIELDS,field) ? field : "user", license:"user file" });
      }
    }
  }
  scan(f);
  writeIndex(f,idx);
  job.total = idx.papers.length; job.done = 0;
  const measured = [];
  for (const p of idx.papers) {
    const file = path.resolve(f,p.file);
    const dest = path.join(f,"measures",p.file + ".json");
    if (!file.startsWith(f + path.sep)) throw new Error("Invalid corpus path");
    let record;
    try {
      const stat = fs.statSync(file);
      if (!stat.isFile() || !fs.realpathSync(file).startsWith(fs.realpathSync(f) + path.sep)) throw new Error("Invalid input file");
      if (stat.size > 30000000) throw new Error("File exceeds 30 MB");
      const key = [stat.size,stat.mtimeMs,SM.VERSION].join("/"); // measured again when the file or the way of counting changes
      const saved = read(dest,null);
      if (saved?.m && saved.key === key) record = saved;
      else {
        record = { file:p.file, key, ...await isolate(file,f) };
        atomic(dest,JSON.stringify(record));
        console.error("[corpus] measured",p.file,"extraction peak KiB",record.extractionPeakKiB);
      }
    } catch (e) {
      record = { file:p.file, error:e.message };
      console.error("[corpus]",p.file,e.message);
      say(p.file + ": " + e.message);
      atomic(dest,JSON.stringify(record));
    }
    delete p.attempting; delete p.note; delete p.m;
    if (record.m && record.m.recognised >= 3 && record.m.totalWords >= 1500) measured.push({...p,m:record.m});
    job.done++;
    if (job.done % 5 === 0) {
      console.error("[corpus] processed",job.done,"of",job.total);
      await sleep(250);
    }
  }
  writeIndex(f, idx);
  // papers added only for a topic set stay out of the general Q1 profile
  const general = measured.filter(p => p.field !== "topic");
  const profile = { built: new Date().toISOString().slice(0, 10), measures: SM.VERSION, note: "Measurements of full-text papers in your private corpus folder. No text is stored here.", n: general.length, overall: summarise(general), fields: {}, topics: {} };
  for (const field of [...new Set(general.map(p => p.field))]) { const ps = general.filter(p => p.field === field); if (ps.length >= 10) profile.fields[field] = summarise(ps); }
  for (const topic of [...new Set(measured.flatMap(p => p.topics || []))]) { const ps = measured.filter(p => (p.topics || []).includes(topic)); if (ps.length >= 10) profile.topics[topic] = summarise(ps); }
  atomic(path.join(f, "corpus-profile.json"), JSON.stringify(profile, null, 1));
  fs.rmSync(marker,{force:true});
  if (fs.existsSync(path.join(f,"initial-build.json"))) atomic(path.join(f,"initial-build.json"),"null");
  say(`profile written: ${measured.length} of ${idx.papers.length} papers measured`); job.phase = "done";
  return profile;
}
function status() {
  const f = folder(); if (!f) return { available: false, note: "Corpus storage unavailable. Attach persistent storage and set QUARTILE_CORPUS_DIR.", published: !!loadCorpusProfile() };
  const idx = readIndex(f), byField = {}; idx.papers.forEach(p => byField[p.field] = (byField[p.field] || 0) + 1);
  let prof = null; try { prof = JSON.parse(fs.readFileSync(path.join(f, "corpus-profile.json"), "utf8")); } catch (e) {}
  let measured = 0, maxExtractionKiB = 0;
  const errors = [], excluded = [];
  for (const p of idx.papers) {
    const result = read(path.join(f,"measures",p.file+".json"),null);
    if (result?.error) errors.push({ file:p.file, reason:result.error });
    if (!result?.m) continue;
    measured++;
    maxExtractionKiB = Math.max(maxExtractionKiB,result.extractionPeakKiB || 0);
    if (result.m.recognised < 3 || result.m.totalWords < 1500) excluded.push(p.file);
  }
  const disk = fs.statfsSync(f);
  const topics = {};
  for (const [name, { errors: refusals, ...set }] of Object.entries(idx.topicSets || {})) {
    const papers = idx.papers.filter(p => (p.topics || []).includes(name)), hosts = {};
    for (const x of refusals || []) { const k = x.host + ": " + x.reason; hosts[k] = (hosts[k] || 0) + 1; }
    topics[name] = { papers:papers.length, q1:papers.filter(p => p.quartile === "Q1").length, q2:papers.filter(p => p.quartile === "Q2").length, inProfile:prof?.topics?.[name]?.n || 0, lastRun:set, refusedBy:hosts };
  }
  return { available:true, folder:f, freeBytes:disk.bavail*disk.bsize, papers:idx.papers.length, byField, topics,
    measured, maxExtractionKiB, errors, downloadErrors:idx.downloadErrors || [], excluded, profilePapers:prof?.n || 0, profileBuilt:prof?.built || null,
    job:{ ...job, log:undefined, recent:job.log.slice(-12) } };
}

function report() {
  const s = status();
  console.error("[corpus] status",JSON.stringify({...s, downloadErrors:s.downloadErrors.length, errors:s.errors.length, excluded:s.excluded.length, job:s.job.phase}));
}
function resume() {
  try {
    const f = folder();
    if (!f) { console.error("[corpus]",status().note); return; }
    if (job.running) return;
    report();
    if (fs.existsSync(path.join(f,"analysis.pending"))) return analyseInBackground();
    const seed = path.join(f,"initial-build.json");
    if (process.env.QUARTILE_INITIAL_BUILD === "dec18" && !fs.existsSync(seed)) {
      if (readIndex(f).papers.length || fs.readdirSync(path.join(f,"pdf"),{recursive:true}).some(x=>x.endsWith(".pdf"))) return analyseInBackground();
      atomic(seed,JSON.stringify({target:120,fields:["finance","small_business","management"],perJournal:6,fromYear:2019}));
    }
    const config = read(seed,null);
    if (config) build(config).catch(e=>console.error("[corpus]",e.message));
  } catch(e) { job.error=e.message; job.phase="failed"; console.error("[corpus]",e.message); }
}
// The folder's profile if it exists, otherwise the published profile in data/ (measurements only, no text).
function loadCorpusProfile() { const f = folder(); for (const p of [f && path.join(f, "corpus-profile.json"), path.join(__dirname, "..", "data", "corpus-profile.json")]) { if (!p) continue; try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) {} } return null; }
// Error-injection benchmark on the newest corpus papers. Returns counts and bibliographic metadata, never text.
async function benchmark({ n = 10, minYear = 2025 } = {}) {
  const f = folder(); if (!f) return { error: status().note };
  const idx = readIndex(f), pick = idx.papers.filter(p => p.file && (+p.year || 0) >= minYear).sort((a, b) => (+b.year || 0) - (+a.year || 0)).slice(0, n);
  if (!pick.length) return { error: `No corpus papers from ${minYear} or later yet (${idx.papers.length} papers in the folder). Wait for corpus_build or lower min_year.` };
  const texts = []; for (const p of pick) { try { texts.push({ id: p.doi, text: await fileText(path.join(f, p.file)) }); } catch (e) {} }
  const res = Benchmark.run(texts), meta = new Map(pick.map(p => [p.doi, p]));
  res.perPaper = res.perPaper.map(r => { const m = meta.get(r.id) || {}; return { doi: r.id, title: m.title, journal: m.journal, year: m.year, field: m.field, aiStyle: r.ai, alarmsOnClean: r.alarmsOnClean, missed: r.missed }; });
  return { kind: "benchmark", ...res };
}
// Measurements and bibliographic metadata only: safe to publish. Never includes text.
function exportProfile() {
  const f = folder(), prof = loadCorpusProfile(); if (!prof) return { error: "No corpus profile yet. Run corpus_build or corpus_analyse first." };
  const idx = f ? readIndex(f) : { papers: [] };
  const sources = idx.papers.filter(p => p.doi).map(p => {
    const result = read(path.join(f,"measures",p.file+".json"),null);
    return { doi:p.doi, title:p.title, journal:p.journal, year:p.year, field:p.field,
      license:p.license, ...(p.topics ? { topics:p.topics, quartile:p.quartile } : {}), words:result?.m?.totalWords, measured:!!result?.m };
  });
  return { profile: { ...prof, note: "Measurements of open-access, Creative-Commons-licensed Q1 articles, section by section. No text is stored; see corpus-sources.json for the papers." }, sources };
}
const LAB = { share: "share of the paper", paragraphWords: "words per paragraph", citationsPer1k: "citations per 1,000 words", meanSentence: "mean sentence length", weShare: "'we' or 'I' sentences", passiveShare: "passive sentences", hedgesPer100: "hedges per 100 words", causalPer100: "causal verbs per 100 words", stockPer1k: "stock words per 1,000", longSentenceShare: "sentences over 35 words", words: "words", paragraphs: "paragraphs" };
function compare(text, field) {
  const P = loadCorpusProfile(); if (!P) return { error: status().available ? "No corpus profile yet. Run corpus_build or corpus_analyse first." : status().note };
  const own = field && (P.fields[field] || P.topics?.[field]);
  if (field && !own && !Object.hasOwn(FIELDS, field)) return { error: `No profile for "${field}". Available: ${[...Object.keys(P.fields), ...Object.keys(P.topics || {})].join(", ") || "all papers together"}.` };
  const prof = own || P.overall, m = measurePaper(text), rows = [], gaps = [];
  for (const role of ROLES) {
    const pr = prof.roles[role], mine = m.roles[role]; if (!pr) continue;
    if (!mine) { if (pr.present > 0.7) gaps.push({ role, label: "section present", value: "missing", median: `${Math.round(pr.present * 100)}% of corpus papers have it`, size: 3 }); continue; }
    for (const k of ["share", "paragraphWords", "citationsPer1k", "meanSentence", "weShare", "passiveShare", "hedgesPer100", "causalPer100"]) {
      const s = pr[k]; if (!s || s.p25 === null) continue; const v = mine[k], out = v < s.p25 ? "below" : v > s.p75 ? "above" : "";
      rows.push({ role, measure: LAB[k], value: v, median: s.median, p25: s.p25, p75: s.p75, flag: out });
      if (out) gaps.push({ role, label: LAB[k], value: v, median: s.median, p25: s.p25, p75: s.p75, side: out, size: +(Math.abs(v - s.median) / Math.max(s.p75 - s.p25, 1e-9)).toFixed(2) });
    }
  }
  gaps.sort((a, b) => b.size - a.size);
  const intro = m.roles.introduction, notes = [];
  if (intro && prof.roles.introduction && prof.roles.introduction.firstParagraphMove) { const top = Object.entries(prof.roles.introduction.firstParagraphMove)[0], mineFirst = (intro.paragraphMoves || "").split(">")[0]; if (top && mineFirst !== top[0]) notes.push(`Your introduction opens with "${mineFirst}"; ${Math.round(top[1] * 100)}% of corpus introductions open with "${top[0]}".`); }
  notes.push(`Paper length: ${m.totalWords} words; corpus median ${prof.totalWords.median} (middle half ${prof.totalWords.p25}-${prof.totalWords.p75}).`);
  return { kind: "corpus", profile: { field: own ? field : "all", n: prof.n, built: P.built }, distance: +(100 * gaps.length / Math.max(rows.length + gaps.filter(g => g.value === "missing").length, 1)).toFixed(0), largestGaps: gaps.slice(0, 5), table: rows, notes, recognisedSections: Object.keys(m.roles) };
}
// ---------- search: closest passages and papers (TF-IDF over paragraphs) ----------
let INDEX = null;
const STOP = new Set("the of and to in a is for on that with as by are this be we from at or an it its which their was were these our has have not can but also more than such between how into".split(" "));
const toks = t => (t.toLowerCase().match(/[a-z][a-z-]{2,}/g) || []).filter(w => !STOP.has(w));
async function buildIndex() {
  const f = folder(); const idx = readIndex(f), docs = [], df = new Map();
  for (const p of idx.papers) { let t; try { t = await fileText(path.join(f, p.file)); } catch (e) { continue; } const d = L.parse(t);
    d.sections.filter(s => !["references", "declarations"].includes(s.role)).forEach(s => s.paras.forEach(id => { const para = d.byId(id); if (para.isTable || para.text.split(/\s+/).length < 30) return; const tf = new Map(); toks(para.text).forEach(w => tf.set(w, (tf.get(w) || 0) + 1)); tf.forEach((_, w) => df.set(w, (df.get(w) || 0) + 1)); docs.push({ p, role: s.role, section: s.title, text: para.text, tf, len: para.text.split(/\s+/).length }); })); }
  INDEX = { docs, df, N: docs.length }; return INDEX;
}
async function search(query, k = 8) {
  if (!folder()) return { error: status().note }; if (!INDEX) await buildIndex();
  const qt = [...new Set(toks(query))], { docs, df, N } = INDEX;
  const scored = docs.map(d => ({ d, s: qt.reduce((a, w) => a + (d.tf.get(w) ? (1 + Math.log(d.tf.get(w))) * Math.log(N / (df.get(w) || 1)) : 0), 0) / Math.sqrt(d.len) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  const seen = new Set(), out = [];
  for (const { d, s } of scored) { const key = d.p.doi || d.p.file; if (seen.has(key)) continue; seen.add(key);
    out.push({ title: d.p.title, journal: d.p.journal, year: d.p.year, doi: d.p.doi, section: d.section, role: d.role, score: +s.toFixed(3), snippet: d.text.split(/\s+/).slice(0, 40).join(" ") + "…" }); if (out.length >= k) break; }
  return { kind: "corpus_search", query, results: out, note: "Snippets are at most 40 words, for locating the source. Read and cite the paper itself." };
}
// ---------- originality: learn patterns, never copy text ----------
// A sentence that shares 8 or more consecutive words with any corpus paper is flagged.
let GRAMS = null; const NG = 8;
const normW = t => (t.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
async function buildGrams() {
  if (!INDEX) await buildIndex(); GRAMS = new Map();
  INDEX.docs.forEach((d, i) => { const w = normW(d.text); for (let k = 0; k + NG <= w.length; k++) { const g = w.slice(k, k + NG).join(" "); if (!GRAMS.has(g)) GRAMS.set(g, i); } });
  return GRAMS;
}
async function originality(text) {
  if (!folder()) return { error: status().note }; if (!GRAMS) await buildGrams();
  const sents = String(text).replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).filter(s => s.split(" ").length >= NG), hits = [];
  for (const s of sents) { const w = normW(s); for (let k = 0; k + NG <= w.length; k++) { const i = GRAMS.get(w.slice(k, k + NG).join(" ")); if (i !== undefined) { const d = INDEX.docs[i]; hits.push({ sentence: s, overlap: w.slice(k, k + NG).join(" "), source: { title: d.p.title, doi: d.p.doi, journal: d.p.journal } }); break; } } }
  return { kind: "originality", pass: hits.length === 0, sentencesChecked: sents.length, overlapping: hits, rule: "Rewrite any flagged sentence in your own words. Quartile uses the corpus for patterns (structure, length, moves, voice), never for wording." };
}
async function sentenceLookup() { if (!folder()) return null; if (!GRAMS) await buildGrams(); return s => { const w = normW(s); let run = 0, max = 0, at = -1; for (let k = 0; k + NG <= w.length; k++) { const i = GRAMS.get(w.slice(k, k + NG).join(" ")); if (i !== undefined) { run++; if (run > max) { max = run; at = i; } } else run = 0; } if (!max) return null; const d = INDEX.docs[at]; return { id: d.p.doi || d.p.file, title: (d.p.title || "corpus paper") + (d.p.doi ? " (doi:" + d.p.doi + ")" : ""), covered: Math.min(1, (max + NG - 1) / w.length) }; }; }
export { analyseInBackground, benchmark, exportProfile, loadCorpusProfile, sentenceLookup, build, buildTopic, analyse, status, compare, search, originality, measurePaper, fileText, pdfToText, summarise };
export default { resume, analyseInBackground, benchmark, exportProfile, loadCorpusProfile, sentenceLookup, build, buildTopic, analyse, status, compare, search, originality, measurePaper, fileText, pdfToText, summarise };
