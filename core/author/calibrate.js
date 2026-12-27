// Author voice calibration (Module 3; CAL-01…08). Baselines per language and genre from verified original-author
// samples only. Each sample records identifier, source, source document, language, genre, authorship label,
// author confirmation, permission, date and SHA-256 (CAL-01). Only original_author samples that the author confirmed
// and permitted define a baseline (CAL-02). About 20% of independent SOURCE DOCUMENTS are held out, with a
// near-duplicate check so that no held-out text leaks into training (CAL-05). Below the documented minimum the
// result is insufficient_data and no baseline is written (CAL-06). Segmentation is language-aware for English,
// Persian and Turkish (CAL-04). No sample text is stored: measures and checksums only.
import crypto from "node:crypto";
import { voiceProfile, shingles } from "../proofread/voice.js";
import { parseText } from "../text/parse.js";

export const LABELS = ["original_author", "co_authored", "translated", "edited", "generated"];
export const GENRES = ["academic", "business", "correspondence", "spoken"];
export const MINIMUM = { train_documents: 5, train_sentences: 300, holdout_documents: 1 };
const LINKS = { en: ["but", "so", "still", "here", "in practice", "for example", "conversely", "thus", "however", "moreover", "furthermore", "additionally", "therefore", "because", "while", "yet", "instead", "first", "second", "finally"],
  fa: ["اما", "ولی", "بنابراین", "زیرا", "چون", "همچنین", "در نتیجه", "برای مثال", "یعنی", "سپس"], tr: ["ama", "fakat", "ancak", "bu nedenle", "çünkü", "örneğin", "ayrıca", "sonuç olarak", "yani", "oysa"] };
const sha = t => crypto.createHash("sha256").update(t).digest("hex");
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return +(s[lo] + (s[hi] - s[lo]) * (i - lo)).toFixed(1); };
const lower = (t, lang) => lang === "tr" ? t.replace(/I/g, "ı").replace(/İ/g, "i").toLowerCase() : t.toLowerCase();

/** Language-aware sentences (CAL-04). English uses the manuscript parser; Persian and Turkish use their own marks. */
export function sentencesOf(t, lang = "en") {
  if (lang === "fa") return String(t).split(/(?<=[.!?؟])\s+|\n+/).map(s => s.trim()).filter(s => s.split(/\s+/).length >= 3);
  if (lang === "tr") return String(t).split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ0-9"“(])|\n+/).map(s => s.trim()).filter(s => s.split(/\s+/).length >= 3);
  return parseText(t).sentences.filter(s => s.section !== "references").map(s => s.text).filter(s => s.split(/\s+/).length >= 3);
}
const wordCount = s => s.split(/\s+/).filter(Boolean).length; // ZWNJ stays inside Persian words

