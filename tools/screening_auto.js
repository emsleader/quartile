import { z } from "zod";
import { wsLib, WRITE } from "./_library.js";
import W from "../core/library/workspace.js";
import { needApproval } from "../core/governance/gatekeep.js";
import { deliverToken } from "../core/library/screening_guard.js";

export default {
  name: "screening_auto",
  title: "Screening workspace: rule-based suggestions (auto-selection)",
  description: "run: applies the project's protocol rules to every record and stores one suggestion per record (exclude with a code, include, or maybe = needs full text) with the matched terms as evidence and a relevance score for ordering. Objective rules (retracted, conference paper, working paper/preprint, editorial, not English) are checked first; judgement rules (population/service SME, Gate 1 dependence, Gate 2 materiality, financing concept) are conservative: a record that cannot be judged from the abstract is 'maybe', never 'exclude'. list: suggestions with evidence. apply_objective: preview of the objective-rule exclusions; with confirm: true it creates an approval request bound to exactly those items and codes, and records them as decisions of the named reviewer only after the author approves (author_approve or the terminal; call again with approval_request_id), with the rule in the note and audit log. Judgement suggestions are never turned into decisions.",
  inputSchema: {
    action: z.enum(["run", "list", "apply_objective"]), review: z.string().min(1).max(200), stage: z.enum(["title_abstract", "full_text"]).default("title_abstract"),
    suggestion: z.enum(["include", "exclude", "maybe"]).optional(), rule: z.string().max(60).optional(), rules: z.array(z.string().max(60)).optional(),
    reviewer: z.string().max(100).optional(), confirm: z.boolean().optional(), approval_request_id: z.string().max(40).optional().describe("Author-approved request (the first call creates it)"), limit: z.number().int().min(1).max(5000).optional(),
  },
  annotations: { ...WRITE, destructiveHint: true },
  async handler(a) {
    const L = await wsLib();
    if (a.action === "run") return W.runSuggestions(L, a.review, { stage: a.stage });
    if (a.action === "list") return W.listSuggestions(L, a.review, { stage: a.stage, suggestion: a.suggestion, rule: a.rule, limit: a.limit });
    if (!a.confirm) return W.applyObjective(L, { review: a.review, reviewer: a.reviewer, stage: a.stage, rules: a.rules, confirm: false });
    // recording the exclusions is the author's decision, bound to exactly these items and codes
    const items = W.objectiveTodo(L, { review: a.review, reviewer: a.reviewer, stage: a.stage, rules: a.rules });
    const g = needApproval("screening_objective_exclusions", { review: a.review, reviewer: a.reviewer, stage: a.stage, items }, `Record ${items.length} objective-rule exclusion(s) in ${a.review} as decisions of ${a.reviewer}`, a.approval_request_id); if (g.needs_approval) return g;
    return { ...W.applyObjective(L, { review: a.review, reviewer: a.reviewer, stage: a.stage, rules: a.rules, confirm: true }), approval: g.approval };
  },
};
