// Phase A: authentication binding, cross-author denial, path containment, permissions, locks, versions, deletion,
// external processing register, schema migration. Requirements: PRV-01…07, STO-01, MCP-02. Tests T12, T13, T14, T19, T20.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
const home = fs.mkdtempSync(path.join(os.tmpdir(), "qa-found-")); process.env.QUARTILE_HOME = home;
const A = (await import("../../core/author/auth.js")).default;
const S = (await import("../../core/author/store.js")).default;
const tool = async n => (await import(`../../tools/${n}.js`)).default;
const imp = await tool("author_profile_import"), ld = await tool("author_profile_load"), up = await tool("author_profile_update"), ctl = await tool("author_profile_control");

// nothing bound yet
assert.equal((await ld.handler({})).code, "E_NO_PROFILE");
// T14: create binds the account; updates make new versions
assert.equal((await imp.handler({ author_id: "synth-author", import_markdown: "## 7. Vocabulary\n\n### 7.2 Words to avoid\n\n*delve, pivotal*.\n" })).profile_version, 1);
await up.handler({ reason: "r1", changes: { add: [{ field: "protected_terms", value: "usable activation" }] } });
await up.handler({ reason: "r2", changes: { add: [{ field: "protected_terms", value: "route awareness" }] } });
assert.deepEqual(S.versions("synth-author"), [1, 2, 3]);
assert.equal(JSON.parse(fs.readFileSync(path.join(home, "author/synth-author/v0001.json"))).entries.length, S.load(undefined, 1).entries.length, "old version file untouched");

// T13: cross-author access and a second author on the same account
assert.equal((await ld.handler({ author_id: "other-author" })).code, "E_CROSS_AUTHOR");
assert.equal((await up.handler({ action: "create", author_id: "other-author" })).code, "E_CROSS_AUTHOR");
assert.throws(() => S.load("../synth-author"), e => !!e.code);
assert.throws(() => A.contain(path.join(home, "author"), "..", "x"), e => e.code === "E_PATH");
assert.throws(() => S.overrides(undefined, "../../etc"), e => e.code === "E_SCHEMA");
// PRV-05: import only from allowed folders, never through a symlink out of them
process.env.QUARTILE_IMPORT_DIRS = path.join(home, "inbox"); fs.mkdirSync(path.join(home, "inbox"));
assert.equal((await imp.handler({ author_id: "synth-author", import_path: "/etc/passwd" })).code, "E_PATH");
fs.symlinkSync("/etc/hostname", path.join(home, "inbox", "link.md"));
assert.equal((await imp.handler({ author_id: "synth-author", import_path: path.join(home, "inbox", "link.md") })).code, "E_PATH");

// T12: unauthenticated HTTP and hosted server
process.env.QUARTILE_AUTHOR_TOKENS = "synth-author:" + "t".repeat(32);
await A.withIdentity({ transport: "http", author_id: null }, async () => assert.equal((await ld.handler({})).code, "E_AUTH_REQUIRED"));
await A.withIdentity(A.identityFromHeader("Bearer " + "t".repeat(32)), async () => assert.equal((await ld.handler({})).author_id, "synth-author"));
assert.equal(A.identityFromHeader("Bearer wrong-token-wrong-token-wrong"), null);
await A.withIdentity(A.identityFromHeader("Bearer " + "t".repeat(32)), async () => assert.equal((await ld.handler({ author_id: "other-author" })).code, "E_CROSS_AUTHOR"));
process.env.RENDER = "1"; assert.equal((await ld.handler({})).code, "E_AUTH_REQUIRED"); delete process.env.RENDER;
assert.throws(() => A.tokenMap("synth-author:short"), e => e.code === "E_CONFIG");

// PRV-02: permissions and locks
const st = f => fs.statSync(path.join(home, "author/synth-author", f)).mode & 0o777;
assert.equal(st("v0001.json"), 0o600); assert.equal(fs.statSync(path.join(home, "author/synth-author")).mode & 0o777, 0o700);
fs.writeFileSync(path.join(home, "author/synth-author/.lock"), "999999");
assert.throws(() => S.update(undefined, { add: [{ field: "protected_terms", value: "x term" }] }, "locked"), e => e.code === "E_LOCKED");
const old = new Date(Date.now() - 60000); fs.utimesSync(path.join(home, "author/synth-author/.lock"), old, old);
assert.equal(S.update(undefined, { add: [{ field: "protected_terms", value: "x term" }] }, "stale lock cleared").profile.profile_version, 4);
// concurrency: two processes update at once; both versions are written, none lost
const child = code => new Promise(res => { const p = spawn(process.execPath, ["--input-type=module", "-e", code], { env: { ...process.env } }); p.on("close", res); });
const code = n => `const S=(await import(${JSON.stringify(new URL("../../core/author/store.js", import.meta.url).href)})).default; for (let i=0;i<5;i++) S.update(undefined,{add:[{field:"protected_terms",value:"term ${n}-"+i}]},"concurrent ${n}");`;
await Promise.all([child(code("a")), child(code("b"))]);
assert.equal(S.versions("synth-author").length, 14, "10 concurrent versions written");
assert.equal(S.load().entries.filter(e => /^term [ab]-/.test(e.value)).length, 10, "no update lost");