export function measure(texts, lang = "en") {
  const sents = texts.flatMap(t => sentencesOf(t, lang)), lens = sents.map(wordCount);
  const paras = texts.flatMap(t => String(t).split(/\n\s*\n/).map(p => p.trim()).filter(p => wordCount(p) >= 8)), plens = paras.map(wordCount);
  const words = lens.reduce((a, b) => a + b, 0) || 1, low = " " + lower(texts.join(" "), lang) + " ";
  const links = Object.fromEntries((LINKS[lang] || LINKS.en).map(l => [l, +(1000 * (low.match(new RegExp("(^|[.;:!?؟،]\\s+)" + l + "(?=[\\s,،])", "gu")) || []).length / words).toFixed(2)]).filter(([, v]) => v > 0));
  const openers = new Map(); sents.forEach(s => { const w = lower(s.split(/\s+/)[0].replace(/[^\p{L}'-]/gu, ""), lang); if (w) openers.set(w, (openers.get(w) || 0) + 1); });
  const out = {
    sentences: lens.length, words,
    sentence_length: { mean: lens.length ? +(words / lens.length).toFixed(1) : null, p10: q(lens, .1), p25: q(lens, .25), p50: q(lens, .5), p75: q(lens, .75), p90: q(lens, .9) },
    paragraph_length: { paragraphs: plens.length, p25: q(plens, .25), p50: q(plens, .5), p75: q(plens, .75) },
    openers: [...openers.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 15).map(([w, n]) => ({ word: w, share: +(n / (lens.length || 1)).toFixed(3) })),
    linking_words_per_1000: links,
  };
  if (lang === "en") {
    const vp = voiceProfile(texts);
    Object.assign(out, { first_person: { I_per_sentence: +(sents.filter(s => /\b(I|my|me)\b/.test(s)).length / (lens.length || 1)).toFixed(3), we_per_sentence: +(sents.filter(s => /\b(we|our|us)\b/i.test(s)).length / (lens.length || 1)).toFixed(3), author_per_sentence: +(sents.filter(s => /\b(I|my|we|our)\b/.test(s) || /\b(we|our)\b/i.test(s)).length / (lens.length || 1)).toFixed(3) },
      passive_share: vp.passive_share, preferred_verbs: vp.preferred_verbs, characteristic_phrases: (vp.terms || []).slice(0, 15),
      example_types: { for_example: (low.match(/\bfor example\b|\bfor instance\b|\be\.g\./g) || []).length, constructed: (low.match(/\b(constructed|invented|hypothetical|illustrat\w+)\b/g) || []).length } });
  }
  out.heuristic = lang === "en" ? ["passive voice: be-verb + participle pattern", "first person: pronoun counts", "openers and links: first word and listed links"] : ["sentence marks and whitespace words only; no person, passive or phrase measures for this language"];
  return out;
}

/** samples: [{ text, label, language?, genre?, source_document?, source?, author_confirmed?, permission?, date?, id? }] */
export function calibrate(samples, labels) {
  const items = samples.map((s, i) => { const o = typeof s === "string" ? { text: s, label: labels?.[i] } : { ...s, label: s.label || labels?.[i] }; o.sha256 = sha(o.text); o.id = o.id || o.sha256.slice(0, 12); o.source_document = o.source_document || o.id; return o; });
  const bad = items.filter(s => !LABELS.includes(s.label)); if (bad.length) throw Object.assign(new Error("Every sample needs a label: " + LABELS.join(", ") + "."), { code: "E_SCHEMA" });
  const badGenre = items.filter(s => s.genre && !GENRES.includes(s.genre)); if (badGenre.length) throw Object.assign(new Error("genre: " + GENRES.join(", ")), { code: "E_SCHEMA" });
  const counts = Object.fromEntries(LABELS.map(l => [l, items.filter(s => s.label === l).length]));
  const usable = items.filter(s => s.label === "original_author" && s.author_confirmed !== false && s.permission !== false);
  const groups = new Map(); for (const s of usable) { const k = `${s.language || "en"}:${s.genre || "academic"}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
  const baselines = {}, holdout = {}, insufficient = {};
  for (const [k, g] of groups) {
    const lang = k.split(":")[0], docs = [...new Set(g.map(s => s.source_document))].sort((a, b) => sha(a) < sha(b) ? -1 : 1);
    const nHold = docs.length >= MINIMUM.train_documents + MINIMUM.holdout_documents ? Math.max(1, Math.round(docs.length * 0.2)) : 0;
    const testDocs = new Set(docs.slice(0, nHold)), trainDocs = () => g.filter(s => !testDocs.has(s.source_document));
    // near-duplicate check: a held-out document sharing 8-word sequences with training text is moved to training
    const trainSh = new Set(trainDocs().flatMap(s => [...shingles(s.text)])), leaked = [];
    for (const d of [...testDocs]) { const sh = g.filter(s => s.source_document === d).flatMap(s => [...shingles(s.text)]); const shared = sh.filter(x => trainSh.has(x)).length; if (sh.length && shared / sh.length > 0.2) { testDocs.delete(d); leaked.push(d); } }
    const train = trainDocs(), test = g.filter(s => testDocs.has(s.source_document)), b = measure(train.map(s => s.text), lang);
    const trainDocCount = new Set(train.map(s => s.source_document)).size;
    if (trainDocCount < MINIMUM.train_documents || b.sentences < MINIMUM.train_sentences) { insufficient[k] = { status: "insufficient_data", train_documents: trainDocCount, train_sentences: b.sentences, minimum: MINIMUM }; continue; }
    const perDoc = [...new Set(train.map(s => s.source_document))].map(d => ({ document: sha(d).slice(0, 12), m: measure(train.filter(s => s.source_document === d).map(s => s.text), lang) }));
    baselines[k] = { ...b, documents: trainDocCount, samples: train.length, held_out_documents: testDocs.size, near_duplicates_moved_to_training: leaked.length, sample_sha256: train.map(s => s.sha256),
      per_document: perDoc.map(d => ({ document: d.document, mean_sentence_words: d.m.sentence_length.mean, we_per_sentence: d.m.first_person?.we_per_sentence ?? null, author_per_sentence: d.m.first_person?.author_per_sentence ?? null, passive_share: d.m.passive_share ?? null, paragraph_words: d.m.paragraph_length.p50 })), calibrated: new Date().toISOString().slice(0, 10), status: "observed" };
    if (test.length) {
      const lens = test.flatMap(s => sentencesOf(s.text, lang)).map(wordCount), t = measure(test.map(s => s.text), lang);
      holdout[k] = { documents: testDocs.size, sentences: lens.length, share_within_p10_p90: +(lens.filter(n => n >= b.sentence_length.p10 && n <= b.sentence_length.p90).length / (lens.length || 1)).toFixed(3), expected_share: 0.8, mean_difference_words: +(t.sentence_length.mean - b.sentence_length.mean).toFixed(1) };
    } else holdout[k] = { documents: 0, note: "No independent document left for the hold-out after the near-duplicate check." };
  }
  return { baselines, holdout, insufficient_data: insufficient, counts, used: usable.length, excluded: items.length - usable.length, minimum: MINIMUM,
    note: "Only confirmed, permitted original_author samples define a baseline; the split is by source document. Co-authored, translated, edited and generated samples were counted but not used. Baselines describe the samples given; they are guidance, never an acceptance criterion and never proof of authorship (CAL-08)." };
}
export default { calibrate, measure, sentencesOf, LABELS, GENRES, MINIMUM };
