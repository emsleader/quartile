// Persistent personal author identity: versioned AuthorProfile store (specification: voice profile, Section 26).
// Local only: $QUARTILE_HOME/author/<author_id>/v0001.json ... plus active.json, overrides/<paper_id>.json and a
// change log. Every change makes a new version; nothing is overwritten, so any version can be restored.
// Profiles are never stored on the hosted server (RENDER set): it is public and shared.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import Ajv from "ajv";
import { home } from "../store/db.js";

const SCHEMA = JSON.parse(fs.readFileSync(new URL("../../schemas/author_profile.schema.json", import.meta.url), "utf8"));
const validate = new Ajv({ allErrors: true }).compile(SCHEMA);
const ID = /^[a-z0-9][a-z0-9-]{1,60}$/, PAPER = /^[a-z0-9][a-z0-9-]{1,60}$/;
export const FIELDS = SCHEMA.definitions.entry.properties.field.enum;
const SENSITIVE = /\b(diagnos\w*|disorder|ADHD|autis\w*|dyslexi\w*|depress\w*|anxiety|bipolar|illness|disabilit\w*|religio\w*|muslim|christian|jewish|shia|sunni|atheis\w*|political (views?|beliefs?|party|leaning)|left-wing|right-wing|conservative voter|liberal voter|sexual orientation|gay|lesbian|bisexual|transgender|ethnicity|race\b)/i;
export const STATUSES = ["confirmed", "instructed", "observed", "provisional"];

export function guard() {
  if (process.env.RENDER) throw new Error("Author profiles are kept only on your own computer. This is the hosted Quartile server, which is shared and public, so profile tools are switched off here. Use the Claude Desktop bundle or a local server.");
}
const root = () => path.join(home(), "author");
const dir = id => { if (!ID.test(id || "")) throw new Error("author_id: lowercase letters, digits and hyphens."); return path.join(root(), id); };
const vfile = (id, v) => path.join(dir(id), `v${String(v).padStart(4, "0")}.json`);
const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);
const writeJson = (p, o) => { fs.mkdirSync(path.dirname(p), { recursive: true }); const t = p + ".tmp"; fs.writeFileSync(t, JSON.stringify(o, null, 1)); fs.renameSync(t, p); };
const readJson = p => JSON.parse(fs.readFileSync(p, "utf8"));
const logLine = (id, o) => { fs.mkdirSync(dir(id), { recursive: true }); fs.appendFileSync(path.join(dir(id), "changes.log.jsonl"), JSON.stringify({ at: now(), ...o }) + "\n"); };
const entryId = e => "e-" + crypto.createHash("sha1").update(e.field + "|" + e.value + "|" + JSON.stringify(e.scope || {})).digest("hex").slice(0, 10);

export function check(profile) {
  if (!validate(profile)) throw new Error("Profile does not match schemas/author_profile.schema.json: " + validate.errors.map(e => `${e.instancePath} ${e.message}`).join("; "));
  return profile;
}
export const exists = id => fs.existsSync(path.join(dir(id), "active.json"));
export function versions(id) { if (!fs.existsSync(dir(id))) return []; return fs.readdirSync(dir(id)).filter(f => /^v\d{4}\.json$/.test(f)).map(f => +f.slice(1, 5)).sort((a, b) => a - b); }
export function activeVersion(id) { return exists(id) ? readJson(path.join(dir(id), "active.json")).version : null; }

