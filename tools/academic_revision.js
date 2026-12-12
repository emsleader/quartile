import { z } from "zod";
import { needApproval } from "../core/governance/gatekeep.js";
import V from "../core/author/revise.js";
import { err, WR } from "./_author.js";
export default {
  name: "academic_revision",
  title: "Academic revision (plan / apply) under the author's profile",
  description: "The revision workflow. action plan: splits the manuscript (text, or a .docx or text file) into passages with SHA-256 checksums, builds the KnowledgeMap, runs argument consistency and redundancy, gives every passage one decision (KEEP, CLEAN, RECONSTRUCT, REVIEW, LOCK) citing its findings, and applies Quartile's own routine copyedits to CLEAN passages where the mode allows. action apply: candidate passages from the author, an assistant or a configured local model, each with the source checksum from the plan (stale checksums are refused). Every candidate passes the Integrity Gate (INT-01…17); KEEP passages stay unchanged; LOCK passages (headings, disclosures, funding, ethics, equations, definitions) are not edited; RECONSTRUCT and REVIEW candidates need an independent review (revision_review); substantive changes need the author's approval bound to the candidate checksum (revision_approve). Modes: diagnostic (findings only), assisted (every candidate waits for the author), copyedit (Quartile's routine fixes only), autonomous (routine CLEAN changes that pass every check are accepted automatically; reviewed RECONSTRUCT clarity changes too), full_manuscript. action export writes a new file (clean or tracked .docx at XML level, or text); the original is never changed. Detector scores play no part.",
  inputSchema: { action: z.enum(["plan", "apply", "export", "current"]).default("plan"), approval_request_id: z.string().max(40).optional().describe("Author-approved request for export (first export call creates it)"), revision_id: z.string().max(60).optional(), text: z.string().max(3000000).optional(), path: z.string().max(1000).optional(), document: z.string().max(200).optional(), mode: z.enum(["diagnostic", "assisted", "copyedit", "autonomous", "full_manuscript"]).default("diagnostic"), genre: z.enum(["academic", "business", "correspondence", "spoken"]).default("academic"), language: z.string().max(10).default("en"), paper_id: z.string().max(61).optional(), coauthored: z.boolean().default(false), unlock: z.boolean().default(false), instructions: z.array(z.string().max(2000)).max(50).optional(), journal_rules: z.array(z.string().max(2000)).max(100).optional(), protected_terms: z.array(z.string()).max(200).optional(), previous_revision_id: z.string().max(60).optional(),
    candidates: z.array(z.object({ passage_id: z.string().max(20), source_sha256: z.string().length(64), candidate: z.string().max(200000), reason: z.string().max(2000).optional(), kind: z.enum(["copyedit", "clarity", "structure", "substantive", "new_claim", "new_example", "new_citation"]).optional(), contributor: z.object({ type: z.enum(["author", "human_editor", "assistant", "local_model"]), name: z.string().max(200) }), tools_used: z.array(z.string().max(200)).max(20).optional(), override_keep: z.boolean().optional(), protected_terms: z.array(z.string()).max(200).optional(), translation_source: z.string().max(200000).optional() })).max(5000).optional(), reviews: z.array(z.object({ unit_id: z.string().max(20), reviewer: z.string().max(200), reviewer_kind: z.enum(["author", "human_editor", "configured_process"]), answers: z.object({ meaning_preserved: z.boolean(), claim_strength_changed: z.boolean(), assumption_as_fact: z.boolean(), anything_lost: z.boolean(), clearer: z.boolean() }), notes: z.string().max(2000).optional() })).max(5000).optional(), out_dir: z.string().max(1000).optional(), format: z.enum(["auto", "docx", "text"]).default("auto"), tracked: z.boolean().default(false) },
  annotations: WR,
  async handler(a) {
    try {
      const action = a.action || "plan";
      if (action === "plan") return await V.plan(a);
      if (action === "apply") return V.apply(a.revision_id, { candidates: a.candidates || [], reviews: a.reviews || [] });
      if (action === "current") return { revision_id: a.revision_id, text: V.current(a.revision_id) };
      // export is where accepted changes leave the register: the author approves the exact set (SWGP default deny)
      const au = V.audit(a.revision_id), units = au.units.filter(u => u.status === "accepted").map(u => ({ unit_id: u.unit_id, candidate_sha256: u.candidate_sha256 }));
      const g = needApproval("revision_export", { revision_id: a.revision_id, units, tracked: !!a.tracked, format: a.format || "auto" }, `Export ${units.length} accepted change(s) of ${a.revision_id} to a new ${a.tracked ? "tracked " : ""}file`, a.approval_request_id);
      if (g.needs_approval) return g;
      return { ...(await V.exportRevision(a.revision_id, { out_dir: a.out_dir, format: a.format || "auto", tracked: !!a.tracked })), approval: g.approval };
    } catch (e) { return err(e); }
  },
};
