// Phase C: knowledge extraction (KNW; T25), argument consistency (ARG; T26, T27, T28, T37), conceptual redundancy
// (RED; T29, T30), knowledge graph (D12) and the semantic checks (D11). Synthetic manuscripts only.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
const home = fs.mkdtempSync(path.join(os.tmpdir(), "qa-reason-")); process.env.QUARTILE_HOME = home;
const S = (await import("../../core/author/store.js")).default;
const KN = (await import("../../core/author/knowledge.js")).default;
const C = (await import("../../core/author/consistency.js")).default;
const RD = (await import("../../core/author/redundancy.js")).default;
const G = (await import("../../core/author/graph.js")).default;
const SM = (await import("../../core/author/semantic.js")).default;
const tool = async n => (await import(`../../tools/${n}.js`)).default;
const ajv = new Ajv2020({ allErrors: true, strict: false });
const compiled = {}; const schema = n => compiled[n] ||= ajv.compile(JSON.parse(fs.readFileSync(new URL(`../../schemas/${n}.schema.json`, import.meta.url))));
S.create("synth-author", { entries: [] });

const paper = `Abstract
This review asks how SMEs screen financing routes before applying. We synthesised 89 studies (Page et al., 2021).

1. Introduction
A financing route—any source or instrument through which an SME can obtain external funds—exists only if the firm can use it. Firm size is associated with growth (Smith, 2020). Collateral requirements lead to discouragement (Lee and Park, 2019). We contribute a pre-application funnel.

H1: Rejected firms delay equipment replacement.

2. Methods
We screened 1,731 records. Assume, for the illustration, that every route has one activation date. T(d) = A(d) − N(d) for each episode d.

3. Results
We synthesised 90 studies. The coefficient is 0.31 (SE 0.08). H1 is supported. This suggests that timing matters. This interpretation is limited to the included studies.

4. Limitations
This study cannot identify causal effects. The sample is limited to European SMEs.

5. Conclusion
Lenders should shorten procedures.`;

// T25: claim types, evidence, spans, numbers bound to variables, equations
const m = KN.extract(paper, { paper_id: "synth-paper" });
assert.ok(schema("knowledge_map")(m), JSON.stringify(schema("knowledge_map").errors));
const cls = c => m.items.filter(i => i.class === c).map(i => i.original_text);
assert.match(m.paper.research_question, /This review asks/); assert.match(m.paper.central_contribution, /We contribute/);
assert.ok(cls("DEFINITION").some(t => /financing route—any source/.test(t)));
assert.ok(cls("ASSOCIATION").some(t => /associated with growth/.test(t)));
assert.ok(cls("CAUSAL_CLAIM").some(t => /lead to discouragement/.test(t)));
assert.ok(cls("HYPOTHESIS").some(t => /^H1:/.test(t))); assert.ok(cls("ASSUMPTION").some(t => /Assume, for the illustration/.test(t)));
assert.ok(cls("LIMITATION").length >= 2); assert.ok(cls("RECOMMENDATION").some(t => /Lenders should/.test(t)));
assert.ok(cls("THEORETICAL_INTERPRETATION").some(t => /This suggests/.test(t)));
assert.ok(m.items.every(i => paper.slice(i.source_location.char_start, i.source_location.char_end) === i.original_text), "every span exact (KNW-04)");
const coef = m.items.find(i => /coefficient is 0.31/.test(i.original_text)); assert.equal(coef.numbers[0].value, "0.31"); assert.match(coef.numbers[0].bound_variable, /coefficient/);
assert.ok(m.items.some(i => i.equations.some(e => /T\(d\)/.test(e))));
assert.ok(m.items.find(i => /associated with growth/.test(i.original_text)).citations.includes("Smith, 2020"));
assert.ok(m.items.every(i => i.origin === "explicit_in_text" && i.review_status === "unreviewed"));
// KNW-03/04: candidate items accepted only when span and citations are in the text
const merged = KN.mergeCandidate(m, paper, [{ original_text: "This suggests that timing matters.", class: "THEORETICAL_INTERPRETATION", citations: [] }, { original_text: "Timing is the main barrier.", class: "FACT" }, { original_text: "We screened 1,731 records.", class: "OBSERVATION", citations: ["Ghost, 2001"] }]);
assert.equal(merged.candidate_report.accepted, 1); assert.equal(merged.candidate_report.rejected.length, 2);
assert.equal(merged.items.find(i => i.origin === "candidate_interpretation").review_status, "unreviewed");
// versioning and author approval (protected contract)
const kt = await tool("knowledge_extractor");
await kt.handler({ text: paper, paper_id: "synth-paper", save: true });
const { authorApproves, withApproval } = await import("../helpers/approve.js");
assert.equal((await kt.handler({ action: "approve", paper_id: "synth-paper", approve_all: true, approver: "Synthetic Author" })).needs_approval, true, "a name is not approval");
const apr = await withApproval(kt, { action: "approve", paper_id: "synth-paper", approve_all: true });
assert.equal(apr.version, 2); assert.match(apr.record, /^USER DECISION/); assert.ok(KN.contract(KN.load("synth-paper")).length > 0);

