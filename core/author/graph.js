// Scientific knowledge graph per manuscript (D12). Nodes and typed edges are built from the KnowledgeMap and from
// explicit textual relations only; semantic similarity never creates an edge. Every node and edge has provenance,
// source location, confidence and verification status. Versioned per paper in the author's folder (one manuscript's
// graph never mixes with another's), with JSON and JSON-LD export.
// Storage note: the shared SQLite library database is not author-scoped, so the graph is kept as versioned JSON in
// the author's folder, where deletion (PRV-06) removes it exactly.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import S from "./store.js";
import { QError } from "./auth.js";

export const NODE_TYPES = ["research_question", "claim", "evidence", "reference", "construct", "variable", "equation", "hypothesis", "assumption", "result", "limitation", "author_decision"];
export const RELATIONS = ["SUPPORTS", "CONTRADICTS", "DEPENDS_ON", "DEFINES", "MEASURES", "DERIVED_FROM", "LIMITED_BY", "CITES", "TESTS", "SUPERSEDES"];
const hid = (...a) => crypto.createHash("sha1").update(a.join("|")).digest("hex").slice(0, 12);
const CLASS_TO_NODE = { FACT: "claim", OBSERVATION: "result", ASSOCIATION: "claim", ASSUMPTION: "assumption", HYPOTHESIS: "hypothesis", PROPOSITION: "hypothesis", THEORETICAL_INTERPRETATION: "claim", CAUSAL_CLAIM: "claim", LIMITATION: "limitation", RECOMMENDATION: "claim", DEFINITION: "construct" };

