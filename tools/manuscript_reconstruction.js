import { z } from "zod";
import R from "../core/reconstruction/index.js";
import { allowedFile, allowedDir } from "../core/author/auth.js";

const option = z.union([z.string().max(2000), z.object({ key: z.string().max(4).optional(), text: z.string().max(2000) })]);

export default {
  name: "manuscript_reconstruction",
  title: "Manuscript reconstruction workflow (1.0.0)",
  description: "Controlled workflow for rebuilding a frozen manuscript into a new master version without changing its science. Actions: protocol (the seven steps, hard boundaries and fixed deliverable names), registers (writes empty working registers: source inventory, claim register, paragraph and sentence roles, change log, mathematics, execution log, number registry, reference register, gate report, decision template), voice_scan (diagnostics for the voice rules: stock words and phrases, items to read such as 'significant', priority claims, 'not X but Y', dash chains, rhetorical questions, routine closers; sentence-length median, CV and share over 35 words; opener types and adjacent repeats; first-person research actions; share of sentences with a number; no score, no targets, not a detector), word_count (abstract, main-text prose, tables, appendices, references and declarations counted apart), gate_report (the author's own gate definitions only; missing evidence is NOT RUN, never PASS; unknown gate ids are refused), profile_check (reads a private paper profile kept outside the repository: sources, gates, formal core, interpretation ceiling, fixed corrections, target journal), decision_draft, decision_record (the author's decision is recorded only with an approved request) and decision_list. It never edits a manuscript, decides a scientific question, or submits, uploads or sends anything.",
  inputSchema: {
    action: z.enum(["protocol", "registers", "voice_scan", "word_count", "gate_report", "profile_check", "decision_draft", "decision_record", "decision_list"]),
    paper_code: z.string().max(61).optional().describe("Short code of the paper, used in file names and the decision store"),
    text: z.string().min(1).max(4000000).optional(), path: z.string().optional().describe("Local .docx, .pdf, .txt or .md (read only)"),
    sections: z.array(z.string().max(40)).max(30).optional().describe("voice_scan: limit to these section keys (introduction, literature, methods, results, discussion, conclusion, ...)"),
    extra_banned: z.array(z.string().max(60)).max(200).optional().describe("voice_scan: additional words the author has banned"),
    out_dir: z.string().optional().describe("registers: folder in which a new dated subfolder is created"),
    profile_path: z.string().optional().describe("profile_check: private JSON profile outside the repository"),
    gates: z.array(z.object({ id: z.string().max(40), criterion: z.string().max(4000).optional(), source: z.string().max(500).optional() })).max(100).optional().describe("gate_report: the author's exact gate definitions (or omit and give profile_path)"),
    results: z.array(z.object({ id: z.string().max(40), test: z.string().max(4000).optional(), evidence: z.string().max(20000).optional(), outcome: z.string().max(20).optional(), blocker: z.string().max(2000).optional(), note: z.string().max(2000).optional() })).max(100).optional(),
    decision: z.object({ decision_id: z.string().max(60), question: z.string().max(4000), current_position: z.string().max(8000), evidence: z.string().max(20000), analysis: z.string().max(20000), options: z.array(option).min(2).max(8), recommendation: z.object({ option: z.string().max(4), reason: z.string().max(8000).optional() }), risk_if_adopted: z.string().max(8000), risk_if_rejected: z.string().max(8000) }).optional(),
    decision_id: z.string().max(60).optional(), choice: z.string().max(4).optional(), scope: z.string().max(4000).optional(),
    approval_request_id: z.string().max(80).optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  async handler(a) {
    try {
      switch (a.action) {
        case "protocol": return R.protocol({ paper_code: a.paper_code || "PAPER" });
        case "registers": if (!a.out_dir || !a.paper_code) return { error: "registers needs out_dir and paper_code.", code: "E_INPUT" }; return R.writeRegisters(allowedDir(a.out_dir), a.paper_code);
        case "voice_scan": case "word_count": {
          if (!a.text && !a.path) return { error: "Give text or path.", code: "E_INPUT" };
          const doc = await R.loadDoc({ text: a.text, path: a.path ? allowedFile(a.path) : null });
          return a.action === "voice_scan" ? R.voiceScan(doc, { sections: a.sections, extra_banned: a.extra_banned || [] }) : R.wordCounts(doc);
        }
        case "gate_report": { let defs = a.gates; if (!defs && a.profile_path) defs = R.profileCheck(allowedFile(a.profile_path)).profile.gates; return R.gateReport(defs || [], a.results || []); }
        case "profile_check": if (!a.profile_path) return { error: "profile_check needs profile_path.", code: "E_INPUT" }; return R.profileCheck(allowedFile(a.profile_path));
        case "decision_draft": if (!a.paper_code || !a.decision) return { error: "decision_draft needs paper_code and decision.", code: "E_INPUT" }; return R.decisionDraft(a.paper_code, a.decision);
        case "decision_record": if (!a.paper_code || !a.decision_id || !a.choice) return { error: "decision_record needs paper_code, decision_id and choice.", code: "E_INPUT" }; return R.decisionRecord(a.paper_code, a.decision_id, a.choice, a.scope, a.approval_request_id);
        case "decision_list": if (!a.paper_code) return { error: "decision_list needs paper_code.", code: "E_INPUT" }; return R.decisionList(a.paper_code);
      }
    } catch (e) { return { error: String(e.message || e), code: e.code || "E_RECON" }; }
  },
};
