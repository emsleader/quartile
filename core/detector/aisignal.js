// Optional AI-signal diagnostic (off by default). Combines the transparent style features of ai_style_check with
// two distribution features — burstiness (variation of sentence length) and, when a small open language model is
// installed locally, perplexity — through a logistic model whose coefficients are estimated in R
// (scripts/aisignal-fit.R) from a labelled corpus.
//
// Status: no coefficients ship with Quartile. They need a labelled corpus that includes human-written academic
// text by non-native authors, so the false-positive rate on that group can be reported. Until
// data/aisignal-coefficients.json exists, the diagnostic returns the features and says the model is not fitted.
//
// HARD RULE: this is a diagnostic that flags passages the author may want to rewrite himself. No code in Quartile
// rewrites text until a detector score drops, internal or third-party, and none may be added (tested in
// tests/phases/phase16-author.test.js).
import fs from "node:fs";
import AI from "../aistyle.js";

const COEF = new URL("../../data/aisignal-coefficients.json", import.meta.url);
export const FEATURE_NAMES = ["stock", "dashes", "notBut", "triads", "openers", "closers", "cv", "burstiness", "perplexity"];

/** Local perplexity with a small causal language model (transformers.js), never downloaded unless allowed. */
export async function localPerplexity(text, { model = process.env.QUARTILE_LM || "Xenova/distilgpt2", allowDownload = process.env.QUARTILE_LM_DOWNLOAD === "1", maxTokens = 1024 } = {}) {
  let T; try { T = await import("@huggingface/transformers"); } catch { return { available: false, reason: "Optional package @huggingface/transformers is not installed. Install it and a small open model locally (for example Xenova/distilgpt2, Apache-2.0) to add perplexity." }; }
  try {
    T.env.allowRemoteModels = !!allowDownload;
    const tok = await T.AutoTokenizer.from_pretrained(model), lm = await T.AutoModelForCausalLM.from_pretrained(model);
    const enc = await tok(String(text).slice(0, 20000), { truncation: true, max_length: maxTokens }), ids = Array.from(enc.input_ids.data, Number);
    const out = await lm(enc), V = out.logits.dims[2], data = out.logits.data; let nll = 0;
    for (let i = 0; i + 1 < ids.length; i++) { let mx = -Infinity; for (let v = 0; v < V; v++) mx = Math.max(mx, data[i * V + v]); let z = 0; for (let v = 0; v < V; v++) z += Math.exp(data[i * V + v] - mx); nll -= data[i * V + ids[i + 1]] - mx - Math.log(z); }
    return { available: true, model, tokens: ids.length, perplexity: +Math.exp(nll / Math.max(ids.length - 1, 1)).toFixed(2) };
  } catch (e) { return { available: false, reason: "Local model could not run: " + e.message }; }
}

export function features(text) {
  const m = AI.measure(text), S = String(text).split(/(?<=[.!?])\s+/).map(s => s.split(/\s+/).length).filter(n => n >= 4);
  const mean = S.reduce((a, b) => a + b, 0) / Math.max(S.length, 1), sd = Math.sqrt(S.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(S.length - 1, 1));
  return { ...m.rates, burstiness: +(mean ? (sd - mean) / (sd + mean) : 0).toFixed(3) }; // Goh-Barabási burstiness of sentence length, -1..1
}

export async function signal(text, { perplexity = false } = {}) {
  const f = features(text), lm = perplexity ? await localPerplexity(text) : { available: false, reason: "not requested" };
  if (lm.available) f.perplexity = lm.perplexity;
  let model = null; try { model = JSON.parse(fs.readFileSync(COEF, "utf8")); } catch { /* not fitted */ }
  const base = { kind: "ai_signal", diagnostic_only: true, features: f, local_model: lm,
    rule: "Diagnostic only: it flags passages you may want to rewrite yourself. It is not proof of authorship and must never be used as a target to optimise." };
  if (!model) return { ...base, fitted: false, note: "No coefficients are installed (data/aisignal-coefficients.json). Fit them in R with scripts/aisignal-fit.R on a labelled corpus that includes human academic text by non-native authors." };
  const missing = Object.keys(model.coefficients).filter(k => k !== "(Intercept)" && f[k] === undefined);
  if (missing.length) return { ...base, fitted: true, probability: null, note: "The fitted model needs features that are not available here: " + missing.join(", ") };
  const z = Object.entries(model.coefficients).reduce((a, [k, b]) => a + b * (k === "(Intercept)" ? 1 : f[k]), 0);
  return { ...base, fitted: true, probability: +(1 / (1 + Math.exp(-z))).toFixed(3), model: { fitted: model.fitted, auc: model.auc, fpr_human_nonnative: model.fpr_human_nonnative, n: model.n, data: model.data_description } };
}
export default { signal, features, localPerplexity, FEATURE_NAMES };
