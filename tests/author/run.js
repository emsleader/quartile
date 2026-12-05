// Runs every author-identity test file (tests/author/*.test.js), each in its own process so QUARTILE_HOME and the
// bound author do not leak between files.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const dir = path.dirname(fileURLToPath(import.meta.url));
const files = fs.readdirSync(dir).filter(f => f.endsWith(".test.js")).sort();
for (const f of files) { const r = spawnSync(process.execPath, [path.join(dir, f)], { stdio: "inherit" }); if (r.status !== 0) { console.error("FAILED: " + f); process.exit(1); } }
console.log(`Author tests: ${files.length} files passed.`);