/** Normalise a new or edited entry. Status is provisional unless the author confirmed it (confirmed_by_author). */
export function makeEntry(e, { source = "author_profile_update", confirmed_by_author = false } = {}) {
  if (!FIELDS.includes(e.field)) throw new Error("Unknown field: " + e.field + ". Fields: " + FIELDS.join(", "));
  let status = e.verification_status || "provisional";
  if (status === "confirmed" && !confirmed_by_author) status = "provisional";
  const out = { field: e.field, value: String(e.value || "").trim(), source: e.source || source, date: e.date || today(), verification_status: status, scope: e.scope || {}, confidence: e.confidence || (status === "provisional" ? "low" : "medium") };
  if (e.title) out.title = e.title; if (e.check) out.check = e.check;
  if (e.private || e.field === "confirmed_biography") out.private = true;
  // never infer sensitive characteristics: an inferred (observed or provisional) entry on health, religion, politics,
  // sexuality, ethnicity or similar is refused; the author may state such a fact himself, and it is then kept private.
  if (SENSITIVE.test(out.value)) {
    if (out.verification_status === "observed" || (out.verification_status === "provisional" && !e.author_stated)) throw new Error("Refused: the entry describes a sensitive characteristic (health, religion, politics, sexuality, ethnicity or similar). Quartile never infers these. If you state it yourself, add author_stated: true; it will be kept private.");
    out.private = true;
  }
  if (e.disabled) out.disabled = true;
  out.id = e.id || entryId(out);
  return out;
}

export function create(id, { entries = [], reason = "created", confirmed_by_author = false } = {}) {
  guard(); if (exists(id)) throw new Error("A profile already exists for " + id + ".");
  const p = check({ author_id: id, version: 1, created: now(), reason, parent_version: null, entries: dedupe(entries.map(e => makeEntry(e, { confirmed_by_author }))), baselines: {}, calibration: null });
  writeJson(vfile(id, 1), p); writeJson(path.join(dir(id), "active.json"), { version: 1 }); logLine(id, { version: 1, reason, action: "create" }); return p;
}
const dedupe = es => { const seen = new Set(); return es.filter(e => (seen.has(e.id) ? false : seen.add(e.id))); };

export function load(id, version) {
  guard(); if (!exists(id)) throw new Error("No profile for " + id + ". Create one with author_profile_update (action create) or import your Markdown profile.");
  const v = version || activeVersion(id); if (!fs.existsSync(vfile(id, v))) throw new Error(`Version ${v} not found. Versions: ${versions(id).join(", ")}.`);
  return readJson(vfile(id, v));
}

/** changes: { add: [entry], edit: [{ id, ...fields }], disable: [id], enable: [id], delete: [id], baselines, calibration }. */
export function update(id, changes = {}, reason, { confirmed_by_author = false } = {}) {
  guard(); if (!String(reason || "").trim()) throw new Error("Give a reason for the change.");
  const cur = load(id), next = structuredClone(cur), by = new Map(next.entries.map(e => [e.id, e])), done = [];
  for (const e of changes.add || []) { const n = makeEntry(e, { confirmed_by_author }); if (!by.has(n.id)) { next.entries.push(n); by.set(n.id, n); done.push({ add: n.id }); } }
  for (const e of changes.edit || []) {
    const old = by.get(e.id); if (!old) throw new Error("No entry " + e.id);
    const n = makeEntry({ ...old, ...e, id: old.id, date: today(), verification_status: e.verification_status || (e.value && e.value !== old.value ? "provisional" : old.verification_status) }, { confirmed_by_author });
    Object.keys(old).forEach(k => delete old[k]); Object.assign(old, n); done.push({ edit: n.id, status: n.verification_status });
  }
  for (const x of changes.disable || []) { const e = by.get(x); if (!e) throw new Error("No entry " + x); e.disabled = true; done.push({ disable: x }); }
  for (const x of changes.enable || []) { const e = by.get(x); if (!e) throw new Error("No entry " + x); delete e.disabled; done.push({ enable: x }); }
  for (const x of changes.delete || []) { if (!by.has(x)) throw new Error("No entry " + x); next.entries = next.entries.filter(e => e.id !== x); by.delete(x); done.push({ delete: x }); }
  if (changes.baselines) { next.baselines = changes.baselines; done.push({ baselines: Object.keys(changes.baselines) }); }
  if ("profile_disabled" in changes) { if (changes.profile_disabled) next.disabled = true; else delete next.disabled; done.push({ profile_disabled: !!changes.profile_disabled }); }
  if ("calibration" in changes) { next.calibration = changes.calibration; done.push({ calibration: true }); }
  if (!done.length) throw new Error("Nothing to change.");
  const v = Math.max(...versions(id)) + 1;
  Object.assign(next, { version: v, created: now(), reason, parent_version: cur.version }); check(next);
  writeJson(vfile(id, v), next); writeJson(path.join(dir(id), "active.json"), { version: v }); logLine(id, { version: v, from: cur.version, reason, changes: done });
  return { profile: next, changes: done };
}

