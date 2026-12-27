// Progressive author adaptation (D9). Starts from the disciplinary reference profile (Q1 corpus) and moves toward
// the author's own measured style as reliable personal evidence accumulates.
//
// For a numeric feature f in a language and genre:
//   θ_personal = (1 − λ) · θ_Q1 + λ · θ_author
//   λ = τ² / (τ² + s²/n)            (normal–normal empirical Bayes shrinkage)
// θ_Q1 = median across Q1 documents; τ = between-document spread in the Q1 corpus (IQR / 1.349);
// θ_author = mean of the author's per-document values (original_author samples only);
// s² = variance between the author's documents (τ² when there is only one document); n = independent documents.
// λ is 0 without personal evidence and approaches 1 as independent documents accumulate. No weight is hard-coded.
// Explicit author instructions are not shrunk: they take precedence (context.js), subject to journal rules and
// integrity. The reference corpus is third-party writing: it never counts as the author's writing.
import fs from "node:fs";

const read = f => JSON.parse(fs.readFileSync(new URL("../../data/" + f, import.meta.url), "utf8"));
// feature map: author measure → Q1 corpus measure (section role or abstract profile)
export const FEATURES = {
  mean_sentence_words: { corpus: "meanSentence", abstract: "meanSentence", author: d => d.mean_sentence_words },
  we_share: { corpus: "weShare", abstract: "weShare", author: d => d.author_per_sentence ?? d.we_per_sentence },
  passive_share: { corpus: "passiveShare", abstract: "passiveShare", author: d => d.passive_share },
  paragraph_words: { corpus: "paragraphWords", abstract: null, author: d => d.paragraph_words },
};

/** Reference counts, with measured documents separated from metadata-only records and overlaps removed. */
export function referenceCounts() {
  const src = read("corpus-sources.json"), sp = read("style-profile.json"), rs = read("reference-sets/alavi-core-2026.json");
  const full = new Set(src.filter(x => x.measured).map(x => x.doi.toLowerCase())), abs = new Set((sp.sources || []).filter(x => x.doi).map(x => x.doi.toLowerCase())), ref = new Set(rs.items.map(x => x.doi.toLowerCase()));
  const inter = (a, b) => [...a].filter(x => b.has(x)).length;
  return { full_text_measured: full.size, full_text_records: src.length, metadata_only_records: src.length - full.size, abstracts_measured: sp.n, abstract_records_with_doi: abs.size, curated_reference_set: ref.size, curated_set_is_measured: false,
    overlaps: { full_text_and_abstracts: inter(full, abs), abstracts_and_reference_set: inter(abs, ref), full_text_and_reference_set: inter(full, ref) }, distinct_measured_papers: new Set([...full, ...abs]).size,
    note: "The curated reference set lists papers by DOI only; it is not measured and does not enter the baseline. Overlapping DOIs are counted once." };
}

function prior(feature, section) {
  const spec = FEATURES[feature]; if (!spec) return null;
  const cp = read("corpus-profile.json"), sp = read("style-profile.json");
  const q = section && section !== "abstract" ? cp.overall.roles?.[section]?.[spec.corpus] : spec.abstract ? sp.overall.metrics[spec.abstract] : null;
  if (!q || q.median == null) return null;
  const tau = Math.max((q.p75 - q.p25) / 1.349, 1e-6);
  return { theta: q.median, tau, source: section && section !== "abstract" ? `Q1 full-text corpus, ${section} (n = ${cp.overall.n} documents)` : `Q1 abstracts (n = ${sp.overall.n})` };
}

/** perDoc: baseline.per_document rows ({ mean_sentence_words, we_per_sentence, passive_share, paragraph_words }) of the author's ORIGINAL samples for one language and genre. */
export function blend(feature, perDoc, { section } = {}) {
  const pr = prior(feature, section); if (!pr) return { feature, status: "no reference value" };
  const vals = perDoc.map(d => FEATURES[feature].author(d)).filter(v => typeof v === "number" && Number.isFinite(v));
  const n = vals.length;
  if (!n) return { feature, theta_personal: pr.theta, theta_q1: pr.theta, theta_author: null, lambda: 0, n_documents: 0, prior_source: pr.source, status: "reference only (no personal evidence)" };
  const mean = vals.reduce((a, b) => a + b, 0) / n, s2 = n > 1 ? vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : pr.tau ** 2;
  const lambda = pr.tau ** 2 / (pr.tau ** 2 + s2 / n);
  return { feature, theta_personal: +((1 - lambda) * pr.theta + lambda * mean).toFixed(3), theta_q1: pr.theta, theta_author: +mean.toFixed(3), lambda: +lambda.toFixed(3), n_documents: n, tau: +pr.tau.toFixed(3), author_between_document_sd: +Math.sqrt(s2).toFixed(3), prior_source: pr.source, status: n === 1 ? "one document: author variance taken from the reference spread" : "estimated" };
}

/** Held-out check of the blend: does it predict a held-out author document better than the reference alone? */
export function holdout(feature, perDoc, opts = {}) {
  if (perDoc.length < 3) return { feature, status: "insufficient_data", n_documents: perDoc.length };
  let errBlend = 0, errPrior = 0, k = 0;
  for (let i = 0; i < perDoc.length; i++) {
    const train = perDoc.filter((_, j) => j !== i), b = blend(feature, train, opts), y = FEATURES[feature].author(perDoc[i]);
    if (typeof y !== "number" || b.theta_personal == null) continue; errBlend += Math.abs(y - b.theta_personal); errPrior += Math.abs(y - b.theta_q1); k++;
  }
  return { feature, status: "ok", folds: k, mean_abs_error_blend: +(errBlend / k).toFixed(3), mean_abs_error_reference_only: +(errPrior / k).toFixed(3), note: "Leave-one-document-out on the author's own samples. Descriptive; not a validated accuracy." };
}


/** Personal targets for every feature of one language and genre, from the profile's calibrated baseline. */
export function personalTargets(profile, { language = "en", genre = "academic", section } = {}) {
  const b = profile?.baselines?.[`${language}:${genre}`], rows = b?.per_document || [];
  return { language, genre, section: section || null, personal_documents: rows.length, features: Object.keys(FEATURES).map(f => ({ ...blend(f, rows, { section }), holdout: holdout(f, rows, { section }) })), reference: referenceCounts(),
    note: "Disciplinary reference values (Q1) are blended with the author's own measured style; the weight on the author grows with independent documents. Explicit author instructions override these estimates. Guidance only." };
}
export default { blend, holdout, referenceCounts, personalTargets, FEATURES };
