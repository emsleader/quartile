#!/usr/bin/env node
// Author approvals from a terminal. Commands:
//   enrol "<author name>"     set up the approval key (shows it once for an authenticator app)
//   list                      pending requests
//   show <request_id>         what a request would approve
//   approve <request_id>      approve (asks you to retype the check code)
//   reject <request_id>       reject
// Runs only in an interactive terminal; the assistant cannot use it through Quartile's tools.
import readline from "node:readline/promises";
import AP from "../core/governance/approval.js";
const [cmd, arg] = process.argv.slice(2);
if (!(process.stdin.isTTY && process.stdout.isTTY)) { console.error("Run this in an interactive terminal."); process.exit(2); }
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
try {
  if (cmd === "enrol") {
    if (AP.enrolled() && (await rl.question("An approval key exists. Replace it? (type REPLACE) ")) !== "REPLACE") process.exit(1);
    const r = AP.enrol({ author_name: arg || (await rl.question("Author name: ")) });
    console.log(`\nAdd this key to your authenticator app (it is shown once):\n  ${r.secret}\n  ${r.otpauth}\n`);
    const code = await rl.question("Type the 6-digit code your app shows now, to confirm: ");
    const c = Math.floor(Date.now() / 30000); console.log([c - 1, c, c + 1].some(k => AP.totp(r.secret, k) === code.trim()) ? "Enrolled." : "The code did not match. Check the app's clock and run enrol again.");
  } else if (cmd === "list") { for (const r of AP.listRequests("pending")) console.log(`${r.request_id}  ${r.kind}  check ${r.check}  ${r.summary}`); }
  else if (cmd === "show") { console.log(JSON.stringify(AP.getRequest(arg), null, 1)); }
  else if (cmd === "approve" || cmd === "reject") {
    const r = AP.getRequest(arg); console.log(`\n${r.request_id} (${r.kind})\n${r.summary}\npayload SHA-256 ${r.payload_sha256}\n`);
    const typed = await rl.question(`Type the check code ${r.check} to ${cmd}: `);
    console.log(AP.decideInTerminal(arg, typed, cmd).record);
  } else console.log("Commands: enrol \"<name>\" | list | show <id> | approve <id> | reject <id>");
} catch (e) { console.error(e.message); process.exitCode = 1; } finally { rl.close(); }
