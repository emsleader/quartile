// proofread_submission: full proofreading pass over every submission file (plan, then apply).
import { z } from "zod";
import { plan, apply } from "../core/proofread/index.js";
import G from "../core/governance/manuscript.js";
import PA from "../core/governance/patterns.js";
import { needApproval } from "../core/governance/gatekeep.js";

const file = z.union([z.string().describe("Local .docx, .pdf, .txt or .md path"),
  z.object({ name: z.string(), text: z.string().max(2000000) }), z.object({ name: z.string(), docx_base64: z.string().max(40000000) })]);

export default {
  name: "proofread_submission",
  title: "Proofread a submission (all files, in your own voice)",
  description: "Governed proofreading of every submission file (manuscript, abstract, cover letter, title page, supplements, captions), in the order ANALYSE → PROPOSE → VERIFY → AUTHOR APPROVAL → APPLY → REGRESSION CHECK → FREEZE. analyse (formerly plan): paragraph issues (stock words, forced triads, uniform rhythm, empty transitions, causal claims beyond the design, dash chains, generic openings and closings, term drift, wordiness) with hard constraints, a seven-level repetition audit, and, with manuscript_id, registration of the manuscript (locked by default). verify (with revisions written by the author or an assistant): each revision is checked with verify_rewrite and for copied wording; with manuscript_id it becomes a proposal bound to the exact paragraph and version, refused unless the paragraph has an author-approved contract and scope. Nothing is applied at this stage. request_approval puts verified proposals to the author; apply (approval_request_id) applies only the approved proposals from the register and runs a whole-manuscript regression check; freeze locks the version. Grammar suggestions are listed per paragraph and never applied automatically. live checks (LanguageTool, Crossref) need an author-approved network request. Disclosure statements, equations, quotations, citations, tables, figures and qualifications are protected. Also returns claim_audit, references, suggested references from your library (never inserted), number consistency across files, file_check and readiness. File properties are never written.",
  inputSchema: {
    files: z.array(file).min(1).max(20),
    mode: z.enum(["analyse", "propose", "verify", "request_approval", "apply", "regression", "freeze", "plan"]).optional().describe("ANALYSE → PROPOSE → VERIFY → AUTHOR APPROVAL (request_approval, then author_approve) → APPLY → REGRESSION → FREEZE. 'plan' is the former name of analyse. Default: verify when revisions are given, otherwise analyse"),
    manuscript_id: z.string().max(61).optional().describe("Governance id: registers the first file and turns revisions into proposals in the register"),
    proposal_ids: z.array(z.string().max(12)).max(2000).optional(), approval_request_id: z.string().max(40).optional(), network_request_id: z.string().max(40).optional().describe("Author-approved request for network use (LanguageTool, Crossref)"),
    scientific_review: z.record(z.string().max(4000)).optional(), operation: z.enum(["grammar", "copyedit", "clarify", "restructure"]).optional(),
    revisions: z.array(z.object({ file: z.string(), paragraph: z.string(), text: z.string().max(20000) })).max(2000).optional(),
    author_voice: z.array(z.string()).max(10).optional().describe("Paths (or texts) of your own approved papers"),
    paper_type: z.enum(["empirical", "systematic_review", "conceptual"]).optional(),
    language_variant: z.enum(["en-GB", "en-US"]).optional(),
    target_journal: z.string().max(300).optional(),
    time_budget_minutes: z.number().positive().max(1440).optional(),
    locked_terms: z.array(z.string().max(120)).max(100).optional(),
    seed: z.number().int().optional(),
    live: z.boolean().optional().describe("Allow grammar (LanguageTool) and reference (Crossref) lookups; they send text out"),
    word_limit: z.number().int().positive().optional(),
    anonymised: z.boolean().optional(),
    journal_policy_text: z.string().max(100000).optional().describe("The journal's policy on generative AI and writing support"),
    out_dir: z.string().optional().describe("Write .revised.md files here (never over existing files)"),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  async handler(args) {
    try {
      const mode = args.mode === "plan" ? "analyse" : args.mode || (args.revisions && args.revisions.length ? "verify" : "analyse"), id = args.manuscript_id;
      // network use (LanguageTool, Crossref) needs the author's approval
      let net = false;
      if (args.live && ["analyse", "verify"].includes(mode)) { const g = needApproval("network", { services: ["LanguageTool", "Crossref"], files: (args.files || []).map(f => typeof f === "string" ? f.split(/[\\/]/).pop() : f.name || null) }, "Send the manuscript text to LanguageTool (grammar) and reference strings to Crossref", args.network_request_id, id || null); if (g.needs_approval) return { ...g, mode }; net = true; }
      if (mode === "analyse") {
        const r = await plan(args); r.mode = "analyse";
        const f0 = (args.files || [])[0], t0 = f0 && (typeof f0 === "string" ? null : f0.text);
        if (t0) r.pattern_audit = PA.audit(t0, { protected_terms: args.locked_terms || [] });
        if (id && f0) { const reg = await G.register(id, typeof f0 === "string" ? { path: f0 } : { text: f0.text }); r.governance = { ...reg, next: "Each paragraph to be changed needs an approved contract and revision scope (writing_governance), then proposals." }; }
        return r;
      }
      if (mode === "verify" || mode === "propose") {
        const r = await apply({ ...args, _network_authorised: net }); r.mode = "verify";
        if (id) {
          const P = G.paragraphs(id), out = [];
          for (const rev of args.revisions || []) { const idx = Number(String(rev.paragraph).replace(/\D/g, "")) - 1, para = P.paragraphs[idx] || P.paragraphs.find(p => p.pid === rev.paragraph); if (!para) { out.push({ paragraph: rev.paragraph, status: "refused", refusal: { code: "E_NOT_FOUND" } }); continue; }
            const pr = G.propose(id, { version_sha256: P.version_sha256, pid: para.pid, paragraph_sha256: para.sha256, operation: args.operation || rev.operation || "copyedit", candidate: rev.text, origin: rev.origin || "assistant", reason: rev.reason || null });
            out.push({ paragraph: rev.paragraph, proposal_id: pr.proposal_id, status: pr.status, refusal: pr.refusal || null }); }
          r.proposals = out;
        }
        return r;
      }
      if (!id) return { error: `${mode} needs manuscript_id (the governed manuscript).`, code: "E_INPUT" };
      if (mode === "request_approval") return G.requestApproval(id, { proposal_ids: args.proposal_ids || [], scientific_review: args.scientific_review || {} });
      if (mode === "apply") return G.apply(id, { request_id: args.approval_request_id });
      if (mode === "regression") { const m = G.manifest(id), v = m.versions.find(x => x.version === m.current); return { version: v.version, sha256: v.sha256, origin: v.origin, status: v.status, regression: v.origin === "registered" ? "no applied changes yet" : "checked when the change was applied (see audit log)", pattern_audit: PA.audit(G.current(id).text, { protected_terms: args.locked_terms || [] }).summary }; }
      if (mode === "freeze") return args.approval_request_id ? G.freeze(id, { request_id: args.approval_request_id, out_dir: args.out_dir }) : G.requestFreeze(id);
    } catch (e) { if (/overwrite/.test(e.message)) throw e; return { error: String(e.message || e), code: e.code || "E_PROOFREAD" }; }
  },
};