export function build(map, { decisions = [] } = {}) {
  const nodes = new Map(), edges = new Map();
  const node = (type, label, item, extra = {}) => { const id = "n-" + hid(type, label); if (!nodes.has(id)) nodes.set(id, { id, type, label, source_location: item?.source_location || null, provenance: item ? `${item.origin} (${map.paper_id || "paper"})` : "derived from citation text", confidence: item?.confidence ?? 0.5, verification_status: item?.review_status || "unreviewed", ...extra }); return id; };
  const edge = (from, rel, to, item, basis) => { if (!RELATIONS.includes(rel)) throw new Error(rel); const id = "e-" + hid(from, rel, to); if (!edges.has(id)) edges.set(id, { id, from, relation: rel, to, basis, source_location: item?.source_location || null, provenance: "explicit in text", confidence: item?.confidence ?? 0.5, verification_status: item?.review_status || "unreviewed" }); };
  if (map.paper?.research_question) node("research_question", map.paper.research_question, null, { provenance: "paper-level extraction" });
  const hyps = {};
  for (const it of map.items) {
    const n = node(CLASS_TO_NODE[it.class] || "claim", it.original_text, it, { class: it.class });
    for (const c of it.citations) edge(n, "CITES", node("reference", c, it), it, "citation in the passage");
    for (const eq of it.equations) edge(node("equation", eq, it), "DERIVED_FROM", n, it, "equation stated in the passage");
    for (const num of it.numbers.filter(x => x.unit !== "year" && x.bound_variable)) edge(n, "MEASURES", node("variable", num.bound_variable.split(" | ").pop(), it), it, `value ${num.value}${num.unit ? " " + num.unit : ""}`);
    const def = it.class === "DEFINITION" && it.original_text.match(/^(?:An?|The)?\s*([\p{L} -]{3,40}?)(?:—|\s+(?:is|are) defined as|\s+refers? to|\s+denotes?)/u); if (def) edge(n, "DEFINES", node("construct", def[1].trim().toLowerCase(), it), it, "definition wording");
    const hp = it.original_text.match(/^\s*\(?([HP]\d+[a-z]?)\)?[:.]/); if (hp && ["HYPOTHESIS", "PROPOSITION"].includes(it.class)) hyps[hp[1].toUpperCase()] = n;
  }
  for (const it of map.items) {
    const n = "n-" + hid(CLASS_TO_NODE[it.class] || "claim", it.original_text);
    for (const m of it.original_text.matchAll(/\b(support(s|ed)?|test(s|ed)?|contradict(s|ed)?|(is|was) not supported)\b[^.]{0,20}\b([HP]\d+[a-z]?)\b|\b([HP]\d+[a-z]?)\b[^.]{0,30}\b(is|was) (not supported|rejected|supported)\b/gi)) {
      const h = (m[6] || m[7]).toUpperCase(), target = hyps[h]; if (!target || target === n) continue;
      const neg = /not supported|rejected|contradict/i.test(m[0]); edge(n, /test/i.test(m[0]) ? "TESTS" : neg ? "CONTRADICTS" : "SUPPORTS", target, it, `explicit wording "${m[0].trim()}"`);
    }
    if (it.class === "LIMITATION") for (const other of map.items.filter(o => o !== it && o.source_location.paragraph === it.source_location.paragraph && o.class !== "LIMITATION")) edge("n-" + hid(CLASS_TO_NODE[other.class] || "claim", other.original_text), "LIMITED_BY", n, it, "limitation stated in the same paragraph");
    if (/\b(under the assumption|assuming|given the assumption)\b/i.test(it.original_text)) for (const a of map.items.filter(o => o.class === "ASSUMPTION" && o.source_location.paragraph === it.source_location.paragraph)) edge(n, "DEPENDS_ON", "n-" + hid("assumption", a.original_text), it, "explicit dependence on an assumption");
  }
  for (const d of decisions) node("author_decision", d.value, null, { provenance: d.source || "author decision", verification_status: d.verification_status || "confirmed" });
  return { schema_version: 1, paper_id: map.paper_id, built_from: { knowledge_map_version: map.version || null, text_sha256: map.text_sha256 }, nodes: [...nodes.values()], edges: [...edges.values()], rule: "Edges come only from explicit wording in the text or the approved KnowledgeMap; semantic similarity never creates an edge." };
}
const gdir = paper => { if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(paper || "")) throw new QError("E_SCHEMA", "paper_id"); return path.join(S.authorDir(), "graph", paper); };
export function save(g, reason = "built") {
  const d = gdir(g.paper_id), vs = fs.existsSync(d) ? fs.readdirSync(d).filter(f => /^v\d{4}\.json$/.test(f)).length : 0;
  const prev = vs ? JSON.parse(fs.readFileSync(path.join(d, `v${String(vs).padStart(4, "0")}.json`), "utf8")) : null;
  const rec = { ...g, version: vs + 1, previous_version: prev ? prev.version : null, reason, saved: new Date().toISOString(),
    changes: prev ? { nodes_added: g.nodes.filter(n => !prev.nodes.some(p => p.id === n.id)).length, nodes_removed: prev.nodes.filter(p => !g.nodes.some(n => n.id === p.id)).length, edges_added: g.edges.filter(e => !prev.edges.some(p => p.id === e.id)).length, edges_removed: prev.edges.filter(p => !g.edges.some(e => e.id === p.id)).length } : null };
  S.writeJson(path.join(d, `v${String(vs + 1).padStart(4, "0")}.json`), rec); return rec;
}
export function load(paper, version) { const d = gdir(paper); if (!fs.existsSync(d)) throw new QError("E_NOT_FOUND", "No graph for " + paper); const vs = fs.readdirSync(d).filter(f => /^v\d{4}\.json$/.test(f)).sort(); return JSON.parse(fs.readFileSync(path.join(d, version ? `v${String(version).padStart(4, "0")}.json` : vs[vs.length - 1]), "utf8")); }
export function toJsonLd(g) {
  return { "@context": { "@vocab": "https://github.com/emsleader/quartile/schemas/graph#", id: "@id", type: "@type" }, "@id": `urn:quartile:paper:${g.paper_id}:v${g.version || 0}`,
    "@graph": [...g.nodes.map(n => ({ "@id": "urn:quartile:" + n.id, "@type": n.type, label: n.label, verification_status: n.verification_status, confidence: n.confidence })), ...g.edges.map(e => ({ "@id": "urn:quartile:" + e.id, "@type": "Relation", relation: e.relation, from: { "@id": "urn:quartile:" + e.from }, to: { "@id": "urn:quartile:" + e.to }, basis: e.basis, verification_status: e.verification_status }))] };
}
export default { build, save, load, toJsonLd, NODE_TYPES, RELATIONS };
