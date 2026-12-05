// Opt-in house style (house_style): every rule flags its positive files and spares its negative files,
// and the house rules stay out of the default rulebook.
import assert from "node:assert/strict";
import fs from "node:fs";
import { runRules } from "../../core/rules/engine.js";
import { loadRules } from "../../core/rules/loader.js";
import { parseText } from "../../core/text/parse.js";
const H = (await import("../../core/style/house.js")).default;
const tool = (await import("../../tools/house_style.js")).default;
const rules = H.rulesFor(); let n = 0;
assert.equal(rules.length, 10);
for (const r of rules) {
  assert.ok(r.tests.positive.length && r.tests.negative.length >= 2, r.id + " needs tests");
  for (const f of r.tests.positive) { assert.ok(runRules(parseText(fs.readFileSync(f, "utf8")), [r]).some(x => x.rule === r.id), `${r.id} should flag ${f}`); n++; }
  for (const f of r.tests.negative) { assert.ok(!runRules(parseText(fs.readFileSync(f, "utf8")), [r]).some(x => x.rule === r.id), `${r.id} must NOT flag ${f}`); n++; }
}
assert.ok(!loadRules().some(r => r.id.startsWith("HSE-")), "house rules are opt-in");
const g = await tool.handler({ action: "guide" });
assert.equal(g.profiles[0].id, "alavi-editor"); assert.equal(g.profiles[0].profile.mean_sentence_words, 25);
const r = await tool.handler({ text: "Title\n\nAbstract\nHowever, we analyzed 7 studies — and they prove a crucial point. The evidence base is recent; three of the 167 records were duplicates (Cowling and Liu, 2022)." });
for (const id of ["HSE-CONN-01", "HSE-BRIT-01", "HSE-NUM-02", "HSE-DASH-01", "HSE-VERB-01", "HSE-WORD-01", "HSE-CITE-01"]) assert.ok(r.counts[id] >= 1, id);
assert.ok(r.measures.mean_sentence_words > 0 && r.measures.semicolons_per_1000_words > 0);
assert.match((await tool.handler({ profile: "nope", text: "x" })).error, /No house style/);
console.log(`phase15 house style: ${rules.length} rules, ${n} test files ok`);
