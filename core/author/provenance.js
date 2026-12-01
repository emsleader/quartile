// Authorship provenance: a dated record of who did what to a document, stage by stage, with a SHA-256 of each
// version. It supports a truthful disclosure statement; it does not write one and does not hide any stage.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { home } from "../store/db.js";

export const ACTORS = ["author", "co_author", "supervisor", "language_editor", "translator", "ai_assisted", "quartile_check", "reviewer"];
const ID = /^[a-z0-9][a-z0-9-]{1,80}$/;
const file = doc => { if (!ID.test(doc || "")) throw new Error("document_id: lowercase letters, digits and hyphens."); return path.join(home(), "author", "_provenance", doc + ".jsonl"); };
const sha = b => crypto.createHash("sha256").update(b).digest("hex");

import S from "./store.js";
export function record(document_id, { actor, action, path: p, text, note, revision_id, date }) {
  S.guard(); if (!ACTORS.includes(actor)) throw new Error("actor: " + ACTORS.join(", "));
  if (!String(action || "").trim()) throw new Error("Describe the action (for example 'first draft', 'language editing of Sections 2-4').");
  const digest = p ? (fs.existsSync(p) ? sha(fs.readFileSync(p)) : (() => { throw new Error("File not found: " + p); })()) : text != null ? sha(String(text)) : null;
  const e = { at: new Date().toISOString(), date: date || new Date().toISOString().slice(0, 10), actor, action: action.trim(), sha256: digest, file: p ? path.basename(p) : null, note: note || null, revision_id: revision_id || null };
  fs.mkdirSync(path.dirname(file(document_id)), { recursive: true }); fs.appendFileSync(file(document_id), JSON.stringify(e) + "\n"); return e;
}
export function report(document_id) {
  S.guard();
  const f = file(document_id); if (!fs.existsSync(f)) throw new Error("No provenance record for " + document_id);
  const stages = fs.readFileSync(f, "utf8").trim().split("\n").map(JSON.parse);
  const by = {}; stages.forEach(s => by[s.actor] = (by[s.actor] || 0) + 1);
  return { document_id, stages, by_actor: by, ai_assisted_stages: stages.filter(s => s.actor === "ai_assisted").map(s => ({ date: s.date, action: s.action })),
    note: "This record lists every stage as it was logged. Use it to write the disclosure your journal requires; Quartile does not write or soften that statement." };
}
export default { record, report, ACTORS };
