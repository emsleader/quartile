// STO-05: author.yaml is read only; its affiliations and interests become private, provisional biography entries.
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const h = fs.mkdtempSync(path.join(os.tmpdir(), "qa-ay-")); process.env.QUARTILE_HOME = h;
const yml = path.join(h, "author.yaml"); fs.copyFileSync(path.join(root, "tests/fixtures/author.example.yaml"), yml); const before = fs.readFileSync(yml, "utf8");
const t = (await import("../../tools/author_profile_import.js")).default, S = (await import("../../core/author/store.js")).default, C = (await import("../../core/author/context.js")).default;
const r = await t.handler({ author_id: "alex-example", from_author_yaml: true });
assert.equal(r.entries, 3); assert.match(r.note, /read only/);
const p = S.load("alex-example");
assert.ok(p.entries.every(e => e.field === "confirmed_biography" && e.privacy_class === "private" && e.verification_status === "provisional"));
assert.ok(p.entries.some(e => /Managing Director, Kestrel Motion Systems Ltd/.test(e.value)));
assert.equal(fs.readFileSync(yml, "utf8"), before, "author.yaml unchanged");
const ctx = C.select({ task: "revise", genre: "academic", language: "en" }); assert.ok(!JSON.stringify(ctx.effective_rules).includes("Kestrel"), "private entries stay out of manuscript work");
fs.rmSync(yml); assert.equal((await t.handler({ author_id: "alex-example", from_author_yaml: true })).code, "E_NOT_FOUND");
console.log("author.yaml migration: ok");
