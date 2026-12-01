// Precedence of instructions (Section 26.2, implemented exactly):
// current explicit instruction > journal rules > scientific integrity rules > paper-specific overrides > permanent profile defaults.
// Rules that share a key compete; the highest level wins and the losers are reported. Paper-specific overrides never
// change the permanent profile: they are resolved here, per request, and stored apart (store.setOverrides).
export const LEVELS = ["instruction", "journal", "integrity", "paper_override", "profile"];
export const rank = level => { const i = LEVELS.indexOf(level); if (i < 0) throw new Error("Unknown precedence level: " + level); return i; };

/** Key that decides which rules compete: an explicit key, else the check (avoid X / spelling / person), else the entry id. */
export function keyOf(r) {
  if (r.key) return r.key;
  const c = r.check; if (c) return c.type === "avoid" ? "avoid:" + c.pattern : c.type === "spelling" ? "spelling" : c.type === "person" ? "person" : c.type + ":" + (c.pattern || "");
  return "entry:" + (r.entry_id || r.id || r.value);
}
/** rules: [{ level, key?, value, check?, id?, source? }] → { effective: [...], overridden: [{ rule, by }] }. */
export function resolve(rules) {
  const best = new Map(), overridden = [];
  for (const r of rules) {
    const k = keyOf(r), cur = best.get(k);
    if (!cur) { best.set(k, r); continue; }
    if (rank(r.level) < rank(cur.level)) { overridden.push({ rule: cur, by: r.level }); best.set(k, r); } else overridden.push({ rule: r, by: cur.level });
  }
  return { order: LEVELS, effective: [...best.values()].sort((a, b) => rank(a.level) - rank(b.level)), overridden };
}
/** Fixed integrity rules: they outrank every profile default and paper override. */
export const INTEGRITY_RULES = [
  { key: "numbers", value: "Numbers, units, dates and equations stay exactly as in the original." },
  { key: "citations", value: "Citations (author, year and position) stay exactly as in the original; no citation is added." },
  { key: "claims", value: "Claim strength, hedges, negation and causal wording stay as in the original." },
  { key: "terms", value: "Defined and protected terms stay identical." },
  { key: "new-content", value: "New claims, new examples, new citations and substantive changes of interpretation are proposals for the author, never applied automatically." },
  { key: "authorship", value: "Keep 'we' in co-authored documents; never put the author's private biography into a manuscript." },
].map(r => ({ ...r, level: "integrity", source: "Quartile integrity rules" }));
export default { LEVELS, rank, resolve, keyOf, INTEGRITY_RULES };
