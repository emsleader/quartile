// Integrity layer (blocking). An edit is accepted only when every check passes; otherwise the original is kept.
// Built on verify_rewrite (core/lib.js verify) and adds deterministic checks it does not make: units with their
// numbers, dates, equations, citation order, named entities that disappear, negation, hedges, claim-strength
// upgrades, first person in co-authored text and leaks of the author's private profile. New claims, examples or
// citations are never blocked silently: they come back as proposals for the author.
import L from "../lib.js";

const NUM = /[-−–]?\d+(?:[.,]\d+)*(?:\s?(?:%|percent|per cent|pp|bp|EUR|USD|HUF|€|\$|£|km|kg|m²|months?|years?|days?|weeks?|hours?|firms?|studies|records?))?/gi;
const DATE = /\b(?:\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2}|(?:19|20)\d{2}[–-](?:19|20)?\d{2})\b/gi;
const EQ = /(?:\$[^$]+\$|\\\([^)]*\\\)|\b[A-Za-z][\w()]*\s*[=<>≤≥≈]\s*[-−]?[\w.(),^ +*/−-]+)/g;
const CITE = /\(([^()]*?\b(?:19|20)\d{2}[a-z]?)[^()]*\)|\b(\p{Lu}[\p{L}'’-]+(?:\s+et al\.)?(?:\s+(?:and|&)\s+\p{Lu}[\p{L}'’-]+)?)\s+\((?:19|20)\d{2}[a-z]?\)/gu;
const NEG = /\b(not|no|never|none|neither|nor|without|cannot|can't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|nothing|nobody|unlikely)\b/gi;
const HEDGE = /\b(may|might|could|can|suggests?|suggested|appears?|seems?|likely|possibly|perhaps|probably|tend(?:s|ed)? to|is associated with|are associated with|was associated with|were associated with|indicates?|partly|largely|in part|provisional|descriptive only)\b/gi;
const STRONG = [[/\bis associated with\b|\bare associated with\b|\bcorrelates? with\b/i, /\b(causes?|caused|leads? to|led to|drives?|drove|results? in|determines?|produces?)\b/i, "association stated as causation"],
  [/\bsuggests?\b/i, /\b(shows?|proves?|demonstrates?|establishes?|confirms?)\b/i, "'suggest' strengthened"],
  [/\bmay\b|\bmight\b|\bcould\b/i, /\b(will|must|always|certainly|clearly)\b/i, "possibility stated as certainty"]];

const list = (t, re) => (String(t).match(re) || []).map(x => x.replace(/\s+/g, " ").trim());
const multisetMissing = (a, b) => { const m = new Map(); b.forEach(x => m.set(x, (m.get(x) || 0) + 1)); return a.filter(x => { const n = m.get(x) || 0; if (!n) return true; m.set(x, n - 1); return false; }); };
const citations = t => { const out = [];
  for (const m of String(t).matchAll(/\(([^()]*\b(?:19|20)\d{2}[a-z]?[^()]*)\)|\b(\p{Lu}[\p{L}'’-]+(?:\s+et al\.)?(?:\s+(?:and|&)\s+\p{Lu}[\p{L}'’-]+)?)\s+\(((?:19|20)\d{2}[a-z]?)\)/gu)) {
    if (m[1]) m[1].split(";").map(x => x.replace(/^\s*(?:e\.g\.,?|for example,?|see)\s*/i, "").replace(/\s+/g, " ").trim()).filter(x => /(?:19|20)\d{2}/.test(x)).forEach(x => out.push(x));
    else out.push(`${m[2]}, ${m[3]}`.replace(/\s+/g, " "));
  } return out; };
