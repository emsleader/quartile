import { z } from "zod";
import { wsLib, WRITE } from "./_library.js";
import W from "../core/library/workspace.js";
export default {
  name: "screening_decide",
  title: "Screening workspace: view a record and record a decision",
  description: "view: one record as a reviewer sees it (title, authors, venue, abstract, keywords, DOI link, include/exclude term highlights, the reviewer's own earlier decision; rule suggestion only if this reviewer may see suggestions; other reviewers' decisions only after unblinding). decide: records include, exclude or maybe for the reviewer whose own token is given (a name is not enough); an exclusion needs exactly one code from the project's protocol codes; warns when an objective rule points to an earlier step in the protocol order; every change goes to the audit log. Decisions are always made by a named human reviewer.",
  inputSchema: {
    action: z.enum(["view", "decide"]), review: z.string().min(1).max(200), item_id: z.string().max(40), reviewer: z.string().max(100).optional().describe("For view"), token: z.string().max(200).optional().describe("The deciding reviewer's own token (required to decide)"),
    stage: z.enum(["title_abstract", "full_text"]).default("title_abstract"), decision: z.enum(["include", "exclude", "maybe"]).optional(), code: z.string().max(10).optional(), note: z.string().max(2000).optional(),
  },
  annotations: WRITE,
  async handler(a) {
    const L = await wsLib();
    if (a.action === "view") { const who = L.h.get("SELECT show_suggestions FROM screening_reviewers WHERE review = ? AND reviewer = ?", [a.review, a.reviewer]); return W.itemView(L, a.review, a.item_id, { reviewer: a.reviewer, stage: a.stage, show_suggestions: !!who?.show_suggestions }); }
    // a decision belongs to the reviewer whose token is given; a name alone is not enough
    const me = W.authenticate(L, a.token);
    if (!me || me.review !== a.review) return { error: "Recording a decision needs the reviewer's own token for this review. Reviewers normally decide on the screening page.", code: "E_REVIEWER_TOKEN" };
    return W.decide(L, { review: a.review, item_id: a.item_id, stage: a.stage, reviewer: me.reviewer, decision: a.decision, code: a.code || null, note: a.note || null });
  },
};
