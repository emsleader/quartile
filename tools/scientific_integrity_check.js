import { z } from "zod";
import { err } from "./_author.js";
import I from "../core/author/integrity.js";
export default {
  name: "scientific_integrity_check",
  title: "Scientific integrity check of a revision or translation",
  description: "Blocking check of a revised passage against its original: numbers and units, dates, equations, citations (author, year and order), named entities, protected terms, negation, hedges, claim strength (for example 'is associated with' becoming 'causes'), 'we' kept in co-authored text and private details; builds on verify_rewrite. Returns accept, keep_original or proposal (new claim, example or citation for the author to approve). With source_text instead of original, checks that a translation from Persian or Turkish notes keeps the order of the argument.",
  inputSchema: { original: z.string().max(200000).optional(), revised: z.string().max(200000).optional(), source_text: z.string().max(200000).optional(), translation: z.string().max(200000).optional(), protected_terms: z.array(z.string().max(120)).max(200).optional(), coauthored: z.boolean().default(false) },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async handler(a) {
    try {
      if (a.source_text && a.translation) return { kind: "translation_order", ...I.translationOrder(a.source_text, a.translation) };
      if (a.original == null || a.revised == null) return { error: "Give original and revised, or source_text and translation." };
      return { kind: "scientific_integrity", ...I.check(a.original, a.revised, { protected_terms: a.protected_terms || [], coauthored: a.coauthored }) };
    } catch (e) { return err(e); }
  },
};
