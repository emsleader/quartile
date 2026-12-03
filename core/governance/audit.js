// audit_log: append-only, hash-chained log of every governance event. Each line carries the SHA-256 of the previous
// line, so a deleted, reordered or edited entry breaks the chain and verify() reports where. The log stores
// identifiers and hashes, not manuscript text.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { home } from "./paths.js";

const file = () => path.join(home(), "audit.log");
const sha = t => crypto.createHash("sha256").update(t).digest("hex");
const GENESIS = "0".repeat(64);
function last() {
  const f = file(); if (!fs.existsSync(f)) return { hash: GENESIS, seq: 0 };
  const lines = fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean); if (!lines.length) return { hash: GENESIS, seq: 0 };
  const l = JSON.parse(lines[lines.length - 1]); return { hash: l.hash, seq: l.seq };
}
export function append(event, data = {}) {
  const prev = last(), entry = { seq: prev.seq + 1, at: new Date().toISOString(), event, ...data, prev: prev.hash };
  entry.hash = sha(JSON.stringify(entry));
  fs.appendFileSync(file(), JSON.stringify(entry) + "\n", { mode: 0o600 });
  return entry;
}
export function read({ manuscript_id, limit = 500 } = {}) {
  const f = file(); if (!fs.existsSync(f)) return [];
  const all = fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l));
  return (manuscript_id ? all.filter(e => e.manuscript_id === manuscript_id) : all).slice(-limit);
}
export function verify() {
  const f = file(); if (!fs.existsSync(f)) return { ok: true, entries: 0 };
  const lines = fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean); let prev = GENESIS;
  for (let i = 0; i < lines.length; i++) {
    let e; try { e = JSON.parse(lines[i]); } catch { return { ok: false, entries: lines.length, broken_at: i + 1, reason: "line is not valid JSON" }; }
    const { hash, ...rest } = e;
    if (e.prev !== prev) return { ok: false, entries: lines.length, broken_at: i + 1, reason: "previous-hash link broken (entry removed, reordered or inserted)" };
    if (sha(JSON.stringify(rest)) !== hash) return { ok: false, entries: lines.length, broken_at: i + 1, reason: "entry content changed after it was written" };
    if (e.seq !== i + 1) return { ok: false, entries: lines.length, broken_at: i + 1, reason: "sequence number out of order" };
    prev = hash;
  }
  return { ok: true, entries: lines.length, head: prev };
}
export default { append, read, verify };
