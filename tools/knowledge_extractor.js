import { z } from "zod";
import { parseFile } from "../core/text/parse.js";
import A from "../core/author/auth.js";
import { err, RO, WR } from "./_author.js";
const textOf = async a => a.text ?? (a.path ? (await parseFile(A.allowedFile(a.path))).text : null);
import { needApproval } from "../core/governance/gatekeep.js";
import KN from "../core/author/knowledge.js";
export default {
  name: "knowledge_extractor",
  title: "Knowledge Extractor (KnowledgeMap)",
  description: "Builds the KnowledgeMap of a manuscript or passage before any substantive revision: research question, contribution, unit of analysis and population; and every claim with its class (FACT, OBSERVATION, ASSOCIATION, ASSUMPTION, HYPOTHESIS, THEORETICAL_INTERPRETATION, CAUSAL_CLAIM, LIMITATION, RECOMMENDATION, DEFINITION, PROPOSITION), exact source span, citations, numbers bound to the nearest variable, equations, mechanism, assumptions and competing explanations. Extraction is deterministic and cue-based (heuristic); a candidate map from an authorised reviewer is accepted only where every span and citation is found in the text, and stays candidate_interpretation until the author approves. With save (needs an authenticated author) the map is versioned per paper; action approve makes items the protected contract for later revisions.",
  inputSchema: { action: z.enum(["extract", "approve", "load"]).default("extract"), text: z.string().max(3000000).optional(), path: z.string().max(1000).optional(), paper_id: z.string().max(61).optional(), section: z.string().max(40).optional(), candidate_items: z.array(z.record(z.string(), z.any())).max(5000).optional(), save: z.boolean().default(false), item_ids: z.array(z.string()).max(5000).optional(), approve_all: z.boolean().default(false), dispute: z.array(z.string()).max(5000).optional(), approval_request_id: z.string().max(40).optional().describe("Id of the author-approved request (from the first call). Without it the call only creates the request."), version: z.number().int().optional() },
  annotations: WR,
  async handler(a) {
    try {
      if (a.action === "load") return KN.load(a.paper_id, a.version);
      if (a.action === "approve") { const kp = { paper_id: a.paper_id, item_ids: a.item_ids || [], all: !!a.approve_all, dispute: a.dispute || [] }; const g = needApproval("knowledge_map", kp, `Approve KnowledgeMap of ${a.paper_id}: ${kp.all ? "all items" : kp.item_ids.length + " item(s)"}${kp.dispute.length ? ", dispute " + kp.dispute.length : ""}`, a.approval_request_id); if (g.needs_approval) return g; const m = KN.approve(a.paper_id, { item_ids: a.item_ids, all: a.approve_all, dispute: a.dispute || [] }, g.approval.by); return { paper_id: a.paper_id, version: m.version, approved: m.items.filter(i => i.review_status === "author_approved").length, disputed: m.items.filter(i => i.review_status === "disputed").length, record: m.approval.record }; }
      const text = await textOf(a); if (!text) return { error: "Give text or path.", code: "E_SCHEMA" };
      let m = KN.extract(text, { paper_id: a.paper_id || null, section: a.section || null, file: a.path || null });
      if (a.candidate_items?.length) m = KN.mergeCandidate(m, text, a.candidate_items);
      if (a.save) m = KN.save(m, a.candidate_items?.length ? "extracted with candidate items" : "extracted");
      const by = {}; m.items.forEach(i => by[i.class] = (by[i.class] || 0) + 1);
      return { ...m, counts: { items: m.items.length, by_class: by, protected: m.items.filter(i => i.protected).length } };
    } catch (e) { return err(e); }
  },
};
