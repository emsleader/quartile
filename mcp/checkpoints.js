import fs from "node:fs";
import path from "node:path";
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";

export function atomic(file, data) {
  const temp = file + "." + randomUUID() + ".part";
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(temp, data, { flush: true, mode: 0o600 });
    fs.renameSync(temp, file);
  } finally { fs.rmSync(temp, { force: true }); }
}
export function read(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { if (e.code === "ENOENT") return fallback; throw e; }
}
export function isolate(file, root, timeout = 90000) {
  return new Promise((resolve, reject) => {
    const child = fork(new URL("./corpus-worker.js", import.meta.url), [file], {
      env: { QUARTILE_CORPUS_DIR: root, PATH: process.env.PATH },
      execArgv: ["--max-old-space-size=160"], stdio: ["ignore","ignore","ignore","ipc"]
    });
    let result, reason;
    const stop = why => { reason ||= why; child.kill("SIGKILL"); };
    const timer = setTimeout(() => stop("Extraction timed out after " + timeout + " ms"), timeout);
    const monitor = setInterval(() => {
      try {
        const rss = fs.readFileSync("/proc/" + child.pid + "/status","utf8").match(/VmRSS:\s+(\d+)/);
        if (rss && +rss[1] > 256*1024) stop("Worker exceeded 256 MiB RSS");
      } catch { /* child exited or /proc unavailable */ }
    }, 100);
    child.on("error", e => { reason ||= e.message; });
    child.on("message", msg => { result = msg; });
    child.once("close", (code, signal) => {
      clearTimeout(timer); clearInterval(monitor);
      if (reason || result?.error || code !== 0 || !result?.m)
        reject(new Error(reason || result?.error || "Worker stopped: " + (signal || code)));
      else resolve(result);
    });
  });
}
