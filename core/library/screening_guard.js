// Who may decide in the screening workspace, through the tools (the reviewer web page is the human channel and
// authenticates every call with the reviewer's own token):
//   - a screening decision needs the deciding reviewer's token (never just a name);
//   - adding, removing or reconfiguring reviewers and the protocol, unblinding, consensus decisions and confirming
//     objective-rule exclusions need the author's approval (one-time code or terminal), bound to exactly what changes;
//   - reviewer tokens are written to a private file on the machine running Quartile, not returned in tool output,
//     so an assistant that sets up a project does not hold reviewers' tokens. On the hosted server there is no
//     private channel to the owner; the token is returned once and the limitation is stated.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
export function deliverToken(review, reviewer, token, { base } = {}) {
  const link = `${(base || process.env.QUARTILE_PUBLIC_URL || "http://localhost:8790").replace(/\/$/, "")}/screen/?t=${token}`;
  if (process.env.QUARTILE_TRANSPORT === "http") return { token, link, delivered: "tool output (hosted server: no private channel)", warning: "On the hosted server the token is returned to whoever made this call. Pass it to the reviewer yourself and do not leave it with an assistant." };
  const dir = path.join(process.env.QUARTILE_HOME || path.join(os.homedir(), ".quartile"), "screening-links", review.replace(/[^\w.-]/g, "_"));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, reviewer.replace(/[^\w.-]/g, "_") + ".txt");
  fs.writeFileSync(file, `Reviewer: ${reviewer}\nReview: ${review}\nLink: ${link}\n`, { mode: 0o600 });
  return { delivered: "private file", file, note: "Open this file yourself and send the link to the reviewer. The token is not shown to the tool caller." };
}
export default { deliverToken };
