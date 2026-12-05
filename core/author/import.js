// Import a Markdown writing-voice profile into AuthorProfile entries. Each bullet, numbered item, table row or
// paragraph becomes one entry, filed by its section. Everything imported is provisional (the author confirms
// entries one by one), except sections the profile itself marks as the author's rules, which are "instructed".
// Biography and personal-trait sections are private: they never reach manuscript context.
const MAP = [
  // [section prefix, field, extra]
  ["1", "confirmed_biography", { private: true }],
  ["2", "argumentation_patterns", {}],
  ["3", "intellectual_preferences", { private: true }],
  ["4", "genre_preferences", { scope: { genre: "academic" } }],
  ["5", "genre_preferences", { scope: { genre: "academic" } }],
  ["6", "genre_preferences", { scope: { genre: "academic" } }],
  ["7", "editorial_rules", {}],
  ["8", "expertise", {}],
  ["9", "editorial_rules", { status: "instructed" }],
  ["10", "argumentation_patterns", { scope: { genre: "academic" } }],
  ["11.1", "genre_preferences", { scope: { genre: "correspondence", audience: "editors" } }],
  ["11.2", "genre_preferences", { scope: { genre: "correspondence", audience: "supervisors" } }],
  ["11.3", "genre_preferences", { scope: { genre: "business" } }],
  ["11.4", "genre_preferences", { scope: { genre: "spoken" } }],
  ["11", "genre_preferences", { scope: { genre: "correspondence" } }],
  ["12", "genre_preferences", { scope: { genre: "academic" } }],
  ["13", "editorial_rules", {}],
  ["14", "research_portfolio", {}],
  ["15", "genre_preferences", { scope: { genre: "academic" } }],
  ["16", "genre_preferences", { scope: { genre: "correspondence", audience: "reviewers" } }],
  ["17", "genre_preferences", { scope: { genre: "academic" } }],
  ["18", "genre_preferences", { scope: { genre: "academic" } }],
  ["19", "multilingual_examples", {}],
  ["20", "editorial_rules", { scope: { genre: "academic" } }],
  ["21", "genre_preferences", { scope: { genre: "academic" } }],
  ["22", "editorial_rules", { scope: { genre: "academic" } }],
  ["23", "genre_preferences", {}],
  ["24", "editorial_rules", {}],
];
const SKIP = /^(25|26)(\.|$)/; // calibration notes and the implementation specification are not profile content
const SECTION_SCOPE = { "21.1": "introduction", "21.2": "literature", "21.3": "methods", "21.4": "results", "21.5": "discussion", "21.6": "limitations", "21.7": "conclusion", "15.1": "title", "15.2": "abstract", "15.3": "keywords" };
const PAPER_TYPE = { "10.1": "empirical", "10.2": "conceptual", "10.3": "review", "10.4": "multi-perspective" };

const clean = s => s.replace(/\\\[/g, "[").replace(/\\\]/g, "]").replace(/\*\*|__/g, "").replace(/(^|[^\w])\*([^*]+)\*/g, "$1$2").replace(/--/g, "–").replace(/\s+/g, " ").trim();
const ruleFor = num => MAP.find(([p]) => num === p || num.startsWith(p + "."));

export function importMarkdown(md, { source = "Writing Voice Profile (Markdown import)", date } = {}) {
  const lines = String(md).replace(/\r/g, "").split("\n"), entries = [], skipped = [];
  let num = null, title = "", block = [];
  const flush = () => {
    const text = clean(block.join(" ")); block = [];
    if (!text || !num || SKIP.test(num)) return;
    const r = ruleFor(num); if (!r) { skipped.push(num); return; }
    const [, field, extra] = r;
    const toConfirm = /\[TO CONFIRM\]/i.test(text);
    const scope = { ...(extra.scope || {}) };
    if (SECTION_SCOPE[num]) scope.section = SECTION_SCOPE[num];
    if (PAPER_TYPE[num]) scope.paper_type = PAPER_TYPE[num];
    const e = { field, title: `${num} ${title}`.trim(), value: text.replace(/\[TO CONFIRM\]:?\s*/i, ""), source: `${source}, section ${num}`, verification_status: toConfirm ? "provisional" : (extra.status || "provisional"), confidence: toConfirm ? "low" : extra.status === "instructed" ? "high" : "medium", scope, ...(date ? { date } : {}) };
    if (extra.private) e.private = true;
    entries.push(e);
    // words to avoid: one checkable rule per phrase
    if (num === "7.2") for (const w of text.split(/[,.]/).map(x => x.replace(/\(.*?\)/g, "").trim().toLowerCase()).filter(x => x && x.split(" ").length <= 5 && !/robust|unless|only in/.test(x)))
      entries.push({ field: "editorial_rules", title: "7.2 Words to avoid", value: `Avoid "${w}".`, check: { type: "avoid", pattern: "\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+") + "\\b" }, source: `${source}, section 7.2`, verification_status: "provisional", confidence: "medium", scope: {} });
    if (num === "5.3" && /^First person singular/i.test(text)) entries.push({ field: "editorial_rules", title: "5.3 Person", value: "First person singular for the author's own decisions in single-authored work; 'we' in co-authored work.", check: { type: "person", person: "I" }, source: `${source}, section 5.3`, verification_status: "provisional", confidence: "medium", scope: { genre: "academic" } });
    if (num === "7.4" && /UK spelling/i.test(text)) entries.push({ field: "editorial_rules", title: "7.4 Spelling", value: "UK spelling in academic work unless the journal requires US spelling.", check: { type: "spelling", variant: "british" }, source: `${source}, section 7.4`, verification_status: "provisional", confidence: "medium", scope: { genre: "academic" } });
  };
  for (const raw of lines) {
    const h = raw.match(/^#{2,4}\s+(\d+(?:\.\d+)*)\.?\s+(.*)$/);
    if (h) { flush(); num = h[1]; title = clean(h[2]); continue; }
    if (/^#\s/.test(raw)) { flush(); num = null; continue; }
    if (/^\s*-{3,}[\s-]*$/.test(raw)) { flush(); continue; } // table rules
    if (!raw.trim()) { flush(); continue; }
    if (/^\s*(?:[-*+]|\d+\.)\s+/.test(raw)) { flush(); block.push(raw.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "")); continue; }
    if (/^\s{2,}\S.*\s{3,}\S/.test(raw)) { flush(); block.push(raw.trim().replace(/\s{3,}/, ": ")); flush(); continue; } // table row
    block.push(raw.trim());
  }
  flush();
  return { entries, skipped_sections: [...new Set(skipped)], note: "Imported entries are provisional. Confirm each one (author_profile_update, edit with verification_status confirmed and confirmed_by_author) before it counts as confirmed." };
}
export default { importMarkdown };
