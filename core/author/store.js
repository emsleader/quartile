// Persistent Author Identity Store (Module 1; STO-01…05, PRV-01…07). Versioned AuthorProfile (schema v2) in
// $QUARTILE_HOME/author/<author_id>/ : v0001.json …, active.json, overrides/<paper_id>.json, changes.log.jsonl,
// revisions/, provenance/, calibration/. Every change makes a new version; nothing is overwritten.
// Files are 0600 and folders 0700; writes are atomic and serialised by a lock file. Only the authenticated author's
// folder can be reached (auth.js). Version-1 files (0.23.0 draft) are migrated on load without data loss.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import Ajv2020 from "ajv/dist/2020.js";
import { home } from "../store/db.js";
import A, { QError } from "./auth.js";

const SCHEMA = JSON.parse(fs.readFileSync(new URL("../../schemas/author_profile.schema.json", import.meta.url), "utf8"));
const validate = new Ajv2020({ allErrors: true }).compile(SCHEMA);
const ID = /^[a-z0-9][a-z0-9-]{1,60}$/, PAPER = /^[a-z0-9][a-z0-9-]{1,60}$/;
export const FIELDS = SCHEMA.$defs.entry.properties.field.enum;
export const STATUSES = ["confirmed", "instructed", "observed", "provisional"];
const LEVEL = { high: 0.8, medium: 0.5, low: 0.2 };
// never infer sensitive characteristics (NG-03, STO-02)
const SENSITIVE = /\b(diagnos\w*|disorder|ADHD|autis\w*|dyslexi\w*|depress\w*|anxiety|bipolar|illness|disabilit\w*|religio\w*|muslim|christian|jewish|shia|sunni|atheis\w*|political (views?|beliefs?|party|leaning)|left-wing|right-wing|sexual orientation|gay|lesbian|bisexual|transgender|ethnicity|race\b)/i;

export const guard = () => A.current({ allowUnbound: true }); // throws E_AUTH_REQUIRED on hosted or unauthenticated HTTP
const root = () => path.join(home(), "author");
/** Folder of an author; only the authenticated author's folder (or, at creation, the one being bound). */
function dir(id, { creating = false } = {}) {
  if (!ID.test(id || "")) throw new QError("E_SCHEMA", "author_id: lowercase letters, digits and hyphens.");
  if (!creating) A.resolve(id);
  return A.contain(root(), id);
}
const vfile = (id, v) => path.join(dir(id), `v${String(v).padStart(4, "0")}.json`);
const now = () => new Date().toISOString(), today = () => now().slice(0, 10);
function mkdirPrivate(d) { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); try { fs.chmodSync(d, 0o700); } catch { /* not supported */ } }
export function writeJson(p, o) { mkdirPrivate(path.dirname(p)); const t = p + "." + process.pid + ".tmp"; fs.writeFileSync(t, JSON.stringify(o, null, 1), { mode: 0o600 }); fs.renameSync(t, p); try { fs.chmodSync(p, 0o600); } catch { /* */ } }
export function appendLine(p, o) { mkdirPrivate(path.dirname(p)); fs.appendFileSync(p, JSON.stringify(o) + "\n", { mode: 0o600 }); try { fs.chmodSync(p, 0o600); } catch { /* */ } }
const readJson = p => JSON.parse(fs.readFileSync(p, "utf8"));

