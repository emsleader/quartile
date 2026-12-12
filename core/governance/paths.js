import fs from "node:fs";
import os from "node:os";
import path from "node:path";
export function home() { const d = path.join(process.env.QUARTILE_HOME || path.join(os.homedir(), ".quartile"), "governance"); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); return d; }
export function mdir(id) { if (!/^[a-z0-9][a-z0-9._-]{1,60}$/i.test(id || "")) throw Object.assign(new Error("manuscript_id: 2-61 letters, digits, dot, dash or underscore"), { code: "E_INPUT" }); const d = path.join(home(), "manuscripts", id); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); return d; }
