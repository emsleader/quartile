// Privacy scan before a commit (PRV-03). Blocks staged additions that contain the owner's private identifiers
// (names, e-mail addresses, ORCID, company names) outside the files where the software's own credits belong,
// and any real-looking e-mail address or ORCID in tests and fixtures.
// The identifiers themselves are never stored in the repository: list them, one per line, in
// .git/info/privacy-identifiers or $QUARTILE_HOME/privacy-identifiers.txt.
// Usage: node scripts/privacy-scan.js            (staged changes; used by .githooks/pre-commit)
//        node scripts/privacy-scan.js --all      (every tracked file)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const root = git("rev-parse", "--show-toplevel").trim();
const allow = fs.existsSync(path.join(root, ".privacy-allow")) ? fs.readFileSync(path.join(root, ".privacy-allow"), "utf8").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#")) : [];
const glob = g => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*") + "$");
const allowed = f => allow.some(g => glob(g).test(f));
const idFiles = [path.join(root, ".git", "info", "privacy-identifiers"), path.join(process.env.QUARTILE_HOME || path.join(os.homedir(), ".quartile"), "privacy-identifiers.txt")];
const ids = idFiles.filter(f => fs.existsSync(f)).flatMap(f => fs.readFileSync(f, "utf8").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#")));
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g, ORCID = /\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b/g;
const SAFE_EMAIL = /@(example\.(org|com|net)|users\.noreply\.github\.com|anthropic\.com)$|^noreply@/i, SAFE_ORCID = new Set(["0000-0002-1825-0097", "0000-0000-0000-0000"]);

const all = process.argv.includes("--all");
const added = all
  ? git("ls-files").split("\n").filter(Boolean).filter(f => fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).size < 5e6).map(f => [f, fs.readFileSync(path.join(root, f), "utf8")])
  : (() => { const out = []; let file = null, buf = []; for (const l of git("diff", "--cached", "-U0", "--no-color").split("\n")) { if (l.startsWith("+++ ")) { if (file) out.push([file, buf.join("\n")]); file = l.slice(6); buf = []; } else if (l.startsWith("+") && !l.startsWith("+++")) buf.push(l.slice(1)); } if (file) out.push([file, buf.join("\n")]); return out; })();
const problems = [];
for (const [f, text] of added) {
  if (f === "/dev/null" || /\.(png|jpe?g|gif|pdf|docx|xlsx|zip|mcpb|sqlite|woff2?)$/i.test(f)) continue;
  if (!allowed(f)) for (const id of ids) if (text.toLowerCase().includes(id.toLowerCase())) problems.push(`${f}: private identifier "${id.slice(0, 3)}…"`);
  if (/^(tests|schemas\/examples)\//.test(f) && !allowed(f)) {
    for (const m of text.match(EMAIL) || []) if (!SAFE_EMAIL.test(m)) problems.push(`${f}: e-mail address in a test or fixture (${m.replace(/^(.).*@/, "$1…@")})`);
    for (const m of text.match(ORCID) || []) if (!SAFE_ORCID.has(m)) problems.push(`${f}: ORCID in a test or fixture`);
  }
  if (/\.quartile\/author\/|privacy-identifiers/.test(f)) problems.push(`${f}: a private Quartile file must not be committed`);
}
if (problems.length) { console.error("Privacy scan blocked the commit:\n  " + [...new Set(problems)].join("\n  ") + "\nMove private material outside the repository, or (for the software's own credits) add the file to .privacy-allow."); process.exit(1); }
console.log(`Privacy scan: ${added.length} file(s) checked, ${ids.length} private identifier(s) configured, nothing found.`);