/** Exclusive lock for one author's folder (PRV-02). Stale locks (older than 30 s) are removed. */
export function withLock(id, fn, { creating = false } = {}) {
  const d = dir(id, { creating }); mkdirPrivate(d); const lock = path.join(d, ".lock"), until = Date.now() + 5000;
  for (;;) {
    try { const fd = fs.openSync(lock, "wx", 0o600); fs.writeSync(fd, String(process.pid)); fs.closeSync(fd); break; }
    catch (e) {
      if (e.code !== "EEXIST") throw e;
      try { if (Date.now() - fs.statSync(lock).mtimeMs > 30000) { fs.unlinkSync(lock); continue; } } catch { continue; }
      if (Date.now() > until) throw new QError("E_LOCKED", "The profile is being changed by another process; try again.");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try { return fn(); } finally { try { fs.unlinkSync(lock); } catch { /* */ } }
}
const logLine = (id, o) => appendLine(path.join(dir(id), "changes.log.jsonl"), { at: now(), ...o });
const entryId = e => "e-" + crypto.createHash("sha1").update(e.field + "|" + e.value + "|" + JSON.stringify(e.scope || {})).digest("hex").slice(0, 10);

export function check(profile) {
  if (!validate(profile)) throw new QError("E_SCHEMA", "Profile does not match schemas/author_profile.schema.json: " + validate.errors.map(e => `${e.instancePath} ${e.message}`).join("; "));
  return profile;
}
/** Version-1 → version-2 migration (field names of the 0.23.0 draft). */
export function migrate(p) {
  if (p.schema_version === 2) return p;
  const entries = (p.entries || []).map(e => {
    const { id, private: priv, disabled, confidence, ...rest } = e;
    return { ...rest, entry_id: id, confidence: typeof confidence === "number" ? confidence : LEVEL[confidence] ?? 0.5, confidence_method: typeof confidence === "number" ? "given" : "migrated from label '" + (confidence || "medium") + "'", privacy_class: priv ? "private" : "public", enabled: !disabled };
  });
  const { version, calibration, disabled, ...rest } = p;
  return { ...rest, schema_version: 2, profile_version: version, entries, enabled: !disabled, calibration_metadata: calibration ?? null, privacy_preferences: {}, authorised_processing: [], paper_specific_overrides: [] };
}

export const exists = id => { try { return fs.existsSync(path.join(dir(id), "active.json")); } catch (e) { if (e.code === "E_NO_PROFILE") return false; throw e; } };
export function versions(id) { const d = dir(id); if (!fs.existsSync(d)) return []; return fs.readdirSync(d).filter(f => /^v\d{4}\.json$/.test(f)).map(f => +f.slice(1, 5)).sort((a, b) => a - b); }
export function activeVersion(id) { return exists(id) ? readJson(path.join(dir(id), "active.json")).version : null; }

/** Normalise a new or edited entry. Status is provisional unless the author confirmed it (STO-02). */
export function makeEntry(e, { source = "author_profile_update", confirmed_by_author = false } = {}) {
  if (!FIELDS.includes(e.field)) throw new QError("E_SCHEMA", "Unknown field: " + e.field + ". Fields: " + FIELDS.join(", "));
  let status = e.verification_status || "provisional";
  if (status === "confirmed" && !confirmed_by_author) status = "provisional";
  const conf = typeof e.confidence === "number" ? Math.max(0, Math.min(1, e.confidence)) : LEVEL[e.confidence] ?? (status === "provisional" ? 0.2 : 0.5);
  const out = { field: e.field, value: String(e.value || "").trim(), source: e.source || source, date: e.date || today(), verification_status: status, scope: e.scope || {}, confidence: conf, confidence_method: e.confidence_method || (typeof e.confidence === "number" ? "given" : e.confidence ? `label '${e.confidence}'` : "default for status"), privacy_class: e.privacy_class || (e.private || e.field === "confirmed_biography" ? "private" : "public"), enabled: e.enabled ?? !e.disabled };
  if (e.title) out.title = e.title; if (e.check) out.check = e.check; if (e.evidence) out.evidence = e.evidence;
  if (SENSITIVE.test(out.value)) {
    if (out.verification_status === "observed" || (out.verification_status === "provisional" && !e.author_stated)) throw new QError("E_SENSITIVE", "Refused: the entry describes a sensitive characteristic (health, religion, politics, sexuality, ethnicity or similar). Quartile never infers these. If you state it yourself, add author_stated: true; it is then kept out of every workflow (sensitive_excluded).");
    out.privacy_class = "sensitive_excluded";
  }
  out.entry_id = e.entry_id || e.id || entryId(out);
  return out;
}
const dedupe = es => { const seen = new Set(); return es.filter(e => (seen.has(e.entry_id) ? false : seen.add(e.entry_id))); };

export function create(id, { entries = [], reason = "created", confirmed_by_author = false } = {}) {
  guard(); A.bindLocal(id);
  return withLock(id, () => {
    if (fs.existsSync(path.join(dir(id, { creating: true }), "active.json"))) throw new QError("E_EXISTS", "A profile already exists for " + id + ".");
    const p = check({ author_id: id, schema_version: 2, profile_version: 1, created: now(), reason, parent_version: null, enabled: true, entries: dedupe(entries.map(e => makeEntry(e, { confirmed_by_author }))), proposals: [], baselines: {}, calibration_metadata: null, privacy_preferences: {}, authorised_processing: [], paper_specific_overrides: [] });
    writeJson(vfile(id, 1), p); writeJson(path.join(dir(id), "active.json"), { version: 1 }); logLine(id, { version: 1, reason, action: "create" }); return p;
  }, { creating: true });
}

export function load(id, version) {
  id = A.resolve(id);
  if (!exists(id)) throw new QError("E_NO_PROFILE", "No profile for " + id + ".");
  const v = version || activeVersion(id); if (!fs.existsSync(vfile(id, v))) throw new QError("E_NOT_FOUND", `Version ${v} not found. Versions: ${versions(id).join(", ")}.`);
  let raw; try { raw = readJson(vfile(id, v)); } catch { throw new QError("E_SCHEMA", `Version ${v} is not valid JSON.`); }
  return check(migrate(raw));
}

function commit(id, next, cur, reason, done) {
  const v = Math.max(...versions(id)) + 1;
  Object.assign(next, { profile_version: v, created: now(), reason, parent_version: cur.profile_version }); check(next);
  writeJson(vfile(id, v), next); writeJson(path.join(dir(id), "active.json"), { version: v }); logLine(id, { version: v, from: cur.profile_version, reason, changes: done });
  return next;
}

/** changes: { add, edit: [{ entry_id, ... }], disable, enable, delete, approve, baselines, calibration_metadata, enabled, proposals } */
export function update(id, changes = {}, reason, { confirmed_by_author = false } = {}) {
  id = A.resolve(id); if (!String(reason || "").trim()) throw new QError("E_SCHEMA", "Give a reason for the change.");
  return withLock(id, () => {
    const cur = load(id), next = structuredClone(cur), by = new Map(next.entries.map(e => [e.entry_id, e])), done = [];
    const get = x => { const e = by.get(x); if (!e) throw new QError("E_NOT_FOUND", "No entry " + x); return e; };
    for (const e of changes.add || []) { const n = makeEntry(e, { confirmed_by_author }); if (!by.has(n.entry_id)) { next.entries.push(n); by.set(n.entry_id, n); done.push({ add: n.entry_id }); } }
    for (const e of changes.edit || []) {
      const old = get(e.entry_id || e.id), changedValue = e.value && e.value !== old.value;
      const n = makeEntry({ ...old, ...e, entry_id: old.entry_id, date: today(), verification_status: e.verification_status || (changedValue ? "provisional" : old.verification_status) }, { confirmed_by_author });
      Object.keys(old).forEach(k => delete old[k]); Object.assign(old, n); done.push({ edit: n.entry_id, status: n.verification_status });
    }
    for (const x of changes.approve || []) { if (!confirmed_by_author) throw new QError("E_APPROVAL_REQUIRED", "Approving an entry needs confirmed_by_author: true from the author."); const e = get(x); e.verification_status = "confirmed"; e.confidence = Math.max(e.confidence, 0.9); e.confidence_method = "confirmed by the author " + today(); done.push({ approve: x }); }
    for (const x of changes.disable || []) { get(x).enabled = false; done.push({ disable: x }); }
    for (const x of changes.enable || []) { get(x).enabled = true; done.push({ enable: x }); }
    for (const x of changes.delete || []) { get(x); next.entries = next.entries.filter(e => e.entry_id !== x); by.delete(x); done.push({ delete: x }); }
    if (changes.proposals) { next.proposals = changes.proposals; done.push({ proposals: changes.proposals.length }); }
    if (changes.baselines) { next.baselines = changes.baselines; done.push({ baselines: Object.keys(changes.baselines) }); }
    if ("calibration_metadata" in changes) { next.calibration_metadata = changes.calibration_metadata; done.push({ calibration_metadata: true }); }
    if ("enabled" in changes) { next.enabled = !!changes.enabled; done.push({ profile_enabled: next.enabled }); }
    if (changes.authorised_processing) { next.authorised_processing = changes.authorised_processing; done.push({ authorised_processing: changes.authorised_processing.map(a => a.destination) }); }
    if (changes.paper_specific_overrides) { next.paper_specific_overrides = changes.paper_specific_overrides; done.push({ overrides: changes.paper_specific_overrides }); }
    if (!done.length) throw new QError("E_SCHEMA", "Nothing to change.");
    return { profile: commit(id, next, cur, reason, done), changes: done };
  });
}

/** Restore an earlier version as a new version (history kept). */
export function rollback(id, version, reason = "rollback") {
  id = A.resolve(id);
  return withLock(id, () => { const old = load(id, version), cur = load(id); return commit(id, structuredClone(old), cur, `${reason} (restores version ${version})`, [{ rollback_to: version }]); });
}
export function history(id) { id = A.resolve(id); const p = path.join(dir(id), "changes.log.jsonl"); return fs.existsSync(p) ? fs.readFileSync(p, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse) : []; }
export function exportProfile(id, version, format = "json") {
  const p = load(id, version);
  if (format !== "markdown") return { profile: p, history: history(p.author_id), versions: versions(p.author_id) };
  const lines = [`# Author profile: ${p.author_id} (version ${p.profile_version})`, "", `Exported ${now()}. Statuses: confirmed, instructed, observed, provisional.`, ""];
  for (const f of FIELDS) { const es = p.entries.filter(e => e.field === f); if (!es.length) continue; lines.push(`## ${f}`, ""); for (const e of es) lines.push(`- ${e.value} *(${e.verification_status}; confidence ${e.confidence}; ${e.privacy_class}${e.enabled ? "" : "; disabled"}; source: ${e.source})*`); lines.push(""); }
  return { markdown: lines.join("\n"), profile_version: p.profile_version };
}

/** What deletion removes, shown before confirmation (PRV-06). */
export function deletionPreview(id) {
  id = A.resolve(id); const d = dir(id), count = sub => { const p = path.join(d, sub); return fs.existsSync(p) ? fs.readdirSync(p).length : 0; };
  return { author_id: id, removes: { profile_versions: versions(id).length, paper_overrides: count("overrides"), revisions: count("revisions"), provenance_records: count("provenance"), calibration_records: count("calibration"), style_observations: count("style"), change_log: fs.existsSync(path.join(d, "changes.log.jsonl")) },
    retention: "Everything in the author's folder is deleted at once and cannot be restored by Quartile. Files you exported or manuscripts saved elsewhere are not touched.", confirm_with: id };
}
export function remove(id, confirm) {
  id = A.resolve(id); if (confirm !== id) throw new QError("E_CONFIRM", `To delete every record of ${id}, call delete again with confirm set to the author_id, after reading the preview.`);
  const preview = deletionPreview(id); fs.rmSync(dir(id), { recursive: true, force: true });
  const s = A.readSettings(); if (s.bound_author === id) { delete s.bound_author; delete s.os_user; A.writeSettings(s); }
  return { deleted: id, removed: preview.removes };
}
export function setEnabled(id, enabled) { return update(id, { enabled }, enabled ? "profile switched on by the author" : "profile switched off by the author").profile; }

// External processing register (PRV-07): off by default, per destination, logged.
export function externalAllowed(id, destination) { try { return load(id).authorised_processing.some(a => a.destination === destination); } catch { return false; } }
export function authoriseExternal(id, destination, purpose, enable = true) {
  const p = load(id); const list = p.authorised_processing.filter(a => a.destination !== destination);
  if (enable) list.push({ destination, purpose: purpose || "", enabled_at: now() });
  return update(id, { authorised_processing: list }, `${enable ? "enabled" : "disabled"} external processing: ${destination}`).profile;
}

// Paper-specific overrides: stored apart, never written into the permanent entries (PRC-02).
const ofile = (id, paper) => { if (!PAPER.test(paper || "")) throw new QError("E_SCHEMA", "paper_id: lowercase letters, digits and hyphens."); return A.contain(dir(id), "overrides", paper + ".json"); };
export function setOverrides(id, paper_id, entries, reason) {
  id = A.resolve(id); load(id);
  const list = entries.map(e => ({ ...makeEntry({ ...e, source: e.source || "paper override: " + paper_id }), override_for: paper_id }));
  withLock(id, () => { writeJson(ofile(id, paper_id), { paper_id, reason: reason || null, updated: now(), entries: list }); logLine(id, { action: "override", paper_id, entries: list.length }); });
  return list;
}
export function overrides(id, paper_id) { if (!paper_id) return []; const p = ofile(A.resolve(id), paper_id); return fs.existsSync(p) ? readJson(p).entries : []; }

export const resolveId = requested => A.resolve(requested);
export const authorDir = id => dir(A.resolve(id));
export const defaultAuthor = () => A.readSettings().bound_author || null;
export default { FIELDS, STATUSES, guard, create, load, update, rollback, history, exportProfile, deletionPreview, remove, setEnabled, externalAllowed, authoriseExternal, setOverrides, overrides, resolveId, versions, activeVersion, exists, makeEntry, check, migrate, authorDir, defaultAuthor, withLock, writeJson, appendLine };