// malformed JSON in a version file
fs.writeFileSync(path.join(home, "author/synth-author/v0001.json"), "{not json");
assert.throws(() => S.load(undefined, 1), e => e.code === "E_SCHEMA");

// migration of a version-1 file (0.23.0 draft)
const v1 = { author_id: "synth-author", version: 99, created: "x", reason: "v1", parent_version: null, entries: [{ id: "e-1", field: "editorial_rules", value: "Avoid delve.", source: "s", date: "2026-12-01", verification_status: "provisional", scope: {}, confidence: "low", private: true, disabled: true }], baselines: {}, calibration: null };
const m = S.check(S.migrate(v1)); assert.equal(m.entries[0].confidence, 0.2); assert.equal(m.entries[0].privacy_class, "private"); assert.equal(m.entries[0].enabled, false); assert.equal(m.profile_version, 99);

// T20: external processing off by default; enabled per destination and logged
assert.equal(S.externalAllowed(undefined, "languagetool"), false);
await ctl.handler({ action: "authorise_external", destination: "languagetool", purpose: "grammar check" });
assert.equal(S.externalAllowed(undefined, "languagetool"), true); assert.equal(S.externalAllowed(undefined, "crossref"), false);
assert.ok(S.history("synth-author").some(h => /enabled external processing: languagetool/.test(h.reason)));
await ctl.handler({ action: "revoke_external", destination: "languagetool" }); assert.equal(S.externalAllowed(undefined, "languagetool"), false);

// T19: deletion preview, then confirm; everything of the author is removed
fs.mkdirSync(path.join(home, "author/synth-author/revisions"), { recursive: true }); fs.writeFileSync(path.join(home, "author/synth-author/revisions/rev-x.json"), "{}");
fs.mkdirSync(path.join(home, "author/synth-author/provenance"), { recursive: true }); fs.writeFileSync(path.join(home, "author/synth-author/provenance/doc.jsonl"), "{}\n");
const pv = await ctl.handler({ action: "delete_preview" });
assert.equal(pv.removes.revisions, 1); assert.equal(pv.removes.provenance_records, 1); assert.match(pv.retention, /cannot be restored/);
assert.equal((await ctl.handler({ action: "delete", confirm: "x" })).code, "E_CONFIRM");
const del = await ctl.handler({ action: "delete", confirm: "synth-author" });
assert.equal(del.deleted, "synth-author"); assert.ok(!fs.existsSync(path.join(home, "author/synth-author")));
assert.equal((await ld.handler({})).code, "E_NO_PROFILE", "binding removed with the profile");

// real HTTP server: the token decides the author (identity reaches the tool through the request)
await imp.handler({ author_id: "synth-author", import_markdown: "## 9. Evidence and integrity rules\n\n1.  Every claim has a citation.\n" });
const port = 18000 + Math.floor(Math.random() * 1000);
const srv = spawn(process.execPath, [new URL("../../mcp/server.js", import.meta.url).pathname, "--http"], { env: { ...process.env, PORT: String(port), QUARTILE_FETCH_BANK: "0" }, stdio: ["ignore", "ignore", "pipe"] });
await new Promise(res => srv.stderr.on("data", d => /Quartile MCP on/.test(String(d)) && res()));
const call = async auth => { const r = await fetch(`http://localhost:${port}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(auth ? { authorization: auth } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "author_profile_load", arguments: {} } }) }); const t = await r.text(); const j = JSON.parse(t.includes("data:") ? t.split("data:").pop() : t); return JSON.parse(j.result.content[0].text); };
assert.equal((await call(null)).code, "E_AUTH_REQUIRED", "no token: refused");
assert.equal((await call("Bearer " + "t".repeat(32))).author_id, "synth-author", "mapped token: the bound author");
srv.kill();
console.log("author foundations: ok");
