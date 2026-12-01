// Persistent personal author identity (Section 26): store, import, precedence, context, voice review, integrity,
// revision modes, audit, approval, rollback, calibration, privacy, multilingual order and the no-evasion rule.
// Uses an invented author; no real profile is in the repository.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const home = fs.mkdtempSync(path.join(os.tmpdir(), "qauthor-")); process.env.QUARTILE_HOME = home; delete process.env.QUARTILE_AUTHOR;
const S = (await import("../../core/author/store.js")).default;
const IM = (await import("../../core/author/import.js")).default;
const P = (await import("../../core/author/precedence.js")).default;
const C = (await import("../../core/author/context.js")).default;
const I = (await import("../../core/author/integrity.js")).default;
const V = (await import("../../core/author/revise.js")).default;
const K = (await import("../../core/author/calibrate.js")).default;
const R = (await import("../../core/author/review.js")).default;
const tool = async n => (await import(`../../tools/${n}.js`)).default;

// ---------- import and store ----------
const md = `# Writing Voice Profile: Test Author

## 1. Who he is

Test Author is the Managing Director of Northwind Fitness Kft in Szeged. Contact: test.author@example.org; ORCID 0000-0002-1825-0097.

## 5. Sentence-level habits

### 5.2 Openings

-   Do not begin sentences with stock connectors such as Moreover or Furthermore.

### 5.3 Person and voice

-   First person singular for his own decisions and contributions: "I define".
-   In co-authored work, use "we".

## 7. Vocabulary

### 7.2 Words to avoid

*delve, landscape, pivotal, plays a vital role*.

### 7.4 Spelling

UK spelling and punctuation in academic work, unless a journal requires US spelling.

## 9. Evidence and integrity rules (non-negotiable)

1.  Every factual claim has a verified citation.

## 26. Quartile implementation

Not profile content.
`;
const imp = IM.importMarkdown(md);
assert.ok(imp.entries.some(e => e.field === "confirmed_biography" && e.private), "biography imported as private");
assert.ok(imp.entries.some(e => e.check?.type === "avoid" && /pivotal/.test(e.check.pattern)));
assert.ok(imp.entries.some(e => e.check?.type === "spelling" && e.check.variant === "british"));
assert.ok(imp.entries.some(e => e.check?.type === "person" && e.check.person === "I"));
assert.ok(imp.entries.filter(e => e.field === "editorial_rules" && /verified citation/.test(e.value)).every(e => e.verification_status === "instructed"));
assert.ok(!imp.entries.some(e => /Not profile content/.test(e.value)), "Section 26 is not imported");
const up = await tool("author_profile_update"), imt = await tool("author_profile_import"), ctl = await tool("author_profile_control"), rbt = await tool("author_profile_rollback"), hist = await tool("author_profile_history");
let r = await imt.handler({ author_id: "test-author", import_markdown: md });
assert.equal(r.profile_version, 1); assert.ok(r.entries > 8);
assert.equal(S.defaultAuthor(), "test-author", "first profile binds this account");
assert.ok(S.load("test-author").entries.every(e => e.verification_status !== "confirmed"), "nothing imported counts as confirmed");
assert.ok(S.load().entries.every(e => typeof e.confidence === "number" && e.confidence_method && ["public", "private", "sensitive_excluded"].includes(e.privacy_class) && typeof e.enabled === "boolean"), "schema v2 entry fields");
// provisional by default; confirmed only when the author says so
r = await up.handler({ reason: "fixed term", changes: { add: [{ field: "protected_terms", value: "usable activation", verification_status: "confirmed" }] } });
assert.equal(r.profile_version, 2); const ua = () => S.load().entries.find(e => e.value === "usable activation");
assert.equal(ua().verification_status, "provisional");
assert.equal((await up.handler({ reason: "approve", changes: { approve: [ua().entry_id] } })).code, "E_APPROVAL_REQUIRED");
await up.handler({ reason: "author confirms", confirmed_by_author: true, changes: { approve: [ua().entry_id] } });
assert.equal(ua().verification_status, "confirmed");
assert.match((await up.handler({ changes: { add: [{ field: "editorial_rules", value: "x" }] } })).error, /reason/);
// never infer sensitive characteristics
assert.equal((await up.handler({ reason: "inferred", changes: { add: [{ field: "intellectual_preferences", value: "Probably has ADHD, so short paragraphs.", verification_status: "observed" }] } })).code, "E_SENSITIVE");
// rollback restores an earlier version as a new version
const before = S.activeVersion("test-author");
r = await rbt.handler({ version: 1 });
assert.equal(r.profile_version, before + 1); assert.ok(!S.load().entries.some(e => e.value === "usable activation"));
assert.ok(S.load("test-author", 3).entries.some(e => e.value === "usable activation"), "old versions are kept");
await rbt.handler({ version: 3 });
// export, history, load hides private entries
const ld = await tool("author_profile_load");
const lo = await ld.handler({});
assert.ok(lo.entries.filter(e => e.privacy_class !== "public").every(e => /private/.test(e.value)), "private values hidden by default");
assert.ok((await hist.handler({})).history.length >= 5);
assert.match((await ld.handler({ export: "markdown" })).markdown, /## editorial_rules/);
// hosted server and cross-author access
process.env.RENDER = "1"; assert.equal((await ld.handler({})).code, "E_AUTH_REQUIRED"); delete process.env.RENDER;
assert.equal((await ld.handler({ author_id: "someone-else" })).code, "E_CROSS_AUTHOR");
assert.equal((await imt.handler({ author_id: "someone-else", import_markdown: md })).code, "E_CROSS_AUTHOR");

// ---------- precedence and context ----------
const res = P.resolve([{ level: "profile", key: "spelling", value: "UK" }, { level: "journal", key: "spelling", value: "US spelling" }, { level: "instruction", key: "spelling", value: "UK spelling for this draft" }]);
assert.equal(res.effective.find(x => x.key === "spelling").level, "instruction");
assert.deepEqual(P.LEVELS, ["instruction", "journal", "integrity", "paper_override", "profile"]);
let ctx = C.select({ task: "revise", genre: "academic", journal_rules: ["US spelling (Journal style)"] });
assert.equal(ctx.effective_rules.find(x => x.key === "spelling").level, "journal", "journal rule beats the profile");
assert.ok(!ctx.effective_rules.some(x => /Northwind|test\.author@/.test(x.value)), "no biography in manuscript context");
assert.ok(ctx.protected_terms.includes("usable activation"));
// paper override applies to that paper only and never changes the permanent profile
const vBefore = S.activeVersion("test-author");
await up.handler({ action: "override", paper_id: "paper-a", entries: [{ field: "editorial_rules", value: "US spelling for this journal.", check: { type: "spelling", variant: "american" } }] });
assert.equal(S.activeVersion("test-author"), vBefore);
assert.equal(C.select({ paper_id: "paper-a" }).effective_rules.find(x => x.key === "spelling").level, "paper_override");
assert.equal(C.select({}).effective_rules.find(x => x.key === "spelling").level, "profile");
// private entries only for authorised correspondence
assert.ok(!C.select({ task: "correspondence", genre: "correspondence", include_private: true }).private_included);
assert.ok(C.select({ task: "correspondence", genre: "correspondence", include_private: true, authorised: true }).private_included);

// ---------- integrity ----------
const ok = I.check("Firm size is associated with growth (Smith, 2020).", "Firm size is associated with growth (Smith, 2020).");
assert.equal(ok.status, "accept");
const cases = [
  ["Sales rose by 12% in 2021 (Smith, 2020).", "Sales rose by 15% in 2021 (Smith, 2020).", /numbers/],
  ["The effect is β = 0.31 in model 2 (Lee and Park, 2019).", "The effect is β = 0.35 in model 2 (Lee and Park, 2019).", /numbers|equations/],
  ["Prior work finds this (Smith, 2020; Lee, 2019).", "Prior work finds this (Lee, 2019; Smith, 2020).", /citation order/],
  ["Prior work finds this (Smith, 2020).", "Prior work finds this.", /Citations missing|named entity/],
  ["Size is associated with growth.", "Size causes growth.", /causal|claim strengthened|hedge/],
  ["The results may suggest a link.", "The results show a link.", /hedge|claim strengthened/],
  ["Firms did not apply.", "Firms applied.", /negation/],
  ["We screened 1,731 records.", "I screened 1,731 records.", /co-authorship/],
  ["The term usable activation is defined here.", "The term funding availability is defined here.", /protected|Protected/],
  ["The survey ran from 14 October 2026.", "The survey ran from 15 October 2026.", /dates|numbers/],
];
for (const [o, rv, re] of cases) { const c = I.check(o, rv, { protected_terms: ["usable activation"], coauthored: true }); assert.equal(c.status, "keep_original", o); assert.ok(c.failures.some(f => re.test(f.type)), o + " → " + JSON.stringify(c.failures)); }
const prop = I.check("Banks ask for collateral (Smith, 2020).", "Banks ask for collateral (Smith, 2020). For example, Hungarian banks ask for property.");
assert.equal(prop.status, "proposal", "new example is a proposal");
assert.equal(I.check("Banks ask for collateral.", "Banks ask for collateral (Lee, 2021).").status, "proposal", "new citation is a proposal");

// ---------- revision modes ----------
const rev = await tool("academic_revision");
const clear = "We analysed 89 studies published between 2000 and 2026 (Page et al., 2021). Most firms did not apply, and the evidence is descriptive only.";
for (const mode of ["diagnostic", "copyedit", "full_manuscript"]) {
  const o = await rev.handler({ text: clear, mode, coauthored: true });
  assert.equal(o.revised_text, clear, `unchanged-text test (${mode})`); assert.equal(o.changed, false);
}
const us = "We analyzed the behavior of 89 firms in order to test H1 (Smith and Lee, 2020). The program was organized in 2021. Firm size is associated with growth (β = 0.31).";
const ce = await rev.handler({ text: us, mode: "copyedit", coauthored: true });
assert.match(ce.revised_text, /analysed the behaviour/); assert.match(ce.revised_text, /programme was organised/);
assert.match(ce.revised_text, /\(Smith and Lee, 2020\)/, "citation untouched");
const nums = t => (t.match(/\d+(?:[.,]\d+)*/g) || []).join(" ");
assert.equal(nums(ce.revised_text), nums(us), "numbers survive copyedit");
assert.match(ce.revised_text, /β = 0\.31/, "equation survives");
assert.match((await rev.handler({ text: us, mode: "copyedit", edits: [{ quote: "x", replacement: "y", reason: "r" }] })).error, /assisted/);
// journal rule US spelling switches the automatic spelling fix off
assert.match((await rev.handler({ text: us, mode: "copyedit", journal_rules: ["US spelling (APA)"] })).revised_text, /analyzed the behavior/);
// protected content survives assisted and full_manuscript modes
for (const mode of ["assisted", "full_manuscript"]) {
  const o = await rev.handler({ text: us, mode, coauthored: true, protected_terms: ["Firm size"], edits: [
    { quote: "89 firms", replacement: "90 firms", reason: "typo" },
    { quote: "(Smith and Lee, 2020)", replacement: "(Smith and Lee, 2021)", reason: "year" },
    { quote: "Firm size is associated with growth", replacement: "Firm size drives growth", reason: "clearer" },
    { quote: "We analy", replacement: "I analy", reason: "person" },
  ] });
  for (const t of ["89 firms", "(Smith and Lee, 2020)", "Firm size is associated with growth", "β = 0.31"]) assert.ok(o.revised_text.includes(t), `${mode}: ${t} kept`);
  assert.ok(!/\bI analy/.test(o.revised_text), `${mode}: 'we' kept in co-authored text`);
  assert.equal(o.summary.kept_original, 4);
}
// privacy: no biography leaks into a manuscript
const leak = await rev.handler({ text: "The author has industry experience.", mode: "assisted", edits: [{ quote: "The author has industry experience.", replacement: "The author has industry experience at Northwind Fitness Kft.", reason: "context" }] });
assert.equal(leak.revised_text, "The author has industry experience.");
assert.ok(leak.units[0].verification.failures.some(f => /private/.test(f.type)));

// ---------- audit, approval and rollback ----------
const a1 = await rev.handler({ text: "Banks ask for collateral. Small firms often lack it.", mode: "assisted", document: "test.md", edits: [
  { quote: "Small firms often lack it.", replacement: "Small firms often do not have it.", reason: "plainer verb", kind: "clarity" },
  { quote: "Banks ask for collateral.", replacement: "Banks ask for collateral. For example, banks in Szeged ask for property.", reason: "add example", kind: "new_example" },
] });
assert.equal(a1.summary.applied, 0, "negation added: kept original");
const a2 = await rev.handler({ text: "Banks ask for collateral. Small firms often lack it.", mode: "assisted", edits: [
  { quote: "Small firms often lack it.", replacement: "Small firms often lack such assets.", reason: "clearer object", kind: "clarity" },
  { quote: "Banks ask for collateral.", replacement: "Banks ask for collateral. For example, lenders ask for property.", reason: "add example", kind: "new_example" },
] });
assert.equal(a2.summary.applied, 1); assert.equal(a2.summary.proposals_pending, 1);
const aud = await (await tool("revision_audit")).handler({ revision_id: a2.revision_id });
assert.equal(aud.units.length, 2); assert.ok(aud.units.every(u => "original" in u && "revised" in u && "reason" in u)); assert.equal(aud.profile_version, S.activeVersion("test-author"));
assert.equal(aud.units.find(u => u.kind === "new_example").approval, "pending");
const ap = await tool("revision_approve");
assert.match((await ap.handler({ revision_id: a2.revision_id, approver: "", units: [2] })).error, /Name/);
const apr = await ap.handler({ revision_id: a2.revision_id, approver: "Test Author", units: [2] });
assert.match(apr.revised_text, /For example, lenders ask for property/); assert.equal(apr.status, "complete");
const rb = await tool("revision_rollback");
const part = await rb.handler({ revision_id: a2.revision_id, units: [1] });
assert.match(part.text, /often lack it\./); assert.match(part.text, /For example/);
const all = await rb.handler({ revision_id: a2.revision_id });
assert.equal(all.text, "Banks ask for collateral. Small firms often lack it."); assert.equal(all.check, true);
assert.equal((await (await tool("revision_audit")).handler({ revision_id: a2.revision_id })).status, "rolled back");

// ---------- multilingual: argument order kept in translation ----------
const fa = "۱. بانک‌ها برای وام ۲۰ درصد وثیقه می‌خواهند (WBES).\n\n۲. شرکت‌های کوچک در ۱۴ روز تصمیم می‌گیرند؛ زمان مهم‌تر از قیمت است.";
const en = "1. Banks require 20 percent collateral for a loan (WBES).\n\n2. Small firms decide within 14 days; time matters more than price.";
const swapped = "1. Small firms decide within 14 days; time matters more than price.\n\n2. Banks require 20 percent collateral for a loan (WBES).";
assert.equal(I.translationOrder(fa, en).pass, true);
assert.equal(I.translationOrder(fa, swapped).pass, false);
const tr = "1. Bankalar kredi için yüzde 20 teminat istiyor (WBES).\n\n2. Küçük firmalar 14 gün içinde karar veriyor.";
assert.equal(I.translationOrder(tr, en).pass, true, "Turkish notes");

// ---------- calibration and voice review ----------
const VOC = "firm bank route lease credit owner supplier order delay cash buffer equipment contract deadline approval usable funds evidence record sample decision window clause date".split(" ");
let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const mk = (i, long) => Array.from({ length: long ? 45 : 12 }, () => long ? "I " + Array.from({ length: 18 + Math.floor(rnd() * 8) }, () => VOC[Math.floor(rnd() * VOC.length)]).join(" ") + "." : `I kept group ${i} short.`).join(" ");
const samples = [...Array.from({ length: 10 }, (_, i) => ({ text: mk(i, true), label: "original_author", genre: "academic", source_document: "d" + i })), { text: mk(99, false), label: "generated" }, { text: mk(98, false), label: "edited" }];
const cal = K.calibrate(samples);
assert.equal(cal.used, 10); assert.equal(cal.excluded, 2);
assert.equal(cal.baselines["en:academic"].held_out_documents, 2, "20% of documents held out");
assert.ok(cal.baselines["en:academic"].sentence_length.mean > 15, "generated short samples did not enter the baseline");
assert.ok(!JSON.stringify(cal).includes(samples[0].text.slice(0, 60)), "no sample text stored");
assert.ok(cal.holdout["en:academic"].share_within_p10_p90 >= 0);
assert.throws(() => K.calibrate([{ text: "x" }]), /label/);
const cp = await (await tool("calibrate_profile")).handler({ samples: samples.map(s => ({ ...s })), save: true });
assert.ok(cp.saved_version); assert.ok(S.load("test-author").baselines["en:academic"]);
const vr = R.review({ text: "Moreover, the pivotal landscape of WB EMS matters a lot here for many firms today.\n\nWe screened the records of the sample against the registered criteria and kept each decision with evidence.", protected_terms: ["WB-EMS"] });
const notes = vr.results.flatMap(p => p.notes.map(n => n.type));
for (const t of ["opener", "avoided phrase", "terminology"]) assert.ok(notes.includes(t), t);
assert.ok(notes.includes("person"), "single-authored: profile prefers I");
assert.match(vr.note, /not proof of authorship/);


// ---------- paragraph decisions (KEEP, CLEAN, RECONSTRUCT, REVIEW, LOCK) ----------
const kace = R.review({ text: [
  "A large cash buffer or high inventory balance carries a cost, but it can also protect the firm against a shortage that would be more expensive.",
  "Cash, inventories and investment interact. Huynh (2024) finds shorter cycles (Huynh, 2024); Gatchev et al. (2010) model joint decisions (Gatchev et al., 2010); Hu (2017) studies debt maturity (Hu, 2017).",
  "We define usable activation as finance that can be drawn by the date of a named commitment, so that A = F − D holds for every episode in the sample.",
  "Moreover, the landscape of financing is wide for small firms in the region.",
  "Collateral requirements cause firms to stop applying for bank loans in every market we know.",
].join("\n\n") });
assert.deepEqual(kace.results.map(p => p.decision), ["KEEP", "RECONSTRUCT", "LOCK", "CLEAN", "REVIEW"]);
const lk = await rev.handler({ text: "We define usable activation as finance that can be drawn by a date, so that A = F − D holds.", mode: "assisted", edits: [{ quote: "can be drawn", replacement: "is drawable", reason: "shorter" }] });
assert.equal(lk.summary.locked, 1); assert.equal(lk.changed, false);
assert.equal((await rev.handler({ text: "We define usable activation as finance that can be drawn by a date, so that A = F − D holds.", mode: "assisted", unlock: true, edits: [{ quote: "can be drawn by a date", replacement: "can be drawn by the date", reason: "article" }] })).summary.applied, 1);

// ---------- detector reliability (measures detectors; never tunes text) ----------
const det = await tool("detector_reliability");
const rows = [];
for (let i = 0; i < 10; i++) rows.push({ item: "h" + i, provenance: i < 5 ? "pre_genai" : "author_verified", group: i % 2 ? "human_nonnative" : "human_native", tool: "A", run: 1, label: i < 2 ? "red" : "green" });
for (let i = 0; i < 10; i++) rows.push({ item: "g" + i, provenance: "generated", tool: "A", run: 1, label: i < 8 ? "ai" : "human" });
for (let i = 0; i < 10; i++) rows.push({ item: "h" + i, provenance: i < 5 ? "pre_genai" : "author_verified", tool: "A", run: 2, label: i < 4 ? "ai" : "human" });
for (let i = 0; i < 10; i++) rows.push({ item: "g" + i, provenance: "generated", tool: "B", run: 1, score: i * 10, threshold: 50 });
const dr = await det.handler({ rows });
const A = dr.accuracy.find(x => x.tool === "A");
assert.equal(A.false_positive_rate.k, 2 + 4, "both runs counted"); assert.equal(A.sensitivity.value, 0.8);
assert.ok(A.false_positive_rate.ci95[0] < A.false_positive_rate.value);
assert.equal(dr.stability.find(x => x.tool === "A").changed_label.k, 2, "two human items changed label on re-run");
assert.equal(dr.agreement[0].common_items, 10);
assert.equal(dr.false_positives.length, 6);
assert.ok(!/feature|attribution|rewrite/i.test(JSON.stringify(Object.keys(A))), "no feature attribution");
assert.match((await det.handler({ rows: [{ item: "x", label: "maybe" }] })).error, /label/);

// ---------- authorship provenance ----------
const pv = await tool("authorship_provenance");
await pv.handler({ action: "record", document_id: "slr1", actor: "author", stage_action: "first draft", text: "draft text" });
await pv.handler({ action: "record", document_id: "slr1", actor: "ai_assisted", stage_action: "language editing of Sections 2-4", text: "edited text" });
const pr = await pv.handler({ document_id: "slr1" });
assert.equal(pr.stages.length, 2); assert.equal(pr.ai_assisted_stages.length, 1); assert.ok(pr.stages.every(s => /^[0-9a-f]{64}$/.test(s.sha256)));
assert.match((await pv.handler({ action: "record", document_id: "slr1", actor: "ghost", stage_action: "x" })).error, /actor/);

// ---------- scientific integrity tool ----------
const si = await tool("scientific_integrity_check");
assert.equal((await si.handler({ original: "Size is associated with growth (Smith, 2020).", revised: "Size causes growth (Smith, 2020)." })).status, "keep_original");
assert.equal((await si.handler({ source_text: fa, translation: swapped })).pass, false);

// ---------- optional AI signal: diagnostic, not fitted, no local model by default ----------
const AS = (await import("../../core/aisignal.js")).default;
const sg = await AS.signal("We screened the records. Most firms did not apply. The evidence is descriptive only, and the sample is small.", { perplexity: true });
assert.equal(sg.diagnostic_only, true); assert.equal(sg.fitted, false); assert.equal(sg.local_model.available, false);
assert.ok(sg.features.burstiness >= -1 && sg.features.burstiness <= 1);

// switching the profile off: no defaults apply
await ctl.handler({ action: "disable" }); assert.equal(C.select({}).disabled, true);
await ctl.handler({ action: "enable" }); assert.ok(!C.select({}).disabled);

// ---------- no-evasion rule ----------
const root = path.join(path.dirname(new URL(import.meta.url).pathname), "../..");
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.(js|R)$/.test(e.name) ? [path.join(d, e.name)] : []);
const code = ["core", "tools", "mcp", "scripts"].flatMap(d => walk(path.join(root, d))).map(f => [f, fs.readFileSync(f, "utf8")]);
for (const [f, src] of code.filter(([f]) => /core\/author\/|tools\/(academic_revision|revision_|author_|calibrate_profile|scientific_integrity_check|authorship_provenance)/.test(f)))
  assert.ok(!/aistyle|aisignal|ai_style|perplexity/.test(src), `${f} must not use the AI-signal`);
const sig = fs.readFileSync(path.join(root, "core/aisignal.js"), "utf8");
assert.ok(!/import .*(revise|apply|fixSentence|proofread)/.test(sig) && !/\bwhile\s*\(/.test(sig), "aisignal is diagnostic only");
for (const [f, src] of code) {
  // no loop that rewrites text and re-scores it against a detector
  assert.ok(!/(while|for)\s*\([^)]*(score|signal|probability|band)[^)]*\)[\s\S]{0,400}(fixSentence|applyReplacements|revise\(|replace\()/.test(src), `${f}: rewrite loop against a detector score`);
  assert.ok(!/function\s+\w*(humani[sz]e|evade|evasion|undetect)\w*/i.test(src), `${f}: evasion function`);
}
const aist = fs.readFileSync(path.join(root, "core/aistyle.js"), "utf8");
assert.ok(!/\bwhile\s*\(/.test(aist), "ai_style_check applies its listed fixes once; it does not iterate on the score");
console.log("phase16 author identity: ok");
