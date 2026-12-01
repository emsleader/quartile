// author_context_select: only the profile entries that apply to this task, with the precedence rules resolved.
// Private entries (biography, personal traits) are left out of manuscript work; they are returned only for
// correspondence when the author authorises it.
import S from "./store.js";
import P from "./precedence.js";
import AD from "./adapt.js";

const TASK_FIELDS = {
  draft: ["genre_preferences", "argumentation_patterns", "editorial_rules", "protected_terms", "author_decisions", "expertise", "research_portfolio"],
  revise: ["genre_preferences", "argumentation_patterns", "editorial_rules", "protected_terms", "author_decisions"],
  copyedit: ["genre_preferences", "editorial_rules", "protected_terms", "author_decisions"],
  translate: ["multilingual_examples", "genre_preferences", "editorial_rules", "protected_terms", "author_decisions"],
  review: ["genre_preferences", "editorial_rules", "protected_terms", "author_decisions", "argumentation_patterns"],
  correspondence: ["genre_preferences", "editorial_rules", "protected_terms", "author_decisions", "expertise"],
  presentation: ["genre_preferences", "editorial_rules", "protected_terms", "author_decisions"],
};
export const TASKS = Object.keys(TASK_FIELDS);
const fits = (sc = {}, q) => (!sc.genre || sc.genre === q.genre) && (!sc.language || !q.language || sc.language === q.language) && (!sc.section || !q.section || sc.section === q.section) && (!sc.paper_type || !q.paper_type || sc.paper_type === q.paper_type) && (!sc.audience || !q.audience || sc.audience === q.audience);
const asRules = (list, level) => (list || []).map((x, i) => typeof x === "string" ? { level, key: guessKey(x) || `${level}:${i}`, value: x, source: level } : { level, source: level, ...x });
// plain-text instructions that touch a known key compete with the profile rule for that key
function guessKey(t) { if (/\b(US|American) spelling\b/i.test(t) || /\b(UK|British) spelling\b/i.test(t)) return "spelling"; if (/\bfirst person\b|\buse (?:"?I"?|"?we"?)\b/i.test(t)) return "person"; return null; }

// a reason per selected entry (ACT-06)
function reasonFor(r) {
  if (r.level !== "profile" && r.level !== "paper_override") return `${r.level} rule`;
  const sc = r.scope || {}, parts = [`field ${r.field} applies to this task`];
  for (const k of ["genre", "language", "section", "paper_type", "audience"]) if (sc[k]) parts.push(`${k} ${sc[k]} matches`);
  return parts.join("; ") + ` (${r.verification_status}, confidence ${r.confidence})`;
}
export function select({ author_id, task = "revise", genre = "academic", language = "en", section, audience, paper_id, paper_type, instructions = [], journal_rules = [], include_private = false, authorised = false } = {}) {
  const id = S.resolveId(author_id), prof = S.load(id);
  if (!TASK_FIELDS[task]) throw new Error("task: " + TASKS.join(", "));
  if (!prof.enabled) return { author_id: id, profile_version: prof.profile_version, disabled: true, entries: [], note: "The author has switched this profile off: no profile defaults apply." };
  const q = { genre, language, section, audience, paper_type }, fields = TASK_FIELDS[task];
  const privateAllowed = include_private && authorised && (genre === "correspondence" || genre === "business");
  const pick = e => e.enabled && e.privacy_class !== "sensitive_excluded" && fields.includes(e.field) && fits(e.scope, q) && (e.privacy_class === "public" || privateAllowed);
  const entries = prof.entries.filter(pick), over = S.overrides(id, paper_id).filter(pick);
  const rules = [...asRules(instructions, "instruction"), ...asRules(journal_rules, "journal"), ...P.INTEGRITY_RULES, ...over.map(e => ({ ...e, level: "paper_override" })), ...entries.map(e => ({ ...e, level: "profile" }))];
  const res = P.resolve(rules);
  const baseline = prof.baselines?.[`${language}:${genre}`] || null;
  return {
    author_id: id, profile_version: prof.profile_version, task, genre, language, section: section || null, paper_id: paper_id || null,
    precedence: P.LEVELS, effective_rules: res.effective.map(r => ({ level: r.level, key: P.keyOf(r), value: r.value, ...(r.check ? { check: r.check } : {}), status: r.verification_status || null, id: r.entry_id || null, reason: reasonFor(r) })),
    overridden: res.overridden.map(o => ({ value: o.rule.value, level: o.rule.level, by: o.by })),
    protected_terms: [...new Set([...entries, ...over].filter(e => e.field === "protected_terms").map(e => e.value))],
    baseline, baseline_note: baseline ? `Calibrated from ${baseline.samples} original samples (${baseline.calibrated}).` : "No calibrated baseline for this language and genre: style statements in the profile are provisional guidance, not measured author statistics.",
    adaptation: AD.personalTargets(prof, { language, genre, section }),
    private_included: privateAllowed,
    counts: { profile_entries: entries.length, paper_overrides: over.length, provisional: entries.filter(e => e.verification_status === "provisional").length },
    note: "Higher levels win: current instruction > journal rules > scientific integrity > paper-specific overrides > profile defaults. Provisional entries are guidance only.",
  };
}
export default { select, TASKS };
