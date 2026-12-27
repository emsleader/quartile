// The author's voice in single-author papers, abstracts that open with the finding, topic sets of the corpus, and
// Quartile's memory on the corpus disk. No network: OpenAlex and the publishers are replaced by a stub.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import SM from "../../core/stylemetrics.js";

// ---------- "I" and "my" count as the author's voice ----------
const share = s => SM.measure(s).weShare;
for (const s of ["I find that prices fall.", "In this paper, I examine 300 brands.", "I, therefore, estimate the model twice.", "My sample covers 300 brands.", "The filings that I read are public.",
  "The results, which I report in Table I, are stable.", "The model I estimate has two stages.", "In each region I observe at least nine outlets.", "When I restrict the sample to 2019, nothing changes.", "We find that prices fall in most years."]) assert.equal(share(s), 1, "author's voice: " + s);
// a roman numeral, a label, a stray letter, an initial, a variable, or somebody else speaking
for (const s of ["Table I shows the sample by year.", "Tables I and II report the estimates.", "This raises the Type I error rate of the test.", "Part I describes the legal setting of the study.", "Trade collapsed after World War I ended in Europe.",
  "Model I estimates the price of a contract.", "Phase I included forty small firms in Hungary.", "Investment I depends on the interest rate here.", "Where I denotes investment and K denotes capital.", "Moran's I indicates strong clustering of the outlets.",
  "Smith, I. and Jones, K. study small firms.", "I. Introduction and overview of the study", "The series is integrated of order one, I(1), throughout.", "The I² statistic was above 75 percent overall.", "Basel I required banks to hold more capital.",
  "Outlets in region I opened later than others.", "The owner said, “I never read the contract that carefully.”"]) assert.equal(share(s), 0, "not the author's voice: " + s);

// ---------- moves in abstracts, first sentence included ----------
const G = JSON.parse(fs.readFileSync(new URL("../fixtures/abstract-moves.json", import.meta.url), "utf8")).abstracts;
assert.equal(G.filter(a => a.group === "finding_first").length, 9);
for (const a of G) {
  const got = SM.measure(a.sentences.map(x => x[0]).join(" ")).moveSequence.split(">");
  assert.equal(got.length, a.sentences.length, `${a.id}: sentences`);
  a.sentences.forEach(([text, want], i) => assert.ok(want.split("|").includes(got[i]), `${a.group} ${a.id}: "${text}" is ${want}, not ${got[i]}`));
}
// one plain sentence alone is not enough to call a claim a finding
assert.equal(SM.measure("Credit shapes the growth of small firms in most economies.").firstMove, "background");

// ---------- the single-file app carries the same measures ----------
{ const html = fs.readFileSync(new URL("../../app/index.html", import.meta.url), "utf8"), src = fs.readFileSync(new URL("../../core/stylemetrics.js", import.meta.url), "utf8");
  assert.ok(html.includes(src.slice(0, src.indexOf("\nexport {")).trim()), "run scripts/sync-app.js after changing core/stylemetrics.js"); }

