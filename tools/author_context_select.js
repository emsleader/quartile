import { z } from "zod";
import { err } from "./_author.js";
import C from "../core/author/context.js";
export default {
  name: "author_context_select",
  title: "Select the author context for a task",
  description: "Call before any writing or editing for the author. Returns only the profile entries that apply to this task, genre, language, section and paper, the paper-specific overrides, the calibrated baseline (if any) and the effective rules after precedence: current explicit instruction > journal rules > scientific integrity rules > paper-specific overrides > permanent profile defaults. Private entries (biography, personal traits) are never returned for manuscript work. Local only.",
  inputSchema: { author_id: z.string().max(61).optional(), task: z.enum(["draft", "revise", "copyedit", "translate", "review", "correspondence", "presentation"]).default("revise"), genre: z.enum(["academic", "business", "correspondence", "spoken"]).default("academic"), language: z.string().max(10).default("en"), section: z.string().max(40).optional(), audience: z.string().max(80).optional(), paper_id: z.string().max(61).optional(), paper_type: z.string().max(40).optional(), instructions: z.array(z.string().max(2000)).max(50).optional(), journal_rules: z.array(z.string().max(2000)).max(100).optional(), include_private: z.boolean().default(false), authorised: z.boolean().default(false) },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async handler(a) { try { return C.select(a); } catch (e) { return err(e); } },
};
