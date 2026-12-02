// The eight reviewer passes of the adversarial scientific reviewer. Each pass receives only the manuscript (and the
// inputs that belong to its own job: formal claims, replication scripts, an evidence register, a profile). None sees
// the author's defences, earlier scores or approvals, or another reviewer's findings. Each returns raw issues; ids,
// aggregation and scoring happen afterwards (index.js). Every issue carries the check that raised it, so the second
// review can rerun that check on the revised text.
import M from "./math.js";
import R from "../stats/recompute.js";
import RED from "../author/redundancy.js";
import L from "../lib.js";
import { contributionClaims, noveltyClaims } from "../roles/eic.js";

export const REVIEWERS = {
  R1: "Handling Editor", R2: "Theoretical Originality", R3: "Mathematical and Formal Theory", R4: "Economics and Financial Theory",
  R5: "Econometrics and Reproducibility", R6: "Research Methodology and Measurement", R7: "Citation and Scientific Integrity", R8: "Academic Writing and Argumentation",
};
const short = (t, n = 300) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
const sentencesOf = t => String(t).split(/(?<=[.!?])\s+(?=[A-Z(“"])/).map(s => s.trim()).filter(Boolean);
const mk = (reviewer, check, o) => ({ reviewer, reviewer_name: REVIEWERS[reviewer], check, status: "open", ...o, passage: short(o.passage, 400),
  section: o.p?.section ?? o.section ?? null, paragraph: o.p ? o.p.index + 1 : o.paragraph ?? null, p: undefined });

// Established concepts a new construct must be distinguished from (generic; a profile can add its own).
export const ESTABLISHED = [
  { name: "financial flexibility", terms: ["flexib", "unused debt capacity", "spare debt capacity", "cash reserves", "respond to", "shocks", "investment opportunit"], refs: ["Gamba", "Triantis", "Denis", "Byoun", "Graham", "Harvey"] },
  { name: "access to finance / financing constraints", terms: ["access to finance", "access to credit", "constrain", "credit rationing", "rationed", "obtain finance", "approval"], refs: ["Stiglitz", "Weiss", "Beck", "Kaplan", "Zingales", "Fazzari"] },
  { name: "real options", terms: ["option", "irreversib", "wait", "timing of investment", "defer", "flexibility value"], refs: ["Dixit", "Pindyck", "McDonald", "Siegel", "Trigeorgis"] },
  { name: "temporal fit / timeliness of finance", terms: ["timely", "timeliness", "time to funds", "speed of", "timing", "when funds", "temporal"], refs: ["Ojong", "Simba"] },
  { name: "liquidity management", terms: ["liquidity", "cash holdings", "credit line", "precautionary"], refs: ["Sufi", "Almeida", "Campello", "Opler"] },
  { name: "discouraged borrowers", terms: ["discouraged", "do not apply", "self-ration", "fear of rejection"], refs: ["Kon", "Storey", "Cowling", "Freel"] },
  { name: "dynamic financing / instrument interdependence", terms: ["dynamic", "interdependen", "jointly", "financing policy", "debt and cash", "instruments"], refs: ["Gatchev", "Ma", "Moritzen", "Schandlbauer", "DeAngelo", "Hennessy"] },
];
const has = (re, t) => re.test(t);

// ---------------- R1 Handling Editor ----------------
export function R1(ctx) {
  const out = [], { doc, body, words } = ctx;
  const contrib = contributionClaims(doc);
  if (!contrib.length) out.push(mk("R1", "R1.contribution_statement", { severity: "major", criterion: "originality", section: "introduction", passage: "(no explicit contribution statement found)", objection: "The manuscript does not state its contribution in a form an editor can assess against the literature.", evidence: "No sentence matching 'we contribute', 'our contribution', 'this paper extends/adds', or equivalent.", correction: "State the contribution in one or two sentences, against the closest prior work.", consequence: "Desk rejection for unclear contribution.", verification: { check: "R1.contribution_statement" } }));
  const future = body.filter(p => /\b(future (research|studies|work) (will|could|can|should|may) (validate|test|establish|confirm|show)|lays? the (groundwork|foundation)|opens? (an|the) avenue|a first step towards)\b/i.test(p.text));
  const results = /\b(we (show|prove|derive|find|demonstrate)|proposition \d|theorem|our results|the results (show|indicate))\b/i.test(body.map(p => p.text).join(" "));
  if (future.length && !results) out.push(mk("R1", "R1.depends_on_future", { severity: "major", criterion: "originality", p: future[0], passage: future[0].text, objection: "Publication is justified by future research rather than by a result in this paper.", evidence: "The contribution paragraphs defer validation to future work, and no derived result or finding is stated.", correction: "State what this paper establishes on its own (a derived result, a measurement protocol with testable predictions, or evidence).", consequence: "An editor can reject the paper as premature.", verification: { check: "R1.depends_on_future" } }));
  if (words > 12000) out.push(mk("R1", "R1.length", { severity: "moderate", criterion: "writing", passage: `${words} words`, objection: "The manuscript is long for a single research article; length is not justified by the contribution.", evidence: `${words} words in body text.`, correction: "Cut or move material to an appendix; check the journal's limit.", consequence: "Desk rejection on length or reviewer fatigue.", verification: { check: "R1.length", params: { max: 12000 } } }));
  const abs = doc.sectionText ? doc.sectionText("abstract") : ""; const aw = abs.split(/\s+/).filter(Boolean).length;
  if (aw > 260) out.push(mk("R1", "R1.abstract_length", { severity: "minor", criterion: "writing", section: "abstract", passage: short(abs, 200), objection: "Abstract is longer than most business and finance journals allow.", evidence: `${aw} words.`, correction: "Shorten to the journal's limit (often 200–250 words).", consequence: "Technical return before review.", verification: { check: "R1.abstract_length" } }));
  const empirical = /\b(regression|sample of \d|we estimate|survey data|panel data|observations?)\b/i.test(body.map(p => p.text).join(" "));
  if (empirical && !doc.sections.some(s => /method|data|design/i.test(s.heading || "") || ["methods", "data"].includes(s.key))) out.push(mk("R1", "R1.no_methods", { severity: "major", criterion: "empirical", passage: "(no methods or data section)", objection: "The manuscript reports empirical results without a methods or data section.", evidence: "Empirical vocabulary in the body; no section headed methods, data or design.", correction: "Add a methods and data section.", consequence: "Reviewers cannot assess the evidence.", verification: { check: "R1.no_methods" } }));
  return out;
}

// ---------------- R2 Theoretical Originality ----------------
export function R2(ctx) {
  const out = [], { doc, body, profile, text } = ctx;
  const concepts = [...ESTABLISHED, ...(profile?.competing_concepts || [])];
  const named = c => new RegExp(`\\b${c.name.split(/\s*\/\s*/)[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");
  const seenN = new Set();
  const EXTRA_NOVELTY = /\b(without (an? )?(antecedent|precedent)|(entirely|wholly|completely) new|has (been )?(entirely |largely )?(overlooked|ignored|neglected)|(remains|is) (entirely )?unexplored|pioneer\w*|unprecedented|break(s|ing)? new ground|no (prior|previous|existing) (work|research|literature|study) (has|addresses|examines|considers))\b/i;
  const extra = body.flatMap(p => sentencesOf(p.text).filter(x => EXTRA_NOVELTY.test(x)).map(x => ({ sentence: { text: x, paragraph: p.id } })));
  for (const nc of [...noveltyClaims(doc), ...extra]) {
    const sent = nc.sentence?.text || ""; if (seenN.has(sent)) continue; seenN.add(sent);
    const p = body.find(q => q.id === nc.sentence?.paragraph) || body.find(q => q.text.includes(sent.slice(0, 40)));
    const near = [p, p && body[body.indexOf(p) + 1]].filter(Boolean).map(q => q.text).join(" ");
    const contrasted = concepts.filter(c => named(c).test(near)).map(c => c.name);
    const central = /\b(new|novel) (construct|dimension|theory|concept|framework)\b|\b(introduce|propose)s? (a|the) (new|novel)?\s*(construct|dimension|concept)/i.test(sent);
    if (!contrasted.length)
      out.push(mk("R2", "R2.unsupported_novelty", { severity: central ? "critical" : "major", criterion: "originality", p, passage: sent, objection: "A novelty claim is made without distinguishing the idea from the closest established concepts.", evidence: `No established neighbouring concept is named or contrasted in this or the next paragraph (checked: ${concepts.map(c => c.name).join("; ")}).`, correction: "Name the closest prior concepts, show what this construct adds that they cannot express, or weaken the claim to integration.", consequence: "A reviewer who knows the neighbouring literature rejects the originality claim.", verification: { check: "R2.unsupported_novelty", params: { sentence: sent.slice(0, 120) } }, stress_test: "strongest competing-model comparison" }));
  }
  // possible renaming: a definition of a new construct that uses the defining vocabulary of an established concept it never names
  for (const p of body) {
    const def = p.text.match(/\b(we define|is defined as|we call|we term|we label|refers? to|denotes?)\b([^.]{10,300})/i); if (!def) continue;
    for (const c of concepts) {
      const hits = c.terms.filter(t => p.text.toLowerCase().includes(t)); const cited = c.refs.some(r => text.includes(r)), namedIt = named(c).test(text.replace(p.text, ""));
      if (hits.length >= 2 && !namedIt && !cited) out.push(mk("R2", "R2.possible_renaming", { severity: "moderate", criterion: "literature", p, passage: p.text, objection: `The definition uses the defining vocabulary of ${c.name} without naming or citing it, so the construct may be a renaming.`, evidence: `Shared terms: ${hits.join(", ")}; none of ${c.refs.join(", ")} is cited and the concept is not named elsewhere.`, correction: `Discuss ${c.name} explicitly and state the difference in definition, scope or predictions.`, consequence: "Originality challenged as relabelling.", verification: { check: "R2.possible_renaming", params: { concept: c.name } }, stress_test: "alternative theoretical explanations" }));
    }
  }
  const all = body.map(p => p.text).join(" ");
  if (/\b(we (develop|propose|offer) (a|an) (new )?theory|theoretical discovery|we discover)\b/i.test(all) && /\b(integrat|synthesi[sz]|combin|bring(s|ing)? together)\w*/i.test(all)) {
    const p = body.find(q => /\b(integrat|synthesi[sz]|combin)/i.test(q.text));
    out.push(mk("R2", "R2.integration_vs_discovery", { severity: "moderate", criterion: "originality", p, passage: p?.text, objection: "The paper describes its work as theory development but also as integration of existing ideas; the two contributions are judged differently.", evidence: "Both 'new theory' and 'integrate/synthesise/combine' wording appear.", correction: "Say which parts are integration of existing theory and which (if any) are new results.", consequence: "Reviewers discount the contribution to integration.", verification: { check: "R2.integration_vs_discovery" } }));
  }
  // key references the profile says must be engaged
  for (const name of profile?.key_references || []) if (!new RegExp(`\\b${name}\\b`).test(text)) out.push(mk("R2", "R2.key_reference_missing", { severity: "major", criterion: "literature", passage: `(no mention of ${name})`, objection: `${name} is among the closest prior work named in the review profile and is not engaged.`, evidence: "Name not found in the manuscript.", correction: `Discuss ${name}'s contribution and the difference.`, consequence: "Originality challenged with a reference the author did not address.", verification: { check: "R2.key_reference_missing", params: { name } } }));
  return out;
}

// ---------------- R3 Mathematical and Formal Theory ----------------
export function R3(ctx) {
  const out = [], { body, claims, text } = ctx;
  for (const g of M.generalisationBeyondProof(body)) out.push(mk("R3", "R3.generalisation", { severity: "critical", criterion: "validity", p: g.generalised, passage: g.generalised.text, objection: `${g.tag} is stated under conditions, but it is later presented as holding generally.`, evidence: `Conditional statement: "${short(g.source.text, 200)}"`, correction: `Restate the general claim with the conditions of ${g.tag}, or prove it without them.`, consequence: "A reviewer can construct a case outside the conditions where the claim fails.", verification: { check: "R3.generalisation", params: { tag: g.tag } }, stress_test: "boundary-condition testing" }));
  for (const p of M.hiddenIndependence(body)) out.push(mk("R3", "R3.hidden_independence", { severity: "major", criterion: "validity", p, passage: p.text, objection: "A joint probability is written as a product of marginal probabilities, which assumes independence; no independence assumption is stated.", evidence: "Product form found; the words independent/independence/uncorrelated/i.i.d. do not occur in the manuscript.", correction: "State the independence assumption and justify it, or write the joint probability with conditional probabilities (P(A∩B) = P(A)·P(B|A)).", consequence: "With positively correlated approvals the product understates the joint probability; with negative correlation it overstates it.", verification: { check: "R3.hidden_independence" }, stress_test: "assumption relaxation" }));
  for (const x of M.probabilityMisuse(body)) out.push(mk("R3", "R3.probability_interpretation", { severity: "major", criterion: "validity", p: x.p, passage: x.match, objection: x.kind === "probability outside [0, 1]" ? "A probability is given a value outside [0, 1]." : "A probability is interpreted as a monetary value. A probability of having a backup is not the value of the backup.", evidence: x.match, correction: x.kind === "probability outside [0, 1]" ? "Correct the value or the quantity's name." : "Keep probabilities and values apart: value = Σ probability × payoff, with payoffs in money.", consequence: "Conclusions about value are not supported.", verification: { check: "R3.probability_interpretation" }, stress_test: "measurement redundancy assessment" }));
  for (const x of M.dimensionalMixing(body)) out.push(mk("R3", "R3.dimensions", { severity: "moderate", criterion: "validity", p: x.p, passage: x.match, objection: `Quantities in different units (${x.units.join(" and ")}) are added or subtracted.`, evidence: x.match, correction: "Convert to one unit (e.g. money via a cost of time) and state the conversion.", consequence: "The expression has no meaning as written.", verification: { check: "R3.dimensions" } }));
  const props = body.filter(p => /^\s*(Proposition|Theorem|Lemma)\s+\d/.test(p.text) || /\b(Proposition|Theorem|Lemma)\s+\d+[a-z]?[.:]/.test(p.text));
  if (props.length && !/\bproof\b/i.test(text)) out.push(mk("R3", "R3.no_proof", { severity: "major", criterion: "validity", p: props[0], passage: props[0].text, objection: "Formal results are stated without proofs.", evidence: `${props.length} labelled result(s); the word 'proof' does not occur.`, correction: "Give a proof for each result (an appendix is fine), with every assumption used.", consequence: "No result can be classed as verified.", verification: { check: "R3.no_proof" } }));
  // symbols in equations that are never defined
  const defined = new Set([...text.matchAll(/\b(?:where|let|and)\s+([A-Za-zα-ω][\w′']{0,6})\s+(?:is|are|denotes?|be|represents?)\b|\b([A-Za-zα-ω][\w′']{0,6})\s+denotes?\b/gu)].map(m => m[1] || m[2]));
  const undefinedSyms = new Set();
  for (const e of M.equations(body)) for (const v of e.eq.match(/\b[A-Za-zα-ω](?:_[\w]+)?\b/gu) || []) if (!defined.has(v) && !defined.has(v.split("_")[0]) && !/^(P|Pr|E|exp|log|ln|min|max|d|t|i|n|N|a|A|I)$/.test(v) && v.length <= 4) undefinedSyms.add(v);
  if (undefinedSyms.size >= 3) out.push(mk("R3", "R3.undefined_symbols", { severity: "moderate", criterion: "coherence", passage: [...undefinedSyms].slice(0, 12).join(", "), objection: "Several symbols used in equations are not defined in the text.", evidence: `Undefined: ${[...undefinedSyms].slice(0, 12).join(", ")}.`, correction: "Add a notation table or define each symbol at first use.", consequence: "Readers cannot check the derivations.", verification: { check: "R3.undefined_symbols" } }));
  for (const c of claims || []) {
    // a claim transcribed from the manuscript's Office Math is tested only after a person has checked the transcription
    const r = c.source_eq && c.verified !== true ? { id: c.id, status: "untestable", reason: `transcription of ${c.source_eq} not yet verified against the rendered document` } : M.stressClaim(c);
    ctx.math.push(r);
    if (r.status === "refuted") out.push(mk("R3", "R3.counterexample", { severity: c.central ? "critical" : "major", criterion: "validity", section: c.location || null, passage: `${c.id}: ${c.lhs} ${c.relation} ${c.rhs}${c.assumptions?.length ? " given " + c.assumptions.join(", ") : ""}`, objection: `${c.id} fails at a point that satisfies every stated assumption.`, evidence: `Counterexample (analytical demonstration, not an empirical observation): ${JSON.stringify(r.counterexample.values)} gives ${r.counterexample.lhs} vs ${r.counterexample.rhs}.`, correction: "Add the missing condition (and prove the result under it) or weaken the claim.", consequence: "The result as stated is false.", verification: { check: "R3.counterexample", params: { claim_id: c.id } }, stress_test: "counterexample generation" }));
    else if (r.status === "untestable") out.push(mk("R3", "R3.untestable_claim", { severity: "minor", criterion: "validity", passage: `${c.id}`, objection: "The formal claim could not be tested numerically.", evidence: r.reason, correction: "Supply parseable expressions and a domain for every variable.", consequence: "The claim stays unverified.", verification: { check: "R3.counterexample", params: { claim_id: c.id } } }));
  }
  return out;
}

// ---------------- R4 Economics and Financial Theory ----------------
const COST = /\b(cost|costs|fee|fees|price|interest|opportunity cost|pursuit cost|search cost|transaction cost|payoff|value)\b/i;
export function R4(ctx) {
  const out = [], { body, text } = ctx;
  for (const p of body) for (const s of sentencesOf(p.text)) {
    const SPEED = /\b(faster|quicker|speed|shorter (time|wait)|time to (usable )?funds|earlier funding|disburs\w+ (funds )?in|within \w+ days|median of \w+ days|days?,? (against|versus|vs\.?|compared with))\b/i;
    if ((SPEED.test(s) || SPEED.test(p.text)) && /\b(always|is better|are better|better (channel|option|route|choice)|dominates?|is preferred|are preferred|preferred (option|channel|route)|preferable|superior|strictly better|premium|unambiguous\w*|should be (preferred|chosen|used))\b/i.test(s) && !COST.test(p.text) && !/\b(if|when|provided|unless|holding\b[^.]{0,20}constant)\b/i.test(s))
      out.push(mk("R4", "R4.speed_without_costs", { severity: "major", criterion: "validity", p, passage: s, objection: "Faster financing is said to be better without accounting for how pursuit and financing costs are allocated across routes.", evidence: "No cost, fee, price or pursuit-cost term and no condition in the sentence.", correction: "State the condition: faster is better only if the speed gain outweighs any higher financing or pursuit cost; show the case where it does not.", consequence: "A faster but costlier route can be worse; the general conclusion fails.", verification: { check: "R4.speed_without_costs" }, stress_test: "assumption relaxation" }));
    if (/\b(prefer|preference|ranks?|ranking)\w*\b/i.test(s) && /\b(optimal|should (use|participate|apply|choose)|will (participate|apply|choose)|participat\w+)\b/i.test(s) && !/\b(not|differ|distinct|whereas|but)\b/i.test(s))
      out.push(mk("R4", "R4.preference_vs_participation", { severity: "moderate", criterion: "coherence", p, passage: s, objection: "A relative preference between routes is treated as if it determined optimal participation.", evidence: "Preference/ranking and participation/optimality appear in one claim without distinction.", correction: "Separate the ranking of routes from the decision to use any external route at all (the outside option of not financing).", consequence: "A route can be preferred to another and still not be worth using.", verification: { check: "R4.preference_vs_participation" } }));
  }
  if (/\b(financing (choice|decision|route)|route choice)\b/i.test(text) && !/\b(outside option|opportunity cost|not (to )?financ\w+|internal funds|do nothing|status quo|forgo)\b/i.test(text))
    out.push(mk("R4", "R4.no_outside_option", { severity: "moderate", criterion: "validity", passage: "(whole manuscript)", objection: "Financing choices are analysed without an outside option or opportunity cost.", evidence: "No mention of outside option, opportunity cost, internal funds or forgoing the investment.", correction: "Include the option of not financing (or using internal funds) in the comparison.", consequence: "Comparisons between routes can be right and the participation conclusion still wrong.", verification: { check: "R4.no_outside_option" } }));
  const IDENT = /\b(instrument(al)? variable|natural experiment|randomi[sz]ed|difference[- ]in[- ]differences?|regression discontinuity|exogenous (variation|shock)|fixed effects|event study|identification strategy)\b/i;
  for (const p of body) for (const s of sentencesOf(p.text)) {
    if (/\b(causes?|caused|leads? to|results? in|drives?|the (causal )?effect of|impact of|because of|raises?|increases?|reduces?|lowers?|boosts?|improves?|stimulates?|worsens?)\b/i.test(s) && /\b(we conclude|therefore|thus|hence|so that|this (shows|implies)|recommend)\b|\b(causes?|caused|leads? to|results? in|the causal effect)\b/i.test(s) && /\b(associat|correlat|cross-sectional|survey|questionnaire|respondents|descriptive|observational|SAFE|WBES)\w*/i.test(text) && !IDENT.test(text) && !/\b(may|might|could|suggests?|consistent with|not causal|associated)\b/i.test(s))
      out.push(mk("R4", "R4.causal_inference", { severity: "major", criterion: "empirical", p, passage: s, objection: "A causal claim rests on associational or descriptive evidence.", evidence: "The paragraph describes survey, cross-sectional or correlational evidence; the manuscript has no identification strategy.", correction: "Use associational language, or add an identification strategy and test it.", consequence: "Reviewers reject the causal conclusion.", verification: { check: "R4.causal_inference" }, stress_test: "causal identification challenge" }));
  }
  return out;
}

// ---------------- R5 Econometrics and Reproducibility ----------------
export function R5(ctx) {
  const out = [], { body, text, replication } = ctx;
  const rc = R.recompute(text);
  for (const r of Array.isArray(rc) ? rc : rc.results || []) if (r.consistent === false || r.decisionError) {
    const p = body.find(q => q.text.includes(r.raw || r.text || "\u0000"));
    out.push(mk("R5", "R5.recomputed_p", { severity: r.decisionError ? "critical" : "major", criterion: "empirical", p, passage: r.raw || r.text, objection: r.decisionError ? "The reported significance decision is wrong given the test statistic." : "The reported p-value does not match the test statistic and degrees of freedom.", evidence: `Recomputed p = ${r.recomputed ?? r.p_recomputed ?? JSON.stringify(r.range ?? "")}.`, correction: "Recompute from the software output and correct the text.", consequence: "Readers cannot trust the statistical reporting.", verification: { check: "R5.recomputed_p" } }));
  }
  const SIG = /\b(statistically significant|significant (at|difference|effect|gap|association|relationship|coefficient|result)|is significant|are significant|significantly (higher|lower|larger|smaller|more|less|different|positive|negative|related|associated))\b/i;
  const NOT_SIG = /\b(not|non|in)[- ]?significant\b|\bnot statistically\b|\bfail\w* to reach\b|\bnot (statistically )?distinguishable\b/i;
  for (const p of body) {
    // t = a with df = b (or "on b degrees of freedom"), significance claimed at 5%
    for (const m of p.text.matchAll(/\bt\s*=\s*(-?\d+(?:\.\d+)?)\s*,?\s*(?:df\s*=\s*|on\s+)(\d+)/gi)) {
      const pr = R.pValue("t", Math.abs(parseFloat(m[1])), +m[2]);
      if (pr >= 0.05 && SIG.test(p.text) && !NOT_SIG.test(p.text)) out.push(mk("R5", "R5.misreported_significance", { severity: "major", criterion: "empirical", p, passage: sentencesOf(p.text).find(x => x.includes(m[0])) || p.text, objection: `t = ${m[1]} with ${m[2]} degrees of freedom gives a two-sided p of about ${pr.toFixed(3)}, yet the result is called significant.`, evidence: `Recomputed two-sided p = ${pr.toFixed(4)}.`, correction: "Report the result as not significant at 5% or justify a one-sided test stated beforehand.", consequence: "The hypothesis is said to be supported when it is not.", verification: { check: "R5.misreported_significance" } }));
    }
    // a single p >= .05 in a paragraph that calls the result significant in another sentence
    const ps = [...p.text.matchAll(/\bp\s*=\s*(0?\.\d+)/gi)].map(m => parseFloat(m[1]));
    if (ps.length === 1 && ps[0] >= 0.05) { const s2 = sentencesOf(p.text).find(x => SIG.test(x) && !NOT_SIG.test(x) && !/\bp\s*=/.test(x)); if (s2) out.push(mk("R5", "R5.misreported_significance", { severity: "major", criterion: "empirical", p, passage: s2, objection: `The paragraph reports p = ${ps[0]} and then calls the result significant.`, evidence: `p = ${ps[0]} ≥ 0.05 and no other significance level is stated.`, correction: "Report it as not significant at 5%.", consequence: "The finding is overstated.", verification: { check: "R5.misreported_significance" } })); }
  }
  const NULLREAD = /\b(no (effect|bearing|impact|influence|role|difference)|has no|have no|does not (affect|influence|matter|moderate|depend)|do not (affect|influence|matter|moderate|differ)|irrelevant|interchangeable|unrelated|(confirms?|demonstrates?|establish\w*|proves?|shows?) (the )?(absence|that (there is no|it does not)))\b/i;
  body.forEach((p, i) => {
    const nonsig = [...p.text.matchAll(/\bp\s*=\s*(0?\.\d+)/gi)].some(m => parseFloat(m[1]) >= 0.05) || NOT_SIG.test(p.text);
    if (!nonsig) return;
    for (const q of [p, body[i + 1]].filter(Boolean)) { const s3 = sentencesOf(q.text).find(x => NULLREAD.test(x) && !/\b(inconclusive|cannot rule out|equivalence|power|confidence interval)\b/i.test(q.text)); if (s3 && !/\bp\s*=/.test(s3)) { out.push(mk("R5", "R5.null_as_evidence", { severity: "moderate", criterion: "empirical", p: q, passage: s3, objection: "A non-significant result is read as evidence that there is no effect.", evidence: "The result is not significant; no power analysis, equivalence test or interval is used to support a null conclusion.", correction: "Report it as inconclusive, or add an equivalence test or a confidence interval that rules out relevant effects.", consequence: "Absence of evidence is presented as evidence of absence.", verification: { check: "R5.null_as_evidence" } })); break; } }
  });
  for (const p of body) for (const s of sentencesOf(p.text)) {
    const pm = s.match(/\bp\s*(=|<|≤)\s*(0?\.\d+)/i); if (!pm) continue; const pv = parseFloat(pm[2]);
    const claimsSig = /\b(statistically )?significant(ly)?\b/i.test(s) && !/\b(not|non|in)[- ]?significant\b|\bnot statistically\b|\bfail\w* to reach\b/i.test(s);
    if (claimsSig && pm[1] === "=" && pv >= 0.05) out.push(mk("R5", "R5.misreported_significance", { severity: "major", criterion: "empirical", p, passage: s, objection: `A result with p = ${pm[2]} is described as significant.`, evidence: `p ≥ 0.05 under the usual 5% level; no other level is stated in the sentence.`, correction: "Report it as not significant at 5% (or state the level used beforehand).", consequence: "The finding is overstated.", verification: { check: "R5.misreported_significance" } }));
    if (pv >= 0.05 && /\b(no effect|does not (affect|influence|matter)|has no (impact|influence)|shows? that .{0,40} (is|are) unrelated|confirms? (the )?absence)\b/i.test(s)) out.push(mk("R5", "R5.null_as_evidence", { severity: "moderate", criterion: "empirical", p, passage: s, objection: "A non-significant result is interpreted as evidence of no effect.", evidence: `p = ${pm[2]}; absence of evidence is not evidence of absence without power or an equivalence test.`, correction: "Report it as inconclusive; add a power analysis, confidence interval or equivalence test.", consequence: "The null conclusion is not supported.", verification: { check: "R5.null_as_evidence" } }));
  }
  const ns = [...text.matchAll(/\b[nN]\s*=\s*(\d{1,5})\b/g)].map(m => +m[1]);
  if (ns.length && Math.min(...ns) < 30 && /\b(significant|p\s*[<=])/i.test(text) && !/\b(exact test|bootstrap|permutation|small[- ]sample)\b/i.test(text)) out.push(mk("R5", "R5.small_sample", { severity: "moderate", criterion: "empirical", passage: `n = ${Math.min(...ns)}`, objection: "Inference is drawn from a small sample with large-sample tests.", evidence: `Smallest reported n = ${Math.min(...ns)}; no exact, permutation or bootstrap method mentioned.`, correction: "Use small-sample methods and report intervals.", consequence: "p-values and intervals may be wrong.", verification: { check: "R5.small_sample" } }));
  const pcount = (text.match(/\bp\s*[<=≤]\s*0?\.\d+/gi) || []).length;
  if (pcount >= 10 && !/\b(Bonferroni|Holm|Benjamini|false discovery|FDR|multiple (testing|comparisons))\b/i.test(text)) out.push(mk("R5", "R5.multiple_testing", { severity: "moderate", criterion: "empirical", passage: `${pcount} p-values`, objection: "Many tests are reported with no correction or discussion of multiple testing.", evidence: `${pcount} p-values; no correction named.`, correction: "Apply and report a correction (Holm, Benjamini–Hochberg) or pre-specify the primary tests.", consequence: "Some significant results are expected by chance.", verification: { check: "R5.multiple_testing" } }));
  const empiricalNumbers = /\b(coefficient|β|odds ratio|regression|estimate[sd]?|mean|median|standard deviation)\b/i.test(text) && /\d\.\d/.test(text);
  if (empiricalNumbers && !replication?.length) out.push(mk("R5", "R5.not_reproduced", { severity: "moderate", criterion: "empirical", passage: "(numerical results)", objection: "The numerical results were not independently reproduced in this review; they are reported by the author only.", evidence: "No replication scripts or data were supplied to the review.", correction: "Supply the scripts and data (or a locked replication package) so the tables can be regenerated.", consequence: "Reviewers must take the numbers on trust.", verification: { check: "R5.not_reproduced" } }));
  for (const rep of ctx.replicationResults || []) {
    if (rep.status !== "ok") out.push(mk("R5", "R5.replication_failed", { severity: "major", criterion: "empirical", passage: rep.name, objection: "The supplied replication script did not run.", evidence: short(rep.stderr || rep.error, 300), correction: "Fix the script so it runs from a clean environment.", consequence: "Results cannot be reproduced.", verification: { check: "R5.replication", params: { name: rep.name } } }));
    for (const n of rep.unmatched || []) out.push(mk("R5", "R5.number_not_reproduced", { severity: "major", criterion: "empirical", passage: n.context, objection: `The reported number ${n.value} is not in the output of ${rep.name}.`, evidence: "Searched the script output allowing for rounding and leading zeros.", correction: "Correct the number or the script.", consequence: "Reported and reproduced results differ.", verification: { check: "R5.replication", params: { name: rep.name } } }));
  }
  return out;
}

// ---------------- R6 Research Methodology and Measurement ----------------
const EXAMPLE = /\b(illustrat\w*|hypothetical|stylised|stylized|constructed|vignette|numerical (example|illustration)|worked example|suppose (that )?a firm|consider a (hypothetical )?(firm|studio|company)|for (ease of )?(illustration|exposition)|toy example|chose for|invented|fictitious)\b/i;
const EMPIRICAL_CLAIM = /\b(evidence (shows|indicates|confirms)|empirical(ly)?\b(?! model)|we (observe|observed|find|found)|data (show|indicate)|confirms?|validates?|corroborat\w*|documented|support(s|ing)? (for )?H\d|backing for|demonstrates? (that )?(firms|SMEs|in practice)|in practice,? firms|observed (firms|SMEs))/i;
export function R6(ctx) {
  const out = [], { body, text, profile } = ctx;
  const exParas = body.filter(p => EXAMPLE.test(p.text));
  const exNums = new Set(exParas.flatMap(p => (p.text.match(/\b\d+(?:[.,]\d+)?\b/g) || []).filter(n => !/^(19|20)\d\d$/.test(n) && parseFloat(n.replace(",", ".")) >= 10)));
  for (const p of body) {
    if (exParas.includes(p)) {
      const s = sentencesOf(p.text).find(x => EMPIRICAL_CLAIM.test(x) && !EXAMPLE.test(x));
      if (s) out.push(mk("R6", "R6.example_as_evidence", { severity: "critical", criterion: "measurement", p, passage: s, objection: "A constructed example is presented as empirical evidence.", evidence: "The paragraph sets up an illustrative or hypothetical case and then reports it with empirical verbs (shows, confirms, we observe).", correction: "Label the result as an analytical demonstration of the model, not as evidence about firms.", consequence: "Readers take a constructed number for an observation; this is a research-integrity issue.", verification: { check: "R6.example_as_evidence" }, stress_test: "evidence contradiction search" }));
      continue;
    }
    if (!exNums.size || !EMPIRICAL_CLAIM.test(p.text)) continue;
    const reused = (p.text.match(/\b\d+(?:[.,]\d+)?\b/g) || []).filter(n => exNums.has(n));
    if (reused.length) out.push(mk("R6", "R6.example_as_evidence", { severity: "critical", criterion: "measurement", p, passage: sentencesOf(p.text).find(x => reused.some(n => x.includes(n))) || p.text, objection: "Numbers from a constructed example reappear as empirical findings.", evidence: `Values ${[...new Set(reused)].join(", ")} occur in an illustrative paragraph and here with empirical wording.`, correction: "Keep constructed values in the illustration and say they are not data.", consequence: "Research-integrity issue: a constructed result is reported as observed.", verification: { check: "R6.example_as_evidence" } }));
  }
  // names given to constructed cases (Studio Alpha, Firm X, a hypothetical studio named ...) cited later as evidence
  const names = new Set(exParas.flatMap(p => [...p.text.matchAll(/\b((?:Studio|Firm|Company|Case|Shop|Clinic|Enterprise|Venture|Owner|Mrs?\.?|Ms\.?)\s+[A-Z][\w-]*|[A-Z][a-z]+\s+(?:Alpha|Beta|Gamma|Delta|A|B|C|X|Y|Z))\b/g)].map(m => m[1])));
  for (const p of body) if (!exParas.includes(p)) for (const nm of names) if (p.text.includes(nm) && EMPIRICAL_CLAIM.test(p.text) && !out.some(o => o.check === "R6.example_as_evidence" && o.paragraph === p.index + 1))
    out.push(mk("R6", "R6.example_as_evidence", { severity: "critical", criterion: "measurement", p, passage: sentencesOf(p.text).find(x => x.includes(nm)) || p.text, objection: `The constructed case '${nm}' is cited as empirical evidence.`, evidence: `'${nm}' is introduced in an illustrative or hypothetical paragraph and reappears here with empirical wording.`, correction: "Describe it as an illustration of the mechanism; support the hypothesis with data or say that it is untested.", consequence: "Research-integrity issue: an invented case is reported as an observation.", verification: { check: "R6.example_as_evidence" } }));
  const theoretical = /\b(proposition|theorem|framework|construct)\b/i.test(text);
  if (theoretical && !/\b(falsif|refut|disconfirm|would be (rejected|contradicted)|is wrong if|testable (prediction|implication)|predicts? that)\w*/i.test(text)) out.push(mk("R6", "R6.no_falsification", { severity: "major", criterion: "measurement", passage: "(whole manuscript)", objection: "The framework states no observation that would count against it.", evidence: "No falsification criterion, testable prediction or disconfirming observation is stated.", correction: "State, for each proposition, what result would refute it and how it could be observed.", consequence: "The theory cannot be tested and its scientific status is weak.", verification: { check: "R6.no_falsification" } }));
  if (/\b(measurement (protocol|instrument|scale)|we (propose|develop) (a|an) (measure|index|protocol|instrument))\b/i.test(text) && !/\b(checklist|simpler (method|measure|alternative)|benchmark|incremental validity|compared? (with|to) (a|an|existing) (measure|checklist|index))\b/i.test(text)) out.push(mk("R6", "R6.no_simpler_benchmark", { severity: "major", criterion: "measurement", passage: "(measurement protocol)", objection: "The measurement protocol is not compared with a simpler, equally informed alternative (for example a practical checklist).", evidence: "No benchmark, checklist comparison or incremental-validity test is mentioned.", correction: "Specify the simpler alternative and the result that would show the protocol adds information beyond it.", consequence: "A reviewer can argue the protocol adds cost without adding information.", verification: { check: "R6.no_simpler_benchmark" }, stress_test: "incremental decision-usefulness assessment" }));
  if (theoretical && !/\b(unit of analysis|level of analysis|observation unit|unit of observation|per (firm|decision|route))\b/i.test(text)) out.push(mk("R6", "R6.unit_of_analysis", { severity: "moderate", criterion: "measurement", passage: "(whole manuscript)", objection: "The unit of analysis is not stated.", evidence: "No phrase naming the unit or level of analysis.", correction: "State the unit (e.g. firm, decision, route-by-decision) and why.", consequence: "Measurement and aggregation are ambiguous.", verification: { check: "R6.unit_of_analysis" } }));
  for (const p of body) for (const s of sentencesOf(p.text)) if (/\b(validat\w+|confirm\w*|proves?|corroborat\w*|vindicat\w*|verif\w+)\b/i.test(s) && /\b(survey|aggregate|SAFE|WBES|Eurostat|country[- ]level|macro\w*|central[- ]bank|official statistics|national statistics|statistical office|ECB|OECD)\b/i.test(s) && !/\b(complement\w*|consistent with|indirect|not (a )?direct|do(es)? not (validate|confirm))\b/i.test(s))
    out.push(mk("R6", "R6.aggregate_as_validation", { severity: "major", criterion: "empirical", p, passage: s, objection: "Aggregate survey evidence is presented as validation of a decision-level construct.", evidence: "Validation wording with an aggregate or survey source and no qualifier.", correction: "Call it complementary aggregate evidence consistent with the framework, not validation.", consequence: "Overstated empirical support.", verification: { check: "R6.aggregate_as_validation" } }));
  for (const p of body) { const m = p.text.match(/\b(defined|classified|identified) as (firms|SMEs|cases|routes) (that|which|whose) ([^.]{5,80})/i); if (!m) continue; const outcome = m[4].split(/\s+/).find(w => w.length > 5); if (outcome && body.some(q => q !== p && new RegExp(`\\b(explains?|predicts?|determines?)\\b[^.]{0,80}\\b${outcome.slice(0, 6)}`, "i").test(q.text))) out.push(mk("R6", "R6.circularity", { severity: "moderate", criterion: "measurement", p, passage: m[0], objection: "A category is defined by an outcome that the category is later said to explain.", evidence: `Defined by '${outcome}', later used to explain it.`, correction: "Define the category from information available before the outcome.", consequence: "The explanation is circular.", verification: { check: "R6.circularity" } })); }
  return out;
}

// ---------------- R7 Citation and Scientific Integrity ----------------
export const EVIDENCE_CLASSES = { F: "Published full text verified", AM: "Accepted manuscript verified", WP: "Working-paper version verified", A: "Abstract only", T: "Title or bibliographic metadata only", S: "Secondary evidence", N: "Not verified", C: "Contradictory evidence" };
const DOI_RE = /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9<>]+$/;
export function R7(ctx) {
  const out = [], { doc, body, text, evidence, live, register } = ctx;
  const refs = L.references(L.parse(text)).references;
  // DOIs read directly from the reference list (the shared parser drops strings that do not start with "10.")
  const refText = text.slice(Math.max(0, text.search(/\n\s*(References|Bibliography|Works cited)\s*\n/i)));
  for (const line of refText.split(/\n+/)) { const m = line.match(/(?:doi\.org\/|\bdoi:\s*)(\S+)/i); if (m && !refs.some(r => r.doi && m[1].startsWith(r.doi))) refs.push({ text: line.trim(), doi: m[1] }); }
  for (const r of refs) if (r.doi && !DOI_RE.test(r.doi.replace(/[.,;]+$/, ""))) out.push(mk("R7", "R7.doi_malformed", { severity: "major", criterion: "literature", section: "references", passage: r.text, objection: "The DOI is not a valid DOI string.", evidence: `'${r.doi}' does not match 10.<registrant>/<suffix>.`, correction: "Correct the DOI from the publisher's page.", consequence: "The reference cannot be resolved.", verification: { check: "R7.doi", params: { doi: r.doi } } }));
  for (const v of live?.results || []) {
    if (v.status === "DOI not found") out.push(mk("R7", "R7.doi_not_found", { severity: "major", criterion: "literature", section: "references", passage: v.reference, objection: "The DOI does not resolve in Crossref.", evidence: `Crossref returned not found for ${v.doi}.`, correction: "Correct the DOI.", consequence: "Incorrect citation metadata.", verification: { check: "R7.doi", params: { doi: v.doi } } }));
    else if ((v.issues || []).some(i => /RETRACTED/.test(i))) out.push(mk("R7", "R7.retracted", { severity: "critical", criterion: "literature", section: "references", passage: v.reference, objection: "A cited work has been retracted or withdrawn.", evidence: v.issues.join("; "), correction: "Remove the source or explain why it is cited.", consequence: "Integrity concern.", verification: { check: "R7.doi", params: { doi: v.doi } } }));
    else if ((v.issues || []).length) out.push(mk("R7", "R7.metadata_mismatch", { severity: /title differs|first author/.test(v.issues.join(" ")) ? "major" : "moderate", criterion: "literature", section: "references", passage: v.reference, objection: "The reference does not match the published record of its DOI.", evidence: v.issues.join("; "), correction: "Correct the reference or the DOI; a DOI that points to another work is an incorrect DOI.", consequence: "Incorrect citation.", verification: { check: "R7.doi", params: { doi: v.doi } } }));
  }
  // claim-level register: one row per sentence that carries a citation
  const ev = new Map((evidence || []).map(e => [String(e.citation || e.doi || "").toLowerCase(), e]));
  for (const p of body) for (const s of sentencesOf(p.text)) {
    const cites = [...s.matchAll(/\(([^()]*?\b(?:19|20)\d{2}[a-z]?[^()]*?)\)|\b([A-Z][\p{L}'’-]+(?: (?:et al\.|and|&) [A-Z][\p{L}'’-]+)?) \(((?:19|20)\d{2}[a-z]?)\)/gu)].flatMap(m => m[1] ? m[1].split(/;\s*/) : [`${m[2]}, ${m[3]}`]).map(c => c.trim()).filter(c => /\d{4}/.test(c));
    for (const c of cites) {
      const key = c.toLowerCase().replace(/\s+/g, " "), e = ev.get(key) || [...ev.entries()].find(([k]) => k && key.includes(k.split(",")[0]) && key.includes((k.match(/\d{4}/) || [""])[0]))?.[1];
      const cls = e?.class && EVIDENCE_CLASSES[e.class] ? e.class : (live && (live.results || []).some(v => v.status === "verified" && key.includes(String(v.crossref?.firstAuthor || "~").toLowerCase()) && key.includes(String(v.crossref?.year)))) ? "T" : "N";
      const row = { location: `${p.section || "body"} ¶${p.index + 1}`, claim: short(s, 300), cited_source: c, doi: e?.doi || null, supporting_passage: e?.passage || null, locator: e?.locator || null, evidence_class: cls, evidence_class_label: EVIDENCE_CLASSES[cls], support: e?.support || (cls === "N" || cls === "T" ? "not assessed" : null), accessibility: e?.accessibility || null };
      register.push(row);
      if (e?.support === "contradicts" || cls === "C") out.push(mk("R7", "R7.contradicted", { severity: "critical", criterion: "literature", p, passage: s, objection: `The cited source ${c} contradicts the claim.`, evidence: e?.passage ? `Source passage${e.locator ? " (" + e.locator + ")" : ""}: "${short(e.passage, 200)}"` : "Marked contradictory in the evidence register.", correction: "Correct the claim or the citation.", consequence: "Misrepresentation of the literature.", verification: { check: "R7.claim", params: { citation: c } } }));
      else if (e?.support === "does_not_address") out.push(mk("R7", "R7.not_addressed", { severity: "major", criterion: "literature", p, passage: s, objection: `${c} does not address this claim.`, evidence: e?.passage ? `"${short(e.passage, 200)}"` : "Evidence register.", correction: "Cite a source that supports the claim or remove it.", consequence: "Inappropriate citation.", verification: { check: "R7.claim", params: { citation: c } } }));
      else if (cls === "A" && /\b\d+(\.\d+)?\s*(%|per ?cent)|\b(increase|decrease|reduce|raise)s? .{0,30}\bby\b/i.test(s)) out.push(mk("R7", "R7.abstract_only", { severity: "moderate", criterion: "literature", p, passage: s, objection: "A specific quantitative claim is supported only at abstract level.", evidence: `${c}: evidence class A (abstract only).`, correction: "Verify against the full text and give the page or table.", consequence: "Abstract-level evidence is not full-text verification.", verification: { check: "R7.claim", params: { citation: c } } }));
    }
  }
  const cited = refs.length, uncited = register.filter(r => r.evidence_class === "N").length;
  if (register.length && uncited === register.length) out.push(mk("R7", "R7.none_verified", { severity: "moderate", criterion: "literature", passage: `${register.length} cited claims`, objection: "None of the cited claims has been verified against its source in this review.", evidence: "No evidence register was supplied and no live check was run (or none matched).", correction: "Supply the verified passages (class F, AM or WP) for the central claims.", consequence: "Citation accuracy is unknown.", verification: { check: "R7.claim" } }));
  void cited; void doc;
  return out;
}

// False claims of tool execution: the manuscript or a supplied record says a tool was run, but the execution log of
// this review (and any prior log supplied) has no successful run of it.
const TOOLS = ["Scite", "Consensus", "Elicit", "SciSpace", "Crossref", "OpenAlex", "Semantic Scholar", "Unpaywall", "Paperpal", "Zotero", "Wolfram", "Mathematica", "Python", "SymPy", "Stata", "R", "MATLAB", "Quartile"];
export function executionClaims(ctx) {
  const out = [], { body, claimed, log } = ctx;
  const ok = new Set(log.filter(e => e.status === "success").map(e => e.integration.toLowerCase()));
  const found = [];
  for (const p of body) for (const s of sentencesOf(p.text)) for (const t of TOOLS) {
    const re = new RegExp(`\\b(verified|checked|validated|confirmed|replicated|reproduced|computed|solved|tested|run|ran|executed)\\b[^.]{0,60}\\b(with|using|in|via|through|by)\\s+(?:the\\s+)?${t === "R" ? "R\\b(?![-\\w])" : t.replace(/ /g, "\\s+") + "\\b"}`, "i");
    if (re.test(s)) found.push({ tool: t, p, s, source: "manuscript" });
  }
  for (const c of claimed || []) found.push({ tool: c.tool, s: c.statement || `${c.tool}: ${c.result || "success"}`, source: c.source || "supplied record" });
  for (const f of found) if (!ok.has(f.tool.toLowerCase())) out.push(mk("R7", "R7.false_execution_claim", { severity: "critical", criterion: "literature", p: f.p, section: f.p ? undefined : f.source, passage: f.s, objection: `${f.source === "manuscript" ? "The text" : "The " + f.source} states that ${f.tool} was used successfully, but there is no record of a successful ${f.tool} run.`, evidence: `Execution log of this review and any prior log supplied: ${[...ok].join(", ") || "no successful integration runs"}.`, correction: `Run ${f.tool} and keep its log, or remove the statement.`, consequence: "An unsupported statement of verification is a research-integrity issue.", verification: { check: "R7.false_execution_claim", params: { tool: f.tool } } }));
  return out;
}

// ---------------- R8 Academic Writing and Argumentation ----------------
const FUNCTIONS = [
  ["definition", /\b(we define|is defined as|refers to|denotes|we call|we term)\b/i],
  ["formal result", /\b(Proposition|Theorem|Lemma|Corollary)\s+\d|\bproof\b/i],
  ["method", /\b(we (use|apply|estimate|collect|code|screen|sample)|data (come|are drawn)|the sample)\b/i],
  ["evidence", /\(\D*\d{4}[a-z]?\)|\b(p\s*[<=]|n\s*=|β|coefficient|per ?cent|%)/i],
  ["argument", /\b(therefore|thus|hence|because|it follows|this implies|consequently)\b/i],
  ["contribution", /\b(we contribute|our contribution|this (paper|study|article) (contributes|extends|adds|offers))\b/i],
  ["limitation", /\b(limitations?|limited to|cannot|does not (allow|identify)|caution|refut\w*|testable prediction)\b/i],
  ["transition", /\b(the (next|following) section|section \d|remainder of (the|this) paper|we now turn|in what follows)\b/i],
  ["example", EXAMPLE],
];
const FILLER = /\b(it is (important|worth|crucial) (to note|noting|mentioning)|in today'?s (world|business environment)|plays? an? (crucial|vital|key|pivotal) role|has (gained|attracted) (increasing|growing) attention|in recent years|cannot be overstated|a (rich|growing) body of)\b/i;
const GENERIC = /\b(always|ever since|every day|one way or another|as times change|keeps? changing|for many years|large and small|special place|human affairs|doubtless|many (things|aspects|ways)|in various ways|numerous perspectives|of great (importance|interest))\b/gi;
const content = t => (t.toLowerCase().match(/\p{L}{5,}/gu) || []);
export function R8(ctx) {
  const out = [], { body, paragraphTable } = ctx;
  body.forEach((p, i) => {
    const fns = FUNCTIONS.filter(([, re]) => re.test(p.text)).map(([k]) => k), ss = sentencesOf(p.text);
    const prev = body[i - 1], next = body[i + 1], cw = new Set(content(p.text));
    const link = q => q ? +([...new Set(content(q.text))].filter(w => cw.has(w)).length / Math.max(1, Math.min(cw.size, new Set(content(q.text)).size))).toFixed(2) : null;
    const central = ss.find(s => /\b(we (argue|show|propose|find|define)|is|are|implies|shows?)\b/.test(s)) || ss[0] || "";
    paragraphTable.push({ paragraph: p.index + 1, section: p.section, functions: fns.length ? fns : ["none detected"], central_claim: short(central, 220), evidence: (p.text.match(/\(\D*\d{4}[a-z]?\)/g) || []).length + " citation(s); " + ((p.text.match(/\d+(?:\.\d+)?/g) || []).length) + " number(s)", link_previous: link(prev), link_next: link(next), sentences: ss.length, words: p.text.split(/\s+/).length });
    const generic = (p.text.match(GENERIC) || []).length >= 2 && !/\(\D*\d{4}[a-z]?\)|\d/.test(p.text);
    const fillerHeavy = FILLER.test(p.text) || generic;
    if (generic) { const i2 = fns.indexOf("argument"); if (i2 >= 0) fns.splice(i2, 1); }
    if ((!fns.length && ss.length >= 2 && (link(prev) ?? 0) < 0.15 && (link(next) ?? 0) < 0.15) || (fillerHeavy && !fns.length))
      out.push(mk("R8", "R8.no_function", { severity: "moderate", criterion: "writing", p, passage: p.text, objection: "The paragraph has no identifiable scientific function: it defines nothing, argues nothing, reports no evidence or result and does not link the paragraphs around it.", evidence: `No definition, result, method, evidence, argument, contribution, limitation or transition cue; overlap with neighbours ${link(prev) ?? "–"} / ${link(next) ?? "–"}${fillerHeavy ? "; generic filler phrasing" : ""}.`, correction: "Give the paragraph one job (state it in the first sentence) or delete it.", consequence: "Readers lose the line of argument.", verification: { check: "R8.no_function", params: { opening: p.text.slice(0, 60) } } }));
  });
  // acronym used before it is defined
  const all = body.map(p => p.text).join("\n");
  for (const m of all.matchAll(/\b([A-Z]{2,6})\b/g)) {
    const a = m[1]; if (/^(SME|SMEs|EU|US|USA|UK|OECD|GDP|DOI|OLS|CEO|IJFS|JEL|ECB)$/.test(a)) continue;
    const def = all.search(new RegExp(`\\(${a}s?\\)`)); if (def > m.index) { const p = body.find(q => q.text.includes(a)); out.push(mk("R8", "R8.acronym_before_definition", { severity: "minor", criterion: "writing", p, passage: a, objection: `${a} is used before it is defined.`, evidence: `First use at character ${m.index}; definition at ${def}.`, correction: `Define ${a} at first use.`, consequence: "Minor reader confusion.", verification: { check: "R8.acronym_before_definition", params: { acronym: a } } })); }
  }
  // only repetition that loses little information if cut (a restatement that adds a boundary condition is not repetition)
  const dupes = (RED.detect(body.map(p => p.text).join("\n\n")).findings || []).filter(f => f.information_loss_risk === "low").slice(0, 10);
  for (const d of dupes) out.push(mk("R8", "R8.repetition", { severity: "minor", criterion: "writing", passage: (d.passages || []).map(x => x.text).join(" … "), objection: "The same point is made more than once.", evidence: `${d.kind || "repetition"}; content similarity ${d.similarity?.content_cosine ?? "–"}; ${d.shared_meaning || ""}`.trim(), correction: "Keep the clearest instance and refer back to it.", consequence: "Length without content.", verification: { check: "R8.repetition" } }));
  return out;
}

export default { R1, R2, R3, R4, R5, R6, R7, R8, executionClaims, REVIEWERS, EVIDENCE_CLASSES, ESTABLISHED };
