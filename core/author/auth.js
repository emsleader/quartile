// Authenticated author context (PRV-04, PRV-05, MCP-02). A caller-supplied author_id is never authentication.
//
// - Local stdio install: the operating-system account that runs Quartile is the author. The first profile created
//   on this account binds the account to that author (settings.json records the OS user); afterwards only that
//   author's data can be reached.
// - HTTP: identity tools work only when the request carried a bearer token that is mapped to one author
//   (QUARTILE_AUTHOR_TOKENS="author-id:token,..."; tokens of 24+ characters). mcp/server.js runs each request
//   inside withIdentity(). Without a mapped token, or on the hosted server, the tools return E_AUTH_REQUIRED.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { home } from "../store/db.js";

export class QError extends Error { constructor(code, message) { super(message); this.code = code; } }
const als = new AsyncLocalStorage();
export const withIdentity = (identity, fn) => als.run(identity, fn);
const ID = /^[a-z0-9][a-z0-9-]{1,60}$/;

/** Parse QUARTILE_AUTHOR_TOKENS into a map sha256(token) → author_id. */
export function tokenMap(env = process.env.QUARTILE_AUTHOR_TOKENS) {
  const m = new Map();
  for (const pair of String(env || "").split(",").map(s => s.trim()).filter(Boolean)) {
    const i = pair.indexOf(":"); const id = pair.slice(0, i), tok = pair.slice(i + 1);
    if (!ID.test(id) || tok.length < 24) throw new QError("E_CONFIG", "QUARTILE_AUTHOR_TOKENS: each entry is author-id:token with a token of at least 24 characters.");
    m.set(crypto.createHash("sha256").update(tok).digest("hex"), id);
  }
  return m;
}
/** Identity for an HTTP request from its Authorization header (or null). */
export function identityFromHeader(header) {
  const tok = String(header || "").replace(/^Bearer\s+/i, ""); if (!tok) return null;
  const id = tokenMap().get(crypto.createHash("sha256").update(tok).digest("hex"));
  return id ? { transport: "http", author_id: id } : null;
}

const settingsFile = () => path.join(home(), "author", "settings.json");
export function readSettings() { try { return JSON.parse(fs.readFileSync(settingsFile(), "utf8")); } catch { return {}; } }
export function writeSettings(s) {
  const d = path.dirname(settingsFile()); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); try { fs.chmodSync(d, 0o700); } catch { /* not supported */ }
  const t = settingsFile() + ".tmp"; fs.writeFileSync(t, JSON.stringify(s, null, 1), { mode: 0o600 }); fs.renameSync(t, settingsFile());
}
const osUser = () => { try { return os.userInfo().username; } catch { return process.env.USER || "unknown"; } };

/** The authenticated author for this call, or null when none is bound yet (local only). Throws when not allowed. */
export function current({ allowUnbound = false } = {}) {
  const ctx = als.getStore();
  if (ctx?.transport === "http") { if (!ctx.author_id) throw new QError("E_AUTH_REQUIRED", "This request is not authenticated for an author profile. Send a bearer token mapped to your author (QUARTILE_AUTHOR_TOKENS)."); return ctx.author_id; }
  if (process.env.RENDER || process.env.QUARTILE_TRANSPORT === "http") throw new QError("E_AUTH_REQUIRED", "Author profiles are kept only on your own computer or behind a token mapped to you. This server is shared, so profile tools are switched off here. Use the Claude Desktop bundle or a local server.");
  const s = readSettings();
  if (s.bound_author) {
    if (s.os_user && s.os_user !== osUser()) throw new QError("E_AUTH_REQUIRED", `The profiles in this Quartile folder belong to another account (${s.os_user}).`);
    return s.bound_author;
  }
  if (allowUnbound) return null;
  throw new QError("E_NO_PROFILE", "No author profile is bound to this computer yet. Create one with author_profile_import or author_profile_update (action create).");
}
/** Bind this local account to an author (first profile only). */
export function bindLocal(author_id) {
  const ctx = als.getStore(); if (ctx?.transport === "http") { if (ctx.author_id !== author_id) throw new QError("E_CROSS_AUTHOR", "The token is mapped to another author."); return author_id; }
  const cur = current({ allowUnbound: true });
  if (cur && cur !== author_id) throw new QError("E_CROSS_AUTHOR", `This computer is bound to author ${cur}; another author's profile cannot be created or opened here.`);
  if (!cur) writeSettings({ ...readSettings(), bound_author: author_id, os_user: osUser(), bound_at: new Date().toISOString() });
  return author_id;
}
/** Resolve the author for a call: the bound author; a different caller-supplied id is refused. */
export function resolve(requested) {
  const bound = current();
  if (requested && requested !== bound) throw new QError("E_CROSS_AUTHOR", `Access to author ${requested} is not allowed: this session is authenticated as ${bound}.`);
  return bound;
}
/** Contain a path inside a base folder (PRV-05). */
export function contain(base, ...parts) {
  const b = path.resolve(base), p = path.resolve(b, ...parts);
  if (p !== b && !p.startsWith(b + path.sep)) throw new QError("E_PATH", "Path outside the allowed folder.");
  return p;
}
/** Files the author may import from: QUARTILE_IMPORT_DIRS (path-separated) or the home folder; never through symlinks out of them. */
export function allowedFile(p) {
  const real = fs.realpathSync(path.resolve(p));
  const dirs = (process.env.QUARTILE_IMPORT_DIRS || os.homedir() + path.delimiter + os.tmpdir()).split(path.delimiter).filter(Boolean).map(d => { try { return fs.realpathSync(d); } catch { return path.resolve(d); } });
  if (!dirs.some(d => real === d || real.startsWith(d + path.sep))) throw new QError("E_PATH", "Files can be read only from your allowed folders (QUARTILE_IMPORT_DIRS).");
  if (!fs.statSync(real).isFile()) throw new QError("E_PATH", "Not a file.");
  return real;
}
/** An output folder inside the allowed folders (it may not exist yet). */
export function allowedDir(p) {
  let probe = path.resolve(p); while (!fs.existsSync(probe)) probe = path.dirname(probe);
  const real = path.join(fs.realpathSync(probe), path.relative(probe, path.resolve(p)));
  const dirs = (process.env.QUARTILE_IMPORT_DIRS || os.homedir() + path.delimiter + os.tmpdir()).split(path.delimiter).filter(Boolean).map(d => { try { return fs.realpathSync(d); } catch { return path.resolve(d); } });
  if (!dirs.some(d => real === d || real.startsWith(d + path.sep))) throw new QError("E_PATH", "Files can be written only inside your allowed folders (QUARTILE_IMPORT_DIRS).");
  return real;
}
export default { QError, withIdentity, identityFromHeader, tokenMap, current, bindLocal, resolve, contain, allowedFile, allowedDir, readSettings, writeSettings };
