import { z } from "zod";
import G from "../core/governance/manuscript.js";
import PA from "../core/governance/patterns.js";
import VO from "../core/governance/voice.js";
import PR from "../core/governance/protect.js";
import AU from "../core/governance/audit.js";
import { allowedFile, allowedDir } from "../core/author/auth.js";
import { parseFile } from "../core/text/parse.js";
const err = e => ({ error: String(e.message || e), code: e.code || "E_GOVERNANCE" });
const contract = z.object({ responsibility: z.string().max(2000), knowledge_base: z.string().max(4000), author_reasoning: z.string().max(4000), central_claim: z.string().max(2000), evidence_boundary: z.object({ citations: z.array(z.string().max(300)).max(200), numbers: z.array(z.union([z.string(), z.number()])).max(500), claim_strength: z.string().max(200).optional() }), argumentative_function: z.string().max(1000), writing_strategy: z.string().max(2000), protected_terms: z.array(z.string().max(200)).max(100).optional(), coauthored: z.boolean().optional() });
export default {
  name: "writing_governance",
  title: "Scientific writing governance (SWGP 1.0)",
  description: "Default-deny governance of manuscript editing. A registered manuscript and all its paragraphs are locked. A paragraph can be changed only when: it has an active scientific contract (responsibility, knowledge base, author reasoning, central claim, evidence boundary, argumentative function, writing strategy: governance metadata, not a sentence template) approved by the author; an author-approved revision scope names the paragraph and the operation (grammar, copyedit, clarify, restructure); and the manuscript version and paragraph hashes match. Proposals are one paragraph each (whole-document rewriting is refused), are checked for operation limits, protected content (disclosures, equations, quotations, citations, tables and figures, qualifications), the evidence boundary, and semantic regression (deterministic; never presented as proof of equal meaning; failure keeps the original), and are applied only after the author approves the exact set, followed by a whole-manuscript regression check; freeze locks a version. External editor output (Grammarly, Paperpal) is imported as unapproved proposals. pattern_audit reports repetition at seven levels with locations and separates legitimate scientific repetition; voice_profile and voice_check use private project profiles built only from the author's own samples. Every step is in a hash-chained audit log. Author decisions go through approval requests (author_approve or the terminal), never through flags.",
  inputSchema: {
    action: z.enum(["register", "paragraphs", "contract_draft", "contract_activate", "scope_request", "scope_activate", "propose", "verify", "proposals", "request_approval", "apply", "freeze_request", "freeze", "import_external", "pattern_audit", "voice_profile", "voice_check", "regression", "audit_log", "verify_log"]),
    manuscript_id: z.string().max(61).optional(), text: z.string().max(4000000).optional(), path: z.string().optional(), label: z.string().max(200).optional(),
    pid: z.string().max(10).optional(), contract: contract.optional(), request_id: z.string().max(40).optional(),
    version_sha256: z.string().length(64).optional(), paragraph_sha256: z.string().length(64).optional(),
    items: z.array(z.object({ pid: z.string().max(10), paragraph_sha256: z.string().length(64).optional(), operations: z.array(z.enum(["grammar", "copyedit", "clarify", "restructure"])).min(1), note: z.string().max(500).optional() })).max(2000).optional(),
    operation: z.enum(["grammar", "copyedit", "clarify", "restructure"]).optional(), candidate: z.string().max(40000).optional(), origin: z.string().max(60).optional(), reason: z.string().max(2000).optional(),
    proposal_id: z.string().max(12).optional(), proposal_ids: z.array(z.string().max(12)).max(2000).optional(), scientific_review: z.record(z.string().max(4000)).optional(), status: z.string().max(40).optional(),
    source: z.string().max(40).optional(), revised_text: z.string().max(4000000).optional(), out_dir: z.string().optional(),
    project_id: z.string().max(61).optional(), samples: z.array(z.object({ text: z.string().max(2000000).optional(), path: z.string().optional(), provenance: z.enum(["original_author", "ai_assisted", "edited", "translated", "co_authored", "unknown"]) })).max(100).optional(),
    original: z.string().max(40000).optional(), protected_terms: z.array(z.string().max(200)).max(200).optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  async handler(a) {
    try {
      const id = a.manuscript_id, need = (...k) => { const m = k.filter(x => a[x] == null); if (m.length) throw Object.assign(new Error(`${a.action} needs ${m.join(", ")}`), { code: "E_INPUT" }); };
      const textOf = async () => { if (a.path) { allowedFile(a.path); return (await parseFile(a.path)).paragraphs.map(p => p.text).join("\n\n"); } return a.text; };
      switch (a.action) {
        case "register": need("manuscript_id"); if (a.path) allowedFile(a.path); return await G.register(id, { text: a.text, path: a.path, label: a.label });
        case "paragraphs": need("manuscript_id"); return G.paragraphs(id);
        case "contract_draft": need("manuscript_id", "pid", "contract"); return G.draftContract(id, { pid: a.pid, contract: a.contract, drafted_by: a.origin || "assistant" });
        case "contract_activate": need("manuscript_id", "pid", "request_id"); return G.activateContract(id, { pid: a.pid, request_id: a.request_id });
        case "scope_request": need("manuscript_id", "version_sha256", "items"); return G.requestScope(id, { version_sha256: a.version_sha256, items: a.items, note: a.reason });
        case "scope_activate": need("manuscript_id", "request_id"); return G.activateScope(id, { request_id: a.request_id });
        case "propose": need("manuscript_id", "version_sha256", "pid", "paragraph_sha256", "operation", "candidate"); return G.propose(id, { version_sha256: a.version_sha256, pid: a.pid, paragraph_sha256: a.paragraph_sha256, operation: a.operation, candidate: a.candidate, origin: a.origin || "assistant", reason: a.reason });
        case "verify": need("manuscript_id", "proposal_id"); return G.verify(id, a.proposal_id);
        case "proposals": need("manuscript_id"); return { proposals: G.listProposals(id, a.status) };
        case "request_approval": need("manuscript_id", "proposal_ids"); return G.requestApproval(id, { proposal_ids: a.proposal_ids, scientific_review: a.scientific_review || {} });
        case "apply": need("manuscript_id", "request_id"); return G.apply(id, { request_id: a.request_id });
        case "freeze_request": need("manuscript_id"); return G.requestFreeze(id);
        case "freeze": need("manuscript_id", "request_id"); return G.freeze(id, { request_id: a.request_id, out_dir: a.out_dir ? allowedDir(a.out_dir) : undefined });
        case "import_external": need("manuscript_id", "source"); return G.importExternal(id, { source: a.source, revised_text: a.revised_text ?? (await textOf()), operation: a.operation || "copyedit" });
        case "pattern_audit": { const t = id && !a.text && !a.path ? G.current(id).text : await textOf(); if (!t) throw Object.assign(new Error("pattern_audit needs text, path or manuscript_id"), { code: "E_INPUT" }); return PA.audit(t, { protected_terms: a.protected_terms || [] }); }
        case "voice_profile": { need("project_id", "samples"); const ss = []; for (const s of a.samples) { if (s.path) allowedFile(s.path); ss.push({ provenance: s.provenance, text: s.text ?? (await parseFile(s.path)).paragraphs.map(p => p.text).join("\n\n") }); } return VO.buildProfile(a.project_id, ss); }
        case "voice_check": { need("project_id"); const t = id && !a.text && !a.path ? G.current(id).text : await textOf(); return VO.check(a.project_id, t); }
        case "regression": need("original", "candidate"); return PR.regression(a.original, a.candidate, { protected_terms: a.protected_terms || [] });
        case "audit_log": return { entries: AU.read({ manuscript_id: id }) };
        case "verify_log": return AU.verify();
      }
    } catch (e) { return err(e); }
  },
};
