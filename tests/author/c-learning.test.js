// Phase B: Track Changes import, edit classification, preference learning (independent documents, STO-03),
// calibration (CAL-01…06; T17, T18), Persian/Turkish segmentation (CAL-04) and progressive adaptation (D9).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const home = fs.mkdtempSync(path.join(os.tmpdir(), "qa-learn-")); process.env.QUARTILE_HOME = home;
const S = (await import("../../core/author/store.js")).default;
const T = (await import("../../core/author/tracked.js")).default;
const LE = (await import("../../core/author/learn.js")).default;
const K = (await import("../../core/author/calibrate.js")).default;
const AD = (await import("../../core/author/adapt.js")).default;
const tool = async n => (await import(`../../tools/${n}.js`)).default;
const fx = new URL("./fixtures/tracked-synthetic.docx", import.meta.url).pathname;
process.env.QUARTILE_IMPORT_DIRS = path.dirname(fx);
S.create("synth-author", { entries: [] });

// D10: tracked parser — counts, original and revised rebuilt separately, metadata kept, file unchanged
const before = fs.readFileSync(fx);
const imp = await T.parseTracked(fx);
assert.deepEqual(imp.counts, { insertion_elements: 9, deletion_elements: 5, move_from: 1, move_to: 1, character_formatting_changes: 1, paragraph_formatting_changes: 0, paragraphs: 14, paragraphs_with_text_changes: 10, changed_reference_paragraphs: 1, changed_table_paragraphs: 1, changed_body_paragraphs_before_references: 8, comments: 1 });
assert.match(imp.original_text, /A pilot screening was carried out/); assert.doesNotMatch(imp.original_text, /We conducted a pilot/);
assert.match(imp.revised_text, /We conducted a pilot screening/); assert.doesNotMatch(imp.revised_text, /was carried out/);
assert.deepEqual(imp.contributors, ["Editor A"]); assert.ok(imp.paragraphs.find(p => p.comments.length).comments[0].text === "Clarify the unit.");
assert.ok(fs.readFileSync(fx).equals(before), "file unchanged (T24 for imports)");
const cats = Object.fromEntries(T.extractPairs(imp).map(p => [p.added || p.removed, T.classify(p)]));
assert.equal(cats["We conducted a pilot screening before protocol registration"].category, "grammatical"); assert.ok(cats["We conducted a pilot screening before protocol registration"].tags.includes("agency_active_voice"));
assert.equal(cats["expected time to usable funds"].category, "conceptual_clarification");
assert.equal(cats["90"].category, "substantive"); assert.equal(cats["A title"].category, "reference"); assert.ok(cats[","].tags.includes("serial_comma"));
assert.equal(cats["Moved sentence."].category, "structural");

// malicious archives refused
const JSZip = (await import("jszip")).default; const z = new JSZip(); z.file("word/document.xml", "<w:document/>"); z.file("../evil.txt", "x");
const zb = await z.generateAsync({ type: "nodebuffer" }); await assert.rejects(() => T.parseTracked(zb), e => e.code === "E_PATH");
const bomb = new JSZip(); bomb.file("word/document.xml", "a".repeat(90 * 1024 * 1024), { compression: "DEFLATE" });
await assert.rejects(async () => T.parseTracked(await bomb.generateAsync({ type: "nodebuffer", compression: "DEFLATE" })), e => e.code === "E_LIMIT");