const entities = t => { const out = new Set(); for (const s of String(t).split(/(?<=[.!?])\s+/)) (s.match(/[\p{L}][\p{L}'’-]*/gu) || []).slice(1).forEach(w => { if (/^\p{Lu}/u.test(w) && w.length > 2) out.add(w); }); (String(t).match(/\b[A-Z]{2,}[A-Z0-9-]*\b/g) || []).forEach(w => out.add(w)); return out; };
const count = (t, re) => (String(t).match(re) || []).length;

/** Tokens from the author's private entries (biography, personal traits) that must not appear in a manuscript unless
 * the original already had them: e-mail addresses, ORCID, phone numbers, company and place names, distinctive words. */
export function privateTokens(entries) {
  const out = new Set();
  for (const e of entries.filter(e => e.privacy_class !== "public")) {
    (e.value.match(/[\w.+-]+@[\w-]+\.[\w.]+|\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b|\+?\d[\d\s-]{7,}\d/g) || []).forEach(x => out.add(x));
    (e.value.match(/\b\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)+/gu) || []).forEach(x => { if (x.split(" ").length <= 5) out.add(x); });
  }
  return [...out];
}

/**
 * Compare an original passage with a proposed revision.
 * opts: { protected_terms: [], coauthored: bool, private_tokens: [], allow_new_content: bool }
 * Returns { pass, status: "accept" | "keep_original" | "proposal", failures: [], proposals: [], verify }.
 */
export function check(original, revised, opts = {}) {
  const o = String(original), r = String(revised), failures = [], proposals = [];
  if (o === r) return { pass: true, status: "accept", unchanged: true, failures, proposals, verify: null };
  const v = L.verify(o, r, opts.protected_terms || []);
  for (const b of v.blocking) {
    if (/Citations added/.test(b.type)) proposals.push({ type: "new citation", detail: b.detail });
    else if (/New name or term/.test(b.type)) proposals.push({ type: "new name or term", detail: b.detail });
    else failures.push({ type: b.type, detail: b.detail, from: "verify_rewrite" });
  }
  // deterministic additions
  const noCite = t => t.replace(/\([^()]*\b(?:19|20)\d{2}[a-z]?[^()]*\)/g, " ").replace(/(\p{Lu}[\p{L}'’-]+(?:\s+et al\.)?(?:\s+(?:and|&)\s+\p{Lu}[\p{L}'’-]+)?)\s+\((?:19|20)\d{2}[a-z]?\)/gu, "$1"); // citation years are checked as citations
  const nu = multisetMissing(list(noCite(o), NUM), list(noCite(r), NUM)), na = multisetMissing(list(noCite(r), NUM), list(noCite(o), NUM));
  if (nu.length || na.length) failures.push({ type: "numbers or units changed", detail: [...nu.map(x => "−" + x), ...na.map(x => "+" + x)].join(" ") });
  const du = multisetMissing(list(o, DATE), list(r, DATE)); if (du.length) failures.push({ type: "dates changed", detail: du.join("; ") });
  const eu = multisetMissing(list(o, EQ), list(r, EQ)); if (eu.length) failures.push({ type: "equations changed", detail: eu.join("; ") });
  const co = citations(o), cr = citations(r), crKept = cr.filter(c => co.includes(c));
  if (co.length && multisetMissing(co, cr).length === 0 && JSON.stringify(crKept) !== JSON.stringify(co)) failures.push({ type: "citation order changed", detail: co.join(" | ") + " → " + crKept.join(" | ") });
  const gone = [...entities(o)].filter(w => !r.toLowerCase().includes(w.toLowerCase()));
  if (gone.length) failures.push({ type: "named entity removed", detail: gone.slice(0, 8).join(", ") });
  if (count(o, NEG) !== count(r, NEG)) failures.push({ type: "negation changed", detail: `${count(o, NEG)} → ${count(r, NEG)}` });
  if (count(r, HEDGE) < count(o, HEDGE)) failures.push({ type: "hedge removed", detail: `${count(o, HEDGE)} → ${count(r, HEDGE)}` });
  for (const [weak, strong, label] of STRONG) if (weak.test(o) && strong.test(r) && !strong.test(o)) failures.push({ type: "claim strengthened", detail: label });
  if (opts.coauthored && /\b(we|our|us)\b/i.test(o) && /\b(I|my|me)\b/.test(r) && !/\b(I|my|me)\b/.test(o)) failures.push({ type: "co-authorship: 'we' changed to 'I'" });
  for (const t of opts.private_tokens || []) if (r.includes(t) && !o.includes(t)) failures.push({ type: "private profile detail in the text", detail: t });
  for (const t of opts.protected_terms || []) { const a = count(o, new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi")), b = count(r, new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi")); if (a !== b && !failures.some(f => f.type === "Protected terminology changed")) failures.push({ type: "protected term changed", detail: `${t} ${a} → ${b}` }); }
  // added sentences may carry a new claim or example
  const so = o.split(/(?<=[.!?])\s+/).filter(Boolean).length, sr = r.split(/(?<=[.!?])\s+/).filter(Boolean).length;
  if (sr > so) proposals.push({ type: "added sentence (possible new claim or example)", detail: `${so} → ${sr} sentences` });
  if (/\b(for example|for instance|e\.g\.|such as)\b/i.test(r) && !/\b(for example|for instance|e\.g\.|such as)\b/i.test(o)) proposals.push({ type: "new example" });
  const dedup = [...new Map(failures.map(f => [f.type + (f.detail || ""), f])).values()];
  const status = dedup.length ? "keep_original" : proposals.length && !opts.allow_new_content ? "proposal" : "accept";
  return { pass: dedup.length === 0, status, failures: dedup, proposals, verify: { pass: v.pass, warnings: v.warnings.map(w => w.type) } };
}

/** Translation from Persian or Turkish notes: the argument order must survive. Anchors are numbers, years, Latin-script
 * names and terms, in the order they appear, paragraph by paragraph. */
export function translationOrder(source, translation) {
  const paras = t => String(t).split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const toLatinDigits = s => s.replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  // anchors: numbers, acronyms and, when the source is in a non-Latin script, any Latin-script name or term
  const latinShare = t => { const L = (t.match(/[A-Za-z]/g) || []).length, A = (t.match(/\p{L}/gu) || []).length; return A ? L / A : 1; };
  const srcLatin = latinShare(source) > 0.5;
  const anchors = t => (toLatinDigits(t).match(srcLatin ? /\d+(?:[.,]\d+)?|\b[A-Z][A-Z0-9]+(?:-[A-Z0-9]+)*\b/g : /\d+(?:[.,]\d+)?|\b[A-Z][A-Za-z0-9-]{1,}\b/g) || []).map(x => x.replace(",", "."));
  const S = paras(source), T = paras(translation), problems = [];
  if (S.length !== T.length) problems.push({ type: "paragraph count changed", detail: `${S.length} → ${T.length}` });
  for (let i = 0; i < Math.min(S.length, T.length); i++) {
    const a = anchors(S[i]), b = anchors(T[i]).filter(x => a.includes(x));
    const missing = multisetMissing(a, anchors(T[i]));
    if (missing.length) problems.push({ type: "anchor missing", paragraph: i + 1, detail: missing.join(", ") });
    else if (JSON.stringify(b) !== JSON.stringify(a)) problems.push({ type: "argument order changed", paragraph: i + 1, detail: a.join(" → ") + "  vs  " + b.join(" → ") });
  }
  return { pass: problems.length === 0, problems, note: "Anchors are numbers, years and Latin-script names and terms. The check shows the order of points is kept; it does not judge the translation itself." };
}
export default { check, translationOrder, privateTokens };