/** Restore an earlier version as a new version (history is kept). */
export function rollback(id, version, reason = "rollback") {
  guard(); const old = load(id, version), v = Math.max(...versions(id)) + 1, from = activeVersion(id);
  const next = { ...structuredClone(old), version: v, created: now(), reason: `${reason} (restores version ${version})`, parent_version: from };
  writeJson(vfile(id, v), check(next)); writeJson(path.join(dir(id), "active.json"), { version: v }); logLine(id, { version: v, from, action: "rollback", restores: version }); return next;
}
export function history(id) { guard(); const p = path.join(dir(id), "changes.log.jsonl"); return fs.existsSync(p) ? fs.readFileSync(p, "utf8").trim().split("\n").map(JSON.parse) : []; }
export function exportProfile(id, version) { const p = load(id, version); return { profile: p, history: history(id), versions: versions(id) }; }
/** Delete the whole profile folder (all versions, overrides, revisions). Needs confirm === author_id. */
export function remove(id, confirm) {
  guard(); if (confirm !== id) throw new Error(`To delete every version of ${id}, repeat the author_id in confirm.`);
  if (!fs.existsSync(dir(id))) throw new Error("No profile for " + id); fs.rmSync(dir(id), { recursive: true, force: true }); return { deleted: id };
}
/** Switch the whole profile off (or on) without deleting it: writing tools then use no profile. */
export function setDisabled(id, disabled) { return update(id, { profile_disabled: !!disabled }, disabled ? "profile switched off by the author" : "profile switched on by the author").profile; }

// Paper-specific overrides: kept apart, never written into the permanent profile.
const ofile = (id, paper) => { if (!PAPER.test(paper || "")) throw new Error("paper_id: lowercase letters, digits and hyphens."); return path.join(dir(id), "overrides", paper + ".json"); };
export function setOverrides(id, paper_id, entries, reason) {
  guard(); load(id); const list = entries.map(e => ({ ...makeEntry({ ...e, source: e.source || "paper override: " + paper_id }), override_for: paper_id }));
  writeJson(ofile(id, paper_id), { paper_id, reason: reason || null, updated: now(), entries: list }); logLine(id, { action: "override", paper_id, entries: list.length }); return list;
}
export function overrides(id, paper_id) { if (!paper_id) return []; const p = ofile(id, paper_id); return fs.existsSync(p) ? readJson(p).entries : []; }

// Default author for this computer, so tools need no author_id.
const settings = () => path.join(root(), "settings.json");
export function setDefault(id) { guard(); load(id); writeJson(settings(), { default_author: id }); return id; }
export function defaultAuthor() { try { return readJson(settings()).default_author || null; } catch { return null; } }
export function resolveId(id) { const r = id || process.env.QUARTILE_AUTHOR || defaultAuthor(); if (!r) throw new Error("No author_id given and no default author set (author_profile_update action set_default, or QUARTILE_AUTHOR)."); return r; }
export const authorDir = dir;

export default { FIELDS, STATUSES, guard, create, load, update, rollback, history, exportProfile, remove, setDisabled, setOverrides, overrides, setDefault, defaultAuthor, resolveId, versions, activeVersion, exists, makeEntry, check, authorDir };
