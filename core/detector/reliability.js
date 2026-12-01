// Detector reliability (Quartile Detector Reliability Benchmark, QDRB). Measures how reliable AI-text detectors are
// on texts whose origin is known: accuracy, false positives (above all on human academic text), stability when the
// same text is checked again, and agreement between tools.
//
// Scope, on purpose: this module measures detectors; it does not explain them. It reports no feature attributions,
// no "what makes a passage turn red" and no text changes, so it cannot be used to tune text against a detector.
// Detector output is a diagnostic, never proof of authorship and never an optimisation target.
export const PROVENANCE = ["pre_genai", "author_verified", "generated", "human_ai_edited"];
const HUMAN = new Set(["pre_genai", "author_verified"]);
export const LABELS = ["ai", "human", "mixed"];

function wilson(k, n) { if (!n) return null; const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [+((c - h) / d).toFixed(3), +((c + h) / d).toFixed(3)]; }
const rate = (k, n) => ({ value: n ? +(k / n).toFixed(3) : null, k, n, ci95: wilson(k, n) });
function kappa(pairs) {
  if (!pairs.length) return null; const cats = [...new Set(pairs.flat())], n = pairs.length;
  const po = pairs.filter(([a, b]) => a === b).length / n, pe = cats.reduce((s, c) => s + (pairs.filter(p => p[0] === c).length / n) * (pairs.filter(p => p[1] === c).length / n), 0);
  return pe === 1 ? 1 : +((po - pe) / (1 - pe)).toFixed(3);
}
/** rows: [{ item, provenance, tool, run?, condition?, label (ai|human|mixed) or score + threshold, group? }] */
function normalise(rows) {
  return rows.map((r, i) => {
    if (!r.item) throw new Error(`row ${i + 1}: item is required`);
    let label = r.label;
    if (label == null && r.score != null) { if (r.threshold == null) throw new Error(`row ${i + 1}: a score needs a threshold`); label = +r.score >= +r.threshold ? "ai" : "human"; }
    label = String(label || "").toLowerCase(); if (["red", "orange", "flagged", "likely ai", "ai-generated"].includes(label)) label = "ai"; if (["green", "not flagged", "human-written"].includes(label)) label = "human";
    if (!LABELS.includes(label)) throw new Error(`row ${i + 1}: label must be ai, human or mixed (or a score with a threshold)`);
    if (r.provenance && !PROVENANCE.includes(r.provenance)) throw new Error(`row ${i + 1}: provenance must be ${PROVENANCE.join(", ")}`);
    return { item: String(r.item), provenance: r.provenance || null, tool: r.tool || "detector", run: String(r.run ?? 1), condition: r.condition || null, label, group: r.group || null };
  });
}

export function accuracy(rows, { mixed_as = "ai" } = {}) {
  const R = normalise(rows).filter(r => r.provenance), tools = [...new Set(R.map(r => r.tool))];
  return tools.map(t => {
    const T = R.filter(r => r.tool === t).map(r => ({ ...r, pos: (r.label === "mixed" ? mixed_as : r.label) === "ai" }));
    const gen = T.filter(r => r.provenance === "generated"), hum = T.filter(r => HUMAN.has(r.provenance)), edited = T.filter(r => r.provenance === "human_ai_edited");
    const tp = gen.filter(r => r.pos).length, fp = hum.filter(r => r.pos).length;
    const byGroup = {}; for (const r of hum) { const g = r.group || r.provenance; (byGroup[g] ||= { k: 0, n: 0 }); byGroup[g].n++; if (r.pos) byGroup[g].k++; }
    return { tool: t, observations: T.length,
      sensitivity: rate(tp, gen.length), specificity: rate(hum.length - fp, hum.length), false_positive_rate: rate(fp, hum.length), false_negative_rate: rate(gen.length - tp, gen.length),
      false_positive_rate_by_group: Object.fromEntries(Object.entries(byGroup).map(([g, v]) => [g, rate(v.k, v.n)])),
      human_ai_edited_flagged: rate(edited.filter(r => r.pos).length, edited.length),
      note: "Human = pre-generative-AI texts and texts the author verified as his own. Human texts edited with AI help are reported apart: their true class is not 'generated'." };
  });
}

/** Same tool, same item, checked more than once (re-runs or conditions such as PDF vs Word). */
export function stability(rows) {
  const R = normalise(rows), out = [];
  for (const t of [...new Set(R.map(r => r.tool))]) {
    const T = R.filter(r => r.tool === t), byItem = new Map(); T.forEach(r => { (byItem.has(r.item) || byItem.set(r.item, [])); byItem.get(r.item).push(r); });
    const multi = [...byItem.values()].filter(v => v.length >= 2), stable = multi.filter(v => new Set(v.map(r => r.label)).size === 1).length;
    const pairs = multi.map(v => [v[0].label, v[1].label]), matrix = {};
    for (const [a, b] of pairs) { (matrix[a] ||= {}); matrix[a][b] = (matrix[a][b] || 0) + 1; }
    const conds = [...new Set(T.map(r => r.condition).filter(Boolean))];
    out.push({ tool: t, items_checked_more_than_once: multi.length, same_label_every_time: rate(stable, multi.length), changed_label: rate(multi.length - stable, multi.length), kappa_first_vs_second: kappa(pairs), transitions_first_to_second: matrix, conditions: conds,
      note: "A changed label on identical text shows instability; with different surrounding text or formats it shows sensitivity to context, not an error rate." });
  }
  return out;
}

export function agreement(rows) {
  const R = normalise(rows).filter(r => r.run === "1" || r.run === "first"), tools = [...new Set(R.map(r => r.tool))], out = [];
  for (let i = 0; i < tools.length; i++) for (let j = i + 1; j < tools.length; j++) {
    const a = new Map(R.filter(r => r.tool === tools[i]).map(r => [r.item, r.label])), pairs = R.filter(r => r.tool === tools[j] && a.has(r.item)).map(r => [a.get(r.item), r.label]);
    out.push({ tools: [tools[i], tools[j]], common_items: pairs.length, raw_agreement: rate(pairs.filter(([x, y]) => x === y).length, pairs.length), kappa: kappa(pairs) });
  }
  return out;
}

/** Human texts a detector labelled AI: listed for a person to review (item ids only). */
export function falsePositives(rows) {
  return normalise(rows).filter(r => HUMAN.has(r.provenance) && r.label !== "human").map(r => ({ item: r.item, tool: r.tool, run: r.run, condition: r.condition, provenance: r.provenance, label: r.label, group: r.group }));
}
export default { accuracy, stability, agreement, falsePositives, PROVENANCE, LABELS };