// import as evidence; repeated import is not new evidence; one document never yields a proposal
const it = await tool("author_style_import_tracked");
const r1 = await it.handler({ path: fx, document_id: "doc-a", author_confirmed: true });
assert.equal(r1.observations, T.extractPairs(imp).length); assert.equal((await it.handler({ path: fx, document_id: "doc-a2" })).code, "E_DUPLICATE");
let L = LE.learn(); const agency = () => LE.learn().candidates.find(c => c.key === "tag:agency_active_voice");
assert.equal(agency().independent_documents, 1); assert.equal(LE.learn().proposed.length, 0, "one document: no proposal");
// two more documents with the same decision → proposed (never confirmed automatically)
const mk = async (id, text) => { const zz = new JSZip(); const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'; zz.file("word/document.xml", `<w:document ${W}><w:body><w:p><w:del w:author="E"><w:r><w:delText>The data were coded by hand.</w:delText></w:r></w:del><w:ins w:author="E"><w:r><w:t>We coded the data by hand. ${text}</w:t></w:r></w:ins></w:p></w:body></w:document>`); return it.handler({ docx_base64: (await zz.generateAsync({ type: "nodebuffer" })).toString("base64"), document_id: id }); };
await mk("doc-b", "B"); assert.equal(agency().independent_documents, 2);
await mk("doc-c", "C"); assert.equal(agency().independent_documents, 3); assert.equal(agency().status, "proposed");
LE.propose(); assert.ok(S.load().proposals.some(p => p.key === "tag:agency_active_voice")); assert.ok(!S.load().entries.some(e => /agency/.test(e.value)), "not an entry yet");
// conflicting decisions are listed
await (async () => { const zz = new JSZip(); const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'; zz.file("word/document.xml", `<w:document ${W}><w:body><w:p><w:r><w:t>Evidence on </w:t></w:r><w:del w:author="E"><w:r><w:delText>expected time to usable funds</w:delText></w:r></w:del><w:ins w:author="E"><w:r><w:t>timing</w:t></w:r></w:ins><w:r><w:t> is thin.</w:t></w:r></w:p></w:body></w:document>`); await it.handler({ docx_base64: (await zz.generateAsync({ type: "nodebuffer" })).toString("base64"), document_id: "doc-d" }); })();
// author feedback: approval needs the author; reject stops proposals
const fb = await tool("author_style_feedback");
const { authorApproves, withApproval } = await import("../helpers/approve.js");
{ const q = await fb.handler({ key: "tag:agency_active_voice", decision: "approve", confirmed_by_author: true }); assert.equal(q.needs_approval, true, "confirmed_by_author is not approval"); }
const ap = await withApproval(fb, { key: "tag:agency_active_voice", decision: "approve", value: "Report research actions in the active voice with 'we' in co-authored work; keep the passive where the actor does not matter." });
assert.match(ap.record, /^USER DECISION — \d{4}-\d{2}-\d{2} — synth-author: approve/); assert.equal(S.load().entries.find(e => e.entry_id === ap.entry_id).verification_status, "confirmed");
await fb.handler({ key: "tag:concision", decision: "reject" }); assert.match(LE.learn().candidates.find(c => c.key === "tag:concision").status, /rejected/);
// validation by document; rollback of an import
assert.equal(LE.validate().status, "ok"); assert.equal(LE.validate().folds.length, 4);
const rb = await (await tool("author_style_rollback")).handler({ import_id: r1.import_id }); assert.ok(rb.removed);
assert.equal(agency().independent_documents, 2, "withdrawn import no longer counts");
// observations never become original-author calibration samples (T34 for learning)
assert.ok(!JSON.stringify(S.load().baselines).includes("doc-a"));

// T17, T18, CAL-06: calibration
const VOC = "firm bank route lease credit owner supplier order delay cash buffer equipment contract deadline approval usable funds evidence record sample decision window clause date income risk".split(" ");
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const longText = (d, k) => Array.from({ length: 70 }, (_, i) => "We " + Array.from({ length: 18 + Math.floor(rnd() * 10) }, () => VOC[Math.floor(rnd() * VOC.length)]).join(" ") + ".").join(" ");
const samples = Array.from({ length: 6 }, (_, d) => ({ text: longText(d, 1), label: "original_author", source_document: "paper-" + d, author_confirmed: true, permission: true }));
const gen = Array.from({ length: 6 }, (_, d) => ({ text: "Short generated line number " + d + ". Another one here.", label: "generated", source_document: "gen-" + d }));
const cal = K.calibrate([...samples, ...gen, { text: longText(9, 1), label: "edited" }]);
const b = cal.baselines["en:academic"];
assert.ok(b, "baseline built"); assert.equal(cal.used, 6); assert.equal(cal.excluded, 7, "generated and edited samples never enter the baseline (T17)");
assert.equal(b.documents + b.held_out_documents, 6); assert.equal(b.near_duplicates_moved_to_training, 0); assert.equal(b.held_out_documents, 1, "about 20% of documents held out");
assert.ok(b.per_document.length === b.documents && b.per_document.every(d => d.mean_sentence_words > 15));
// T18: a held-out document that repeats training text is moved to training (no leakage)
const dup = [...samples, { text: samples[1].text + " extra", label: "original_author", source_document: "paper-dup" }];
const calDup = K.calibrate(dup), bd = calDup.baselines["en:academic"];
assert.equal(bd.documents + bd.held_out_documents, 7);
const heldIsDup = !bd.sample_sha256.includes((await import("node:crypto")).createHash("sha256").update(dup[6].text).digest("hex"));
if (heldIsDup) assert.fail("a near-duplicate of training text was held out"); // either the duplicate trained, or the held-out doc is clean
// unconfirmed or unpermitted samples do not count
assert.equal(K.calibrate(samples.map(s => ({ ...s, permission: false }))).used, 0);
// CAL-06: too little data → insufficient_data, no baseline
const small = K.calibrate(samples.slice(0, 2)); assert.equal(small.insufficient_data["en:academic"].status, "insufficient_data"); assert.equal(Object.keys(small.baselines).length, 0);
// CAL-04: Persian and Turkish segmentation
assert.equal(K.sentencesOf("بانک‌ها برای وام وثیقه می‌خواهند؟ شرکت‌های کوچک تصمیم می‌گیرند. زمان مهم است و قیمت نه.", "fa").length, 3);
assert.equal(K.sentencesOf("Bankalar teminat istiyor. Küçük firmalar karar veriyor! İşte süre önemli oluyor.", "tr").length, 3);
assert.equal(K.measure(["Bankalar teminat istiyor, ama küçük firmalar karar veriyor. Ama süre önemli oluyor burada."], "tr").linking_words_per_1000.ama > 0, true);

// D9: progressive adaptation
const rc = AD.referenceCounts(); assert.equal(rc.full_text_measured, 141); assert.equal(rc.metadata_only_records, 25); assert.equal(rc.curated_set_is_measured, false);
const none = AD.blend("mean_sentence_words", [], { section: "methods" }); assert.equal(none.lambda, 0); assert.equal(none.theta_personal, none.theta_q1);
const one = AD.blend("mean_sentence_words", [{ mean_sentence_words: 20 }], { section: "methods" }), many = AD.blend("mean_sentence_words", Array.from({ length: 10 }, () => ({ mean_sentence_words: 20 + Math.random() })), { section: "methods" });
assert.ok(one.lambda > 0 && one.lambda < many.lambda && many.lambda <= 1, "λ grows with independent documents");
assert.ok(Math.abs(many.theta_personal - many.theta_author) < Math.abs(one.theta_personal - one.theta_author) + 1e-9);
assert.equal(AD.holdout("mean_sentence_words", [{ mean_sentence_words: 20 }]).status, "insufficient_data");
console.log("author learning: ok");
// A removed positionality, disclosure or limitation sentence is a content change, never a "concision" preference.
{
  const T = (await import("../../core/author/tracked.js")).default;
  const mk = (o, r, removed, added) => ({ original: o, revised: r, removed, added, reference: false, moved: false });
  const c1 = T.classify(mk("The second author owns a consulting firm. Criteria were fixed in advance.", "Criteria were fixed in advance.", "The second author owns a consulting firm. ", ""));
  assert.equal(c1.category, "substantive"); assert.ok(c1.tags.includes("sentence_removed") && !c1.tags.includes("concision"));
  const c2 = T.classify(mk("This study has two limitations here.", "This study has two here.", "limitations", ""));
  assert.equal(c2.category, "substantive"); assert.ok(c2.tags.includes("disclosure_or_limitation"));
  assert.notEqual(T.classify(mk("We used the data in order to test it.", "We used the data to test it.", "in order", "")).category, "substantive");
  console.log("tracked-change disclosure guard: ok");
}
