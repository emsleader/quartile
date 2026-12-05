import { z } from "zod";
import P from "../core/author/panel.js";
import { allowedFile } from "../core/author/auth.js";
import { err, RO } from "./_author.js";
export default {
  name: "scientific_review_panel",
  title: "Scientific review panel (nine simulated roles, then adjudication)",
  description: "Extends committee_review to nine simulated roles: editor-in-chief, methods, finance and statistics, business administration, production, ethics and data, writing craft, argument consistency, and redundancy and structure. Each role reviews the manuscript independently (it never sees another role's findings). Adjudication then groups overlapping findings, marks issues found by more than one role, lists severity disagreements and judgement calls for the owner, and sets the state: one blocker from any role means 'not ready', one major issue means 'revise first' (no majority vote). Every role is labelled a simulated reviewer, never an independent human professor or a journal decision. Human reviews supplied by the owner are kept separate. The owner has the final word. Runs locally.",
  inputSchema: {
    text: z.string().min(1).max(400000).optional().describe("Manuscript text (or give path)"),
    path: z.string().optional().describe("Local .docx, .pdf or .txt file"),
    roles: z.array(z.enum(P.PANEL_ROLES.map(r => r.id))).optional().describe("Run only these roles"),
    human_reviews: z.array(z.object({ reviewer: z.string().max(200), role: z.string().max(100).optional(), findings: z.array(z.any()).max(500).optional(), notes: z.string().max(20000).optional() })).max(20).optional().describe("Reviews by real people, kept apart from the simulated roles"),
  },
  annotations: RO,
  async handler(a) { try { if (a.path) allowedFile(a.path); return await P.panel(a); } catch (e) { return err(e); } },
};
