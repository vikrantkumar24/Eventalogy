/**
 * Tiny cross-process lock file used by automation runs so scheduled and
 * manual runs never overlap. Stale locks (dead PID or too old) are reclaimed.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}

/**
 * @param {string} lockFile
 * @param {{staleMs?: number, pid?: number, host?: string, now?: number}} options
 * @returns {{acquired: boolean, holder: object|null, lockFile: string, reclaimedStale?: boolean,
 *   release: () => void}}
 */
export function acquireRunLock(lockFile, options = {}) {
  const staleMs = Number(options.staleMs ?? 2 * 60 * 60 * 1000);
  const pid = options.pid ?? process.pid;
  const host = options.host ?? os.hostname();
  const now = options.now ?? Date.now();
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });

  const release = () => {
    try {
      const raw = JSON.parse(fs.readFileSync(lockFile, "utf8"));
      if (raw?.pid === pid && raw?.host === host) fs.unlinkSync(lockFile);
    } catch {
      // best effort
    }
  };

  let reclaimedStale = false;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const fd = fs.openSync(lockFile, "wx");
      try {
        fs.writeFileSync(
          fd,
          JSON.stringify({ pid, host, startedAt: new Date(now).toISOString(), startedAtMs: now }, null, 2)
        );
      } finally {
        fs.closeSync(fd);
      }
      return { acquired: true, holder: { pid, host, startedAt: new Date(now).toISOString() }, lockFile, reclaimedStale, release };
    } catch (err) {
      if (err?.code !== "EEXIST") throw err;
    }

    let holder = null;
    try {
      holder = JSON.parse(fs.readFileSync(lockFile, "utf8"));
    } catch {
      holder = null;
    }
    const startedMs = Number(holder?.startedAtMs || Date.parse(holder?.startedAt || ""));
    const age = Number.isFinite(startedMs) ? now - startedMs : NaN;
    const sameHost = !holder?.host || holder.host === host;
    const deadPid = holder && Number.isInteger(holder.pid) && sameHost && !isPidAlive(holder.pid);
    const stale = !holder || !Number.isFinite(age) || age > staleMs || deadPid;
    if (!stale) {
      return { acquired: false, holder, lockFile, reclaimedStale, release: () => {} };
    }
    try {
      fs.unlinkSync(lockFile);
      reclaimedStale = true;
    } catch {
      // another process may have removed it
    }
  }

  return { acquired: false, holder: null, lockFile, reclaimedStale, release: () => {} };
}
