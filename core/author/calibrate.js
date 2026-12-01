// Calibration: per language and genre baselines from the author's own original writing only.
// Labels: original_author | co_authored | translated | edited | generated. Only original_author samples define a
// baseline; generated or edited text never does, even if the author approved it. 20% of the original samples
// (chosen by a hash of their text, so the split is reproducible) are held out to test the baseline.
// No sample text is stored: only the measures and a SHA-256 per sample.
import crypto from "node:crypto";
import { voiceProfile } from "../proofread/voice.js";
import { parseText } from "../text/parse.js";

export const LABELS = ["original_author", "co_authored", "translated", "edited", "generated"];
export const GENRES = ["academic", "business", "correspondence", "spoken"];
const LINKS = ["but", "so", "still", "here", "in practice", "for example", "conversely", "thus", "however", "moreover", "furthermore", "additionally", "therefore", "because", "while", "yet", "instead", "first", "second", "finally", "in short"];
const sha = t => crypto.createHash("sha256").update(t).digest("hex");
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return +(s[lo] + (s[hi] - s[lo]) * (i - lo)).toFixed(1); };
const sentencesOf = t => parseText(t).sentences.filter(s => s.section !== "references").map(s => s.text).filter(s => s.split(/\s+/).length >= 3);

export function measure(texts) {
  const sents = texts.flatMap(sentencesOf), lens = sents.map(s => s.split(/\s+/).filter(Boolean).length);
  const paras = texts.flatMap(t => String(t).split(/\n\s*\n/).map(p => p.trim()).filter(p => p.split(/\s+/).length >= 8)), plens = paras.map(p => p.split(/\s+/).length);
  const words = lens.reduce((a, b) => a + b, 0) || 1, low = " " + texts.join(" ").toLowerCase() + " ";
  const links = Object.fromEntries(LINKS.map(l => [l, +(1000 * (low.match(new RegExp("(^|[.;:!?]\\s+)" + l + "\\b", "g")) || []).length / words).toFixed(2)]).filter(([, v]) => v > 0));
  const openers = new Map(); sents.forEach(s => { const w = s.split(/\s+/)[0].replace(/[^\p{L}'-]/gu, "").toLowerCase(); if (w) openers.set(w, (openers.get(w) || 0) + 1); });
  const vp = voiceProfile(texts);
  const examples = { for_example: (low.match(/\bfor example\b|\bfor instance\b|\be\.g\./g) || []).length, constructed: (low.match(/\b(constructed|invented|hypothetical|illustrat\w+)\b/g) || []).length, numeric: sents.filter(s => /\d/.test(s) && /\bfor example\b|\bsuch as\b/i.test(s)).length };
  return {
    sentences: lens.length, words,
    sentence_length: { mean: lens.length ? +(words / lens.length).toFixed(1) : null, sd: vp.sentence_length?.sd ?? null, p10: q(lens, .1), p25: q(lens, .25), p50: q(lens, .5), p75: q(lens, .75), p90: q(lens, .9) },
    paragraph_length: { paragraphs: plens.length, p25: q(plens, .25), p50: q(plens, .5), p75: q(plens, .75) },
    first_person: { I_per_sentence: +(sents.filter(s => /\b(I|my|me)\b/.test(s)).length / (lens.length || 1)).toFixed(3), we_per_sentence: +(sents.filter(s => /\b(we|our|us)\b/i.test(s)).length / (lens.length || 1)).toFixed(3) },
    openers: [...openers.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 15).map(([w, n]) => ({ word: w, share: +(n / (lens.length || 1)).toFixed(3) })),
    linking_words_per_1000: links, example_types: examples,
    characteristic_phrases: (vp.terms || []).slice(0, 15), preferred_verbs: vp.preferred_verbs, passive_share: vp.passive_share,
  };
}

/** samples: [{ text, label, language?, genre?, id? }] (labels may also come as a parallel array). */
export function calibrate(samples, labels) {
  const items = samples.map((s, i) => typeof s === "string" ? { text: s, label: labels?.[i] } : { ...s, label: s.label || labels?.[i] });
  const bad = items.filter(s => !LABELS.includes(s.label)); if (bad.length) throw new Error("Every sample needs a label: " + LABELS.join(", ") + ".");
  const badGenre = items.filter(s => s.genre && !GENRES.includes(s.genre)); if (badGenre.length) throw new Error("genre: " + GENRES.join(", "));
  const counts = Object.fromEntries(LABELS.map(l => [l, items.filter(s => s.label === l).length]));
  const orig = items.filter(s => s.label === "original_author");
  const groups = new Map(); for (const s of orig) { const k = `${s.language || "en"}:${s.genre || "academic"}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
  const baselines = {}, holdout = {};
  for (const [k, g] of groups) {
    const sorted = g.map(s => ({ ...s, h: sha(s.text) })).sort((a, b) => a.h < b.h ? -1 : 1);
    const nHold = g.length >= 5 ? Math.max(1, Math.round(g.length * 0.2)) : 0;
    const test = sorted.slice(0, nHold), train = sorted.slice(nHold);
    const b = measure(train.map(s => s.text));
    baselines[k] = { ...b, samples: train.length, held_out: test.length, sample_sha256: train.map(s => s.h), calibrated: new Date().toISOString().slice(0, 10), status: "observed" };
    if (test.length) {
      const t = measure(test.map(s => s.text)), lens = test.flatMap(s => sentencesOf(s.text)).map(s => s.split(/\s+/).length);
      const inBand = lens.filter(n => n >= b.sentence_length.p10 && n <= b.sentence_length.p90).length / (lens.length || 1);
      holdout[k] = { samples: test.length, sentences: lens.length, share_within_p10_p90: +inBand.toFixed(3), expected_share: 0.8, mean_difference_words: +(t.sentence_length.mean - b.sentence_length.mean).toFixed(1), first_person_difference: { I: +(t.first_person.I_per_sentence - b.first_person.I_per_sentence).toFixed(3), we: +(t.first_person.we_per_sentence - b.first_person.we_per_sentence).toFixed(3) } };
    } else holdout[k] = { samples: 0, note: "Fewer than 5 original samples: nothing held out. Add samples before trusting this baseline." };
  }
  return { baselines, holdout, counts, used: orig.length, excluded: items.length - orig.length,
    note: "Only samples labelled original_author define a baseline. Co-authored, translated, edited and generated samples were counted but not used. Baselines describe the samples given; they are estimates, not proof of authorship." };
}
export default { calibrate, measure, LABELS, GENRES };
