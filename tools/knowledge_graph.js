import { z } from "zod";
import { parseFile } from "../core/text/parse.js";
import A from "../core/author/auth.js";
import { err, RO, WR } from "./_author.js";
const textOf = async a => a.text ?? (a.path ? (await parseFile(A.allowedFile(a.path))).text : null);
import KN from "../core/author/knowledge.js";
import G from "../core/author/graph.js";
export default {
  name: "knowledge_graph",
  title: "Scientific knowledge graph",
  description: "Builds a versioned knowledge graph for one manuscript from its KnowledgeMap: nodes (research question, claims, results, references, constructs, variables, equations, hypotheses, assumptions, limitations, author decisions) and typed edges (SUPPORTS, CONTRADICTS, DEPENDS_ON, DEFINES, MEASURES, DERIVED_FROM, LIMITED_BY, CITES, TESTS, SUPERSEDES), each with provenance, source location, confidence and verification status. Edges come only from explicit wording; semantic similarity never creates a relation. Export as JSON or JSON-LD. Graphs of different manuscripts are kept apart.",
  inputSchema: { action: z.enum(["build", "load", "export"]).default("build"), paper_id: z.string().max(61), text: z.string().max(3000000).optional(), path: z.string().max(1000).optional(), save: z.boolean().default(true), format: z.enum(["json", "jsonld"]).default("json"), version: z.number().int().optional() },
  annotations: WR,
  async handler(a) {
    try {
      if ((a.action || "build") !== "build") { const g = G.load(a.paper_id, a.version); return a.format === "jsonld" ? G.toJsonLd(g) : g; }
      let map; const text = await textOf(a);
      if (text) map = KN.extract(text, { paper_id: a.paper_id }); else map = KN.load(a.paper_id);
      const g = G.build(map); const out = a.save !== false ? G.save(g) : g;
      const by = {}; out.edges.forEach(e => by[e.relation] = (by[e.relation] || 0) + 1);
      return { ...(a.format === "jsonld" ? G.toJsonLd(out) : out), counts: { nodes: out.nodes.length, edges: out.edges.length, by_relation: by } };
    } catch (e) { return err(e); }
  },
};