// ---------- topic sets ----------
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quartile-topic-")), realFetch = globalThis.fetch;
const saved = Object.fromEntries(["QUARTILE_CORPUS_DIR", "QUARTILE_CORPUS", "QUARTILE_HOME", "QUARTILE_DOWNLOAD_PACE_MS", "RENDER_EXTERNAL_URL"].map(k => [k, process.env[k]]));
try {
  process.env.QUARTILE_CORPUS_DIR = dir; process.env.QUARTILE_HOME = path.join(dir, ".quartile"); process.env.QUARTILE_DOWNLOAD_PACE_MS = "1"; delete process.env.RENDER_EXTERNAL_URL;
  fs.mkdirSync(path.join(dir, ".quartile", "record"), { recursive: true }); fs.writeFileSync(path.join(dir, ".quartile", "record", "note.md"), "# Introduction\n\nA private note.");
  const CP = (await import("../../mcp/corpus.js")).default;
  const bank = JSON.parse(fs.readFileSync(new URL("../../data/bank.json", import.meta.url), "utf8")).filter(j => j.ty === "j" && (j.i || []).length);
  const [q1, q2, q3] = ["Q1", "Q2", "Q3"].map(q => bank.find(j => j.q === q)), dash = x => x.slice(0, 4) + "-" + x.slice(4);
  const work = (n, j, title, over = {}, copy = {}) => ({ doi: "https://doi.org/10.5555/t" + n, title, publication_year: 2023, primary_location: { source: { issn: j ? [dash(j.i[0])] : ["0000-0000"] } }, abstract_inverted_index: {},
    locations: [{ is_oa: true, pdf_url: `https://publisher.test/${n}.pdf`, license: "cc-by", version: "publishedVersion", source: { type: "journal" }, ...copy }], ...over });
  const works = [work(1, q1, "Franchising and growth"), work(2, q2, "Why franchisees stay"), work(3, q3, "Franchising in a weak journal"), work(4, q1, "Voting rights in cities"), work(5, q2, "Royalty rates", { abstract_inverted_index: { franchisor: [3, 9], pays: [4] } }),
    work(6, q1, "Franchise contracts", {}, { license: null }), work(7, q1, "Franchise fees refused"),
    work(8, q2, "Franchise outlets", { locations: [{ is_oa: true, pdf_url: "https://publisher.test/8.pdf", license: "cc-by", version: "publishedVersion", source: { type: "journal" } }, { is_oa: true, pdf_url: "https://repository.test/8.pdf", license: "cc-by", version: "acceptedVersion", source: { type: "repository" } }] })];
  const asked = [];
  globalThis.fetch = async url => { asked.push(String(url)); if (String(url).startsWith("https://api.openalex.org/")) return new Response(JSON.stringify({ results: /[&?]page=1&/.test(url) ? works : [] }));
    return /\/7\.pdf$/.test(url) ? new Response("no", { status: 403 }) : new Response(Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(25000, 32)])); };
  await assert.rejects(CP.buildTopic({ topic: "finance", query: "x" }), /short name/); await assert.rejects(CP.buildTopic({ topic: "franchising" }), /search words/);
  await CP.buildTopic({ topic: "franchising", query: "franchising|franchisee|franchisor", target: 10 }); await CP.buildTopic.running;
  const set = CP.status().topics.franchising;
  assert.deepEqual([set.papers, set.q1, set.q2], [4, 1, 3], "Q1 and Q2 papers on the topic are taken");
  assert.deepEqual([set.lastRun.downloaded, set.lastRun.refused, set.lastRun.noOpenCopy, set.lastRun.otherQuartile, set.lastRun.offTopic], [4, 1, 1, 1, 1]);
  assert.deepEqual(set.refusedBy, { "publisher.test: http 403": 1 });
  assert.equal(asked.filter(u => /7\.pdf/.test(u)).length, 1, "a refused copy is not asked for again");
  assert.ok(asked.includes("https://repository.test/8.pdf") && !asked.includes("https://publisher.test/8.pdf"), "one copy per paper, a repository first");
  assert.equal(CP.status().papers, 4, "Quartile's own memory on the corpus disk is not read as a paper");

  // a second set from one journal: a paper already there is tagged, not downloaded again
  works.splice(0, works.length, work(2, q2, "Why franchisees stay"), work(9, q2, "Budgets and control")); asked.length = 0;
  await CP.buildTopic({ topic: "one_journal", issn: [dash(q2.i[0])], target: 10 }); await CP.buildTopic.running;
  const two = CP.status().topics.one_journal; assert.deepEqual([two.papers, two.lastRun.alreadyInCorpus, two.lastRun.downloaded], [2, 1, 1]); assert.ok(!asked.some(u => /\/2\.pdf/.test(u)));

  // topic papers have their own profile and leave the general one alone
  const text = t => ["Abstract", "Introduction", "Methods", "Results", "Discussion"].map(h => `# ${h}\n\n` + `I study ${t} in small firms and report what the owners decided. `.repeat(45)).join("\n\n");
  const idx = JSON.parse(fs.readFileSync(path.join(dir, "corpus-index.json"), "utf8")); idx.papers = []; fs.rmSync(path.join(dir, "pdf"), { recursive: true });
  fs.mkdirSync(path.join(dir, "pdf", "topics", "franchising"), { recursive: true }); fs.mkdirSync(path.join(dir, "pdf", "finance"), { recursive: true });
  for (let i = 0; i < 10; i++) { const file = `pdf/topics/franchising/${i}.md`; fs.writeFileSync(path.join(dir, file), text("franchising")); idx.papers.push({ file, doi: "10.5555/f" + i, field: "topic", topics: ["franchising"], quartile: "Q2" }); }
  for (let i = 0; i < 5; i++) fs.writeFileSync(path.join(dir, "pdf/finance", i + ".md"), text("credit").replaceAll("I study", "This paper describes"));
  fs.writeFileSync(path.join(dir, "corpus-index.json"), JSON.stringify(idx));
  const P = await CP.analyse(); assert.equal(P.n, 5); assert.equal(P.topics.franchising.n, 10); assert.equal(P.topics.franchising.roles.introduction.weShare.median, 1); assert.equal(P.overall.roles.introduction.weShare.median, 0);
  assert.equal(CP.compare(text("franchising"), "franchising").profile.field, "franchising"); assert.match(CP.compare(text("x"), "unknown_set").error, /franchising/);

  // measurements taken with an older way of counting are taken again
  const m = path.join(dir, "measures/pdf/finance/0.md.json"), old = JSON.parse(fs.readFileSync(m, "utf8")); old.key = old.key.split("/").slice(0, 2).join("/"); old.m.totalWords = 1; fs.writeFileSync(m, JSON.stringify(old));
  await CP.analyse(); assert.ok(JSON.parse(fs.readFileSync(m, "utf8")).m.totalWords > 1500);
} finally { globalThis.fetch = realFetch; for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v; fs.rmSync(dir, { recursive: true, force: true }); }

// ---------- the server's start-up puts the memory on the disk ----------
{ const sh = fs.readFileSync(new URL("../../docker-start.sh", import.meta.url), "utf8"), blueprint = fs.readFileSync(new URL("../../render.yaml", import.meta.url), "utf8");
  const disk = blueprint.match(/mountPath: (\S+)/)[1], home = blueprint.match(/QUARTILE_HOME[^\n]*\n\s*value: (\S+)/)[1];
  assert.ok(home.startsWith(disk + "/."), "QUARTILE_HOME is a hidden folder on the persistent disk"); assert.match(sh, /chmod 700 "\$QUARTILE_HOME"/); }
console.log("phase 17: author's voice, findings-first abstracts, topic sets and memory on the disk ok");
