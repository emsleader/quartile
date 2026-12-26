import { z } from "zod";
import { wsLib, WRITE } from "./_library.js";
import W from "../core/library/workspace.js";
import { needApproval } from "../core/governance/gatekeep.js";
import { deliverToken } from "../core/library/screening_guard.js";

export default {
  name: "screening_project",
  title: "Screening workspace: project, reviewers, samples",
  description: "Apache screening workspace for a systematic review, on the Quartile Library. Changing the protocol (configure), adding or removing reviewers and unblinding need the author's approval (first call creates the request; author_approve or the terminal; second call with approval_request_id). Reviewer tokens are written to a private file on the machine running Quartile, not returned to the caller. create: a project for a review (preset slr2 = the registered SLR2 protocol codes V2-V6, R1, L1, P1, S1, S2, F1, E1, D, PV, their order source → language → population → Gate 1 → Gate 2 → concept → evidence, highlight terms and rules) over a library collection. show / configure (codes, order, highlight terms, rules, blind). add_reviewer returns a personal access token once (role owner, reviewer or adjudicator; show_suggestions false keeps rule suggestions hidden from an independent reviewer). remove_reviewer, reviewers, blind / unblind, sample (seeded random sample by n or percent, e.g. calibration 48 records or 10 % verification; same seed = same sample), progress, queue (next records for a reviewer) and audit (log of every change).",
  inputSchema: {
    action: z.enum(["create", "show", "configure", "add_reviewer", "remove_reviewer", "reviewers", "blind", "unblind", "sample", "progress", "queue", "audit"]),
    review: z.string().min(1).max(200), preset: z.string().max(40).optional(), collection: z.string().max(200).optional(), config: z.record(z.any()).optional(),
    reviewer: z.string().max(100).optional(), role: z.enum(["owner", "reviewer", "adjudicator"]).optional(), show_suggestions: z.boolean().optional(),
    name: z.string().max(100).optional(), n: z.number().int().min(1).optional(), percent: z.number().min(0.1).max(100).optional(), seed: z.number().int().optional(),
    from: z.array(z.enum(["include", "exclude", "maybe"])).optional(), overwrite: z.boolean().optional(), approval_request_id: z.string().max(40).optional().describe("Author-approved request (the first call creates it)"),
    stage: z.enum(["title_abstract", "full_text"]).optional(), sample_name: z.string().max(100).optional(), order: z.enum(["default", "score"]).optional(), limit: z.number().int().min(1).max(1000).optional(),
  },
  annotations: WRITE,
  async handler(a) {
    const L = await wsLib(); const r = a.review;
    switch (a.action) {
      case "create": return W.createProject(L, { review: r, preset: a.preset ?? "slr2", collection: a.collection, config: a.config || {}, owner: a.reviewer });
      case "show": { const p = W.getProject(L, r); return { ...p, items: L.idsIn(p.collection).length, reviewers: W.reviewers(L, r) }; }
      case "configure": { const g = needApproval("screening_protocol", { review: r, config: a.config || {} }, `Change the screening protocol of ${r}: ${Object.keys(a.config || {}).join(", ")}`, a.approval_request_id); if (g.needs_approval) return g; return { ...W.configureProject(L, r, a.config || {}), approval: g.approval }; }
      case "add_reviewer": { W.getProject(L, r); const pl = { review: r, reviewer: a.reviewer, role: a.role || "reviewer", show_suggestions: a.show_suggestions ?? null };
        const g = needApproval("screening_reviewer", pl, `Add ${pl.reviewer} as ${pl.role} to ${r}${pl.show_suggestions === false ? " (without rule suggestions)" : ""}`, a.approval_request_id); if (g.needs_approval) return g;
        const { token, ...res } = W.addReviewer(L, { review: r, reviewer: a.reviewer, role: a.role, show_suggestions: a.show_suggestions }); return { ...res, ...deliverToken(r, a.reviewer, token), approval: g.approval }; }
      case "remove_reviewer": { const g = needApproval("screening_reviewer_removal", { review: r, reviewer: a.reviewer }, `Remove reviewer ${a.reviewer} from ${r}`, a.approval_request_id); if (g.needs_approval) return g; return { ...W.removeReviewer(L, { review: r, reviewer: a.reviewer }), approval: g.approval }; }
      case "reviewers": return { review: r, reviewers: W.reviewers(L, r) };
      case "blind": return W.setBlind(L, r, true, a.reviewer);
      case "unblind": { const g = needApproval("screening_unblind", { review: r }, `Unblind ${r}: every reviewer will see the other reviewers’ decisions`, a.approval_request_id); if (g.needs_approval) return g; return { ...W.setBlind(L, r, false, g.approval.by), approval: g.approval }; }
      case "sample": return W.drawSample(L, { review: r, name: a.name, n: a.n, percent: a.percent, seed: a.seed, stage: a.stage, from: a.from, overwrite: a.overwrite });
      case "progress": return W.progress(L, r, { stage: a.stage });
      case "queue": return W.queue(L, r, { reviewer: a.reviewer, stage: a.stage, sample: a.sample_name, order: a.order, limit: a.limit });
      case "audit": return { review: r, log: W.auditLog(L, r, { limit: a.limit || 500 }) };
    }
  },
};
