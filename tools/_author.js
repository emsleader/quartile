// Shared helpers for the author-identity tools (files starting with "_" are not tools).
import { z } from "zod";
export const err = e => ({ error: e.message, ...(e.code ? { code: e.code } : { code: "E_INTERNAL" }) });
export const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const WR = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
export const DESTR = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false };
export const entry = z.object({ entry_id: z.string().max(80).optional(), field: z.string().max(40), title: z.string().max(200).optional(), value: z.string().max(4000), check: z.record(z.string(), z.string()).optional(), source: z.string().max(300).optional(), verification_status: z.enum(["confirmed", "instructed", "observed", "provisional"]).optional(), scope: z.record(z.string(), z.string()).optional(), confidence: z.number().min(0).max(1).optional(), confidence_method: z.string().max(200).optional(), privacy_class: z.enum(["public", "private"]).optional(), author_stated: z.boolean().optional() });
export const AUTH_NOTE = "Works only for the authenticated author (local install, or HTTP with a token mapped to the author); a different author_id is refused.";