// T27: GBER Episode B
const gber = "In Episode B, the leasing company communicates that its proposed lease could be executed by 25 June. The firm then signs the supplier contract. The lease meets the stipulated deadline.";
const g = C.check(gber).findings.find(f => f.type === "expected outcome presented as realised outcome");
assert.ok(g); assert.equal(g.proposed_minimal_correction, "Assume, for the illustration, that the lease would in fact be executable by that date.");
assert.equal(g.requires_author_approval, true); assert.equal(g.detection, "deterministic"); assert.ok(schema("consistency_finding")(g));
// T26: an expectation marked as an assumption is not flagged
assert.equal(C.check("The lessor indicated that the lease could be executed by 25 June. Assume, for the illustration, that the lease meets the deadline.").findings.filter(f => f.type === "expected outcome presented as realised outcome").length, 0);
// T28: conceptual propositions not presented as empirical results
assert.ok(C.check("This is a conceptual paper and no data were collected. P1: firms screen routes before applying. The results confirm P1 empirically.").findings.some(f => f.type === "conceptual demonstration presented as empirical validation"));
// T37 and other deterministic types
const all = C.check(paper + "\n\nThe evidence does not support H1. H1 is not supported.").findings.map(f => f.type);
assert.ok(all.includes("contradiction between sections"), "89 vs 90 studies");
assert.ok(all.includes("hypothesis contradicted by conclusion"));
assert.ok(C.check("Firm size is associated with growth. In our data, firm size drives growth strongly.").findings.some(f => f.type === "association confused with causation"));
assert.ok(C.check("The bank approved the loan, so the firm can place the order today.").findings.some(f => f.type === "approval confused with executable commitment"));
// reviewer candidates verified against the text; findings never change text (ARG-05)
const cand = C.check(gber, { candidates: [{ type: "circular reasoning", passages: [{ text: "The firm then signs the supplier contract." }] }, { type: "circular reasoning", passages: [{ text: "Not in the text." }] }] });
assert.equal(cand.candidates_rejected.length, 1); assert.ok(cand.findings.some(f => f.contributor === "reviewer"));

// T29 / T30: redundancy found; necessary repetition retained
const red = `1. Introduction
This review contributes a pre-application funnel that orders route awareness, screening, timely usability and application for small firms.

3. Results
Twenty-two studies support P1 and three studies observe route awareness among small firms in Europe.

4. Discussion
Twenty-two studies support P1 and three studies observe route awareness among small firms in Europe, which shows how thin the evidence is.

5. Conclusion
This review contributes a pre-application funnel that orders route awareness, screening, timely usability and application for small firms, and it sets a research agenda.`;
const rr = RD.detect(red);
const contrib = rr.findings.find(f => f.passages.some(p => p.section === "introduction") && f.passages.some(p => p.section === "conclusion"));
assert.ok(contrib && !contrib.protected_reason, "repeated contribution statement found"); assert.equal(contrib.recommended_primary_location, "introduction");
assert.ok(schema("redundancy_finding")(contrib));
const resdisc = rr.findings.find(f => f.passages.some(p => p.section === "results") && f.passages.some(p => p.section === "discussion"));
assert.equal(resdisc.protected_reason, "results referred to in the discussion", "necessary repetition retained");
assert.ok(rr.findings.every(f => !/delete/.test(f.suggested_action)));

// D12: knowledge graph from explicit relations only
const kg = G.build(KN.load("synth-paper"));
assert.ok(schema("knowledge_graph")(kg), JSON.stringify(schema("knowledge_graph").errors));
const rel = r => kg.edges.filter(e => e.relation === r);
assert.ok(rel("CITES").length >= 2); assert.ok(rel("DEFINES").length >= 1); assert.ok(rel("SUPPORTS").length >= 1, "H1 is supported → SUPPORTS");
assert.ok(rel("LIMITED_BY").length >= 1); assert.ok(kg.edges.every(e => e.basis && e.provenance === "explicit in text"));
assert.ok(kg.nodes.every(n => n.verification_status === "author_approved" || n.type === "reference" || n.type === "variable" || n.type === "construct" || n.verification_status));
const kgt = await tool("knowledge_graph"), v1 = await kgt.handler({ paper_id: "synth-paper" }), v2 = await kgt.handler({ paper_id: "synth-paper", text: paper + "\n\nThe sample is limited to firms with bank accounts." });
assert.equal(v2.version, 2); assert.ok(v2.changes.nodes_added >= 1);
const ld = await kgt.handler({ action: "export", paper_id: "synth-paper", format: "jsonld" }); assert.ok(ld["@context"] && ld["@graph"].length > 0);
assert.ok(!G.build(KN.extract("Firm size matters for growth. Growth matters for firm size.", { paper_id: "x" })).edges.some(e => ["SUPPORTS", "CONTRADICTS"].includes(e.relation)), "no edge from similarity");

// D11 semantic checks
assert.equal(SM.semanticEquivalence({ original: "In the sample, most firms did not apply (Smith, 2020).", revised: "Most firms in the sample did not apply (Smith, 2020)." }).decision, "review_required");
assert.equal(SM.semanticEquivalence({ original: "In the sample, most firms did not apply (Smith, 2020).", revised: "Most firms in the sample did not apply (Smith, 2020).", assessment: { forward_entails: true, backward_entails: false, assessor: "local-nli" } }).decision, "keep_original", "disagreement keeps the original");
assert.equal(SM.semanticEquivalence({ original: "Firm size is associated with growth.", revised: "Firm size causes growth." }).decision, "keep_original");
const eq = SM.semanticEquivalence({ original: "Most firms did not apply.", revised: "Most firms did not apply for credit.", assessment: { forward_entails: true, backward_entails: true, assessor: "local-nli" } });
assert.equal(eq.semantic.independent_human, false, "automated assessment never presented as human validation");
assert.equal(SM.claimStrength({ original: "The results may suggest a link.", revised: "The results show a link." }).change, "stronger");
assert.equal(SM.evidenceEntailment({ claim: "Collateral causes discouragement in 60% of firms.", evidence: ["Collateral is associated with discouragement."] }).verdict !== "consistent with the evidence (deterministic)", true);
assert.ok(SM.assumptionConsistency(gber).findings.length >= 1);
console.log("author reasoning: ok");
