import { z } from "zod";
import { wsLib, WRITE } from "./_library.js";
import W from "../core/library/workspace.js";
export default {
  name: "screening_auto",
  title: "Screening workspace: rule-based suggestions (auto-selection)",
  description: "run: applies the project's protocol rules to every record and stores one suggestion per record (exclude with a code, include, or maybe = needs full text) with the matched terms as evidence and a relevance score for ordering. Objective rules (retracted, conference paper, working paper/preprint, editorial, not English) are checked first; judgement rules (population/service SME, Gate 1 dependence, Gate 2 materiality, financing concept) are conservative: a record that cannot be judged from the abstract is 'maybe', never 'exclude'. list: suggestions with evidence. apply_objective: records the objective-rule exclusions as decisions of a NAMED human reviewer, preview first and only with confirm: true, with the rule in the note and audit log. Judgement suggestions are never turned into decisions.",
  inputSchema: {
    action: z.enum(["run", "list", "apply_objective"]), review: z.string().min(1).max(200), stage: z.enum(["title_abstract", "full_text"]).default("title_abstract"),
    suggestion: z.enum(["include", "exclude", "maybe"]).optional(), rule: z.string().max(60).optional(), rules: z.array(z.string().max(60)).optional(),
    reviewer: z.string().max(100).optional(), confirm: z.boolean().optional(), limit: z.number().int().min(1).max(5000).optional(),
  },
  annotations: { ...WRITE, destructiveHint: true },
  async handler(a) {
    const L = await wsLib();
    if (a.action === "run") return W.runSuggestions(L, a.review, { stage: a.stage });
    if (a.action === "list") return W.listSuggestions(L, a.review, { stage: a.stage, suggestion: a.suggestion, rule: a.rule, limit: a.limit });
    return W.applyObjective(L, { review: a.review, reviewer: a.reviewer, stage: a.stage, rules: a.rules, confirm: !!a.confirm });
  },
};
