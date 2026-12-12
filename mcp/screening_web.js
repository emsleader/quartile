// LIB-11 web screen: the browser page reviewers use to screen records, served by the HTTP server.
// Every API call needs the reviewer's personal token (header X-Screening-Token); a token opens only its own review.
// Blind mode is enforced here: other reviewers' decisions are never sent while the project is blind.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openLibrary } from "../core/library/index.js";
import W from "../core/library/workspace.js";

const PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "app", "screening.html");

export function mountScreening(app, express, { base = "/screen" } = {}) {
  const r = express.Router();
  r.use(express.json({ limit: "200kb" }));
  const lib = async () => W.ensureWorkspace(await openLibrary());
  const who = async (req, res) => {
    const L = await lib(); const me = W.authenticate(L, req.get("x-screening-token"));
    if (!me) { res.status(401).json({ error: "Invalid or missing reviewer token." }); return null; }
    return { L, me };
  };
  const wrap = fn => async (req, res) => { try { const ctx = await who(req, res); if (ctx) res.json(await fn(ctx, req)); } catch (e) { res.status(400).json({ error: e.message }); } };

  r.get("/", (_, res) => res.type("html").send(fs.readFileSync(PAGE, "utf8")));
  r.get("/api/me", wrap(({ L, me }) => { const p = W.getProject(L, me.review); return { ...me, project: { title: p.title, protocol: p.protocol, blind: !!p.blind, codes: p.codes, order: p.order } }; }));
  r.get("/api/progress", wrap(({ L, me }, q) => W.progress(L, me.review, { stage: q.query.stage })));
  r.get("/api/queue", wrap(({ L, me }, q) => W.queue(L, me.review, { reviewer: me.reviewer, stage: q.query.stage, sample: q.query.sample || undefined, only: q.query.only || "todo", order: me.show_suggestions && q.query.order === "score" ? "score" : "default", limit: Math.min(+q.query.limit || 50, 500), offset: +q.query.offset || 0 })));
  r.get("/api/item/:id", wrap(({ L, me }, q) => W.itemView(L, me.review, q.params.id, { reviewer: me.reviewer, stage: q.query.stage, show_suggestions: me.show_suggestions })));
  r.post("/api/decide", wrap(({ L, me }, q) => W.decide(L, { review: me.review, reviewer: me.reviewer, item_id: q.body.item_id, stage: q.body.stage, decision: q.body.decision, code: q.body.code || null, note: q.body.note || null, source: "web" })));
  r.get("/api/conflicts", wrap(({ L, me }, q) => { if (!["owner", "adjudicator"].includes(me.role)) throw new Error("Only the owner or adjudicator sees conflicts."); return W.conflicts(L, me.review, { stage: q.query.stage, sample: q.query.sample || undefined }); }));
  r.post("/api/resolve", wrap(({ L, me }, q) => { if (!["owner", "adjudicator"].includes(me.role)) throw new Error("Only the owner or adjudicator resolves conflicts."); return W.resolve(L, { review: me.review, item_id: q.body.item_id, stage: q.body.stage, decision: q.body.decision, code: q.body.code || null, note: q.body.note, resolved_by: me.reviewer }); }));
  app.get(base, (req, res, next) => req.path === base && !req.originalUrl.endsWith("/") ? res.redirect(base + "/") : next());
  app.use(base, r);
  return base;
}

export default { mountScreening };
