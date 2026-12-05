// Scientific review panel (D13). Extends committee_review to nine simulated roles. Each role reviews the manuscript
// independently: it sees only the manuscript, never another role's findings. Adjudication follows: findings are
// grouped, corroboration across roles is reported, and a single blocker from any role keeps the manuscript from
// "ready" (no majority vote). Conflicts and judgement calls are listed for the owner, who has the final word (D6).
// Simulated reviewers are labelled as such and are never presented as independent human professors; human reviews,
// when supplied, are kept in their own class and are never merged into the simulated counts.
import { committeeReview } from "../../tools/committee_review.js";
import { ROLES as COMMITTEE_ROLES } from "../report/committee.js";
import C from "./consistency.js";
import R from "./redundancy.js";
import { parseFile } from "../text/parse.js";

export const PANEL_ROLES = [
  { id: "eic", name: "Editor-in-chief (simulated)", source: "committee" },
  { id: "methods", name: "Methods reviewer (simulated)", source: "committee" },
  { id: "finance", name: "Finance and statistics reviewer (simulated)", source: "committee" },
  { id: "business", name: "Business-administration reviewer (simulated)", source: "committee" },
  { id: "production", name: "Production editor (simulated)", source: "committee" },
  { id: "ethics", name: "Ethics and data office (simulated)", source: "committee" },
  { id: "writing", name: "Writing-craft reviewer (simulated)", source: "committee" },
  { id: "argument", name: "Argument-consistency reviewer (simulated)", source: "consistency" },
  { id: "redundancy", name: "Redundancy and structure reviewer (simulated)", source: "redundancy" },
];
export const SIMULATED_LABEL = "simulated reviewer: deterministic Quartile role checks, not an independent human reviewer and not a journal decision";
const SEV = { blocker: 0, major: 1, minor: 2, note: 3 };

function sevOf(x) { return SEV[x] != null ? x : x === "high" ? "major" : x === "medium" ? "minor" : "note"; }
const norm = (role, f) => ({ role, rule: f.rule || f.type || f.kind, title: f.title || f.type || f.kind, severity: sevOf(f.severity), message: f.message || f.explanation || f.suggested_action || "", fix: f.fix || f.proposed_minimal_correction || f.suggested_action || null, span: f.span || (f.passages ? { text: f.passages.map(p => p.text).join(" … ") } : null), finding_id: f.finding_id || null });

async function runRole(role, text) {
  if (role.source === "committee") {
    const rep = await committeeReview({ text, roles: [role.id], library: false, feedback: false, writing: role.id === "writing" ? true : false });
    return rep.findings.filter(f => f.role === role.id).map(f => norm(role.id, f));
  }
  if (role.source === "consistency") return C.check(text).findings.map(f => norm(role.id, f));
  return R.detect(text).findings.map(f => norm(role.id, { ...f, severity: f.information_loss_risk === "low" ? "minor" : "note" }));
}

const words = t => new Set((String(t || "").toLowerCase().match(/\p{L}{4,}/gu) || []));
function overlap(a, b) {
  if (!a.span?.text || !b.span?.text) return false;
  if (a.span.start != null && b.span.start != null && a.span.section === b.span.section) return a.span.start < b.span.end && b.span.start < a.span.end;
  const x = words(a.span.text), y = words(b.span.text); if (!x.size || !y.size) return false;
  let s = 0; for (const w of x) if (y.has(w)) s++; return s / Math.min(x.size, y.size) >= 0.6;
}

/** Adjudication: groups, corroboration, conflicts, owner decisions. No voting. */
export function adjudicate(byRole, humanReviews = []) {
  const all = Object.values(byRole).flat(), groups = [];
  for (const f of all.sort((a, b) => SEV[a.severity] - SEV[b.severity])) {
    const g = groups.find(x => x.findings.some(y => overlap(x.findings[0], f) || overlap(y, f)));
    if (g) g.findings.push(f); else groups.push({ findings: [f] });
  }
  const issues = groups.map((g, i) => {
    const roles = [...new Set(g.findings.map(f => f.role))], sev = g.findings.reduce((m, f) => SEV[f.severity] < SEV[m] ? f.severity : m, "note");
    const severities = [...new Set(g.findings.map(f => f.severity))];
    return { issue_id: `I-${String(i + 1).padStart(3, "0")}`, severity: sev, roles, corroborated: roles.length > 1, severity_disagreement: severities.length > 1 ? severities : null, location: g.findings[0].span?.text?.slice(0, 160) || null, findings: g.findings };
  });
  const blockers = issues.filter(i => i.severity === "blocker"), majors = issues.filter(i => i.severity === "major");
  const silent = PANEL_ROLES.filter(r => !byRole[r.id]?.length).map(r => r.id);
  const state = blockers.length ? "not ready" : majors.length ? "revise first" : "ready to submit";
  return {
    state,
    rule: "A single blocker from any role is enough for 'not ready'; a single major issue for 'revise first'. Roles are not counted or outvoted (no majority vote).",
    counts: { issues: issues.length, blockers: blockers.length, majors: majors.length, corroborated: issues.filter(i => i.corroborated).length, single_role: issues.filter(i => !i.corroborated).length },
    issues,
    roles_without_findings: silent,
    owner_decisions: issues.filter(i => i.severity_disagreement || i.findings.some(f => /requires|judgement|author/i.test(f.message || ""))).map(i => ({ issue_id: i.issue_id, question: i.severity_disagreement ? `Roles rate this ${i.severity_disagreement.join(" vs ")}: which applies?` : "Judgement call reserved for the author.", roles: i.roles })),
    human_reviews: humanReviews.map(h => ({ reviewer: h.reviewer, role: h.role || null, kind: "human reviewer (as supplied by the owner)", findings: h.findings || [], notes: h.notes || null })),
    final_authority: "The owner decides every issue (D6). This adjudication orders and groups findings; it does not decide.",
  };
}

export async function panel({ text, path, roles, human_reviews } = {}) {
  if (!text && !path) throw new Error("scientific_review_panel: give `text` or a local `path`");
  const t = text || (await parseFile(path)).paragraphs.map(p => p.text).join("\n\n");
  const use = roles?.length ? PANEL_ROLES.filter(r => roles.includes(r.id)) : PANEL_ROLES;
  const byRole = {}, initial = [];
  // independent initial reviews: each role is run alone, on the manuscript only
  for (const r of use) { const f = await runRole(r, t); byRole[r.id] = f; initial.push({ role: r.id, name: r.name, label: SIMULATED_LABEL, findings: f.length, blockers: f.filter(x => x.severity === "blocker").length, majors: f.filter(x => x.severity === "major").length, report: f }); }
  return { kind: "scientific review panel (simulated)", label: SIMULATED_LABEL, roles_run: use.map(r => r.id), committee_roles: COMMITTEE_ROLES, initial_reviews: initial, adjudication: adjudicate(byRole, human_reviews || []) };
}
export default { panel, adjudicate, PANEL_ROLES, SIMULATED_LABEL };
