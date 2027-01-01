/**
 * Small cross-platform child-process helper with hard timeouts and
 * process-tree termination (so a killed runner never leaves Chrome/opencode
 * children behind on Windows or POSIX).
 */
import { spawn, spawnSync } from "node:child_process";

const isWin = process.platform === "win32";

/** Kill a process and all of its children. Best-effort, never throws. */
export function killProcessTree(pid, { force = true } = {}) {
  const id = Number(pid);
  if (!Number.isInteger(id) || id <= 0) return false;
  try {
    if (isWin) {
      const args = ["/PID", String(id), "/T"];
      if (force) args.push("/F");
      const res = spawnSync("taskkill", args, {
        encoding: "utf8",
        timeout: 10000,
        windowsHide: true,
      });
      return res.status === 0;
    }
    try {
      process.kill(-id, force ? "SIGKILL" : "SIGTERM");
    } catch {
      process.kill(id, force ? "SIGKILL" : "SIGTERM");
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Run a command asynchronously, capturing stdout/stderr and killing the whole
 * process tree when timeoutMs is exceeded.
 *
 * @returns {Promise<{exitCode:number|null, signal:string|null, stdout:string, stderr:string,
 *   timedOut:boolean, error:string|null, durationMs:number, pid:number|null}>}
 */
export function runProcess(command, args = [], options = {}) {
  const {
    cwd,
    env,
    timeoutMs = 0,
    shell = false,
    onStdout,
    onStderr,
    maxBuffer = 32 * 1024 * 1024,
    windowsHide = true,
  } = options;

  return new Promise((resolve) => {
    const started = Date.now();
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env,
        shell,
        windowsHide,
        detached: !isWin,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (err) {
      resolve({
        exitCode: null,
        signal: null,
        stdout: "",
        stderr: "",
        timedOut: false,
        error: err?.message || String(err),
        durationMs: Date.now() - started,
        pid: null,
      });
      return;
    }

    const pid = child.pid || null;
    let stdout = "";
    let stderr = "";
    let error = null;
    let timedOut = false;
    let settled = false;
    let timer = null;
    let hardKillTimer = null;

    const finish = (exitCode, signal) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (hardKillTimer) clearTimeout(hardKillTimer);
      resolve({
        exitCode: typeof exitCode === "number" ? exitCode : null,
        signal: signal || null,
        stdout,
        stderr,
        timedOut,
        error,
        durationMs: Date.now() - started,
        pid,
      });
    };

    const append = (current, chunk) => {
      let next = current + chunk.toString("utf8");
      if (next.length > maxBuffer) next = next.slice(-Math.floor(maxBuffer / 2));
      return next;
    };

    child.stdout?.on("data", (chunk) => {
      stdout = append(stdout, chunk);
      if (onStdout) {
        try {
          onStdout(chunk);
        } catch {
          // ignore consumer errors
        }
      }
    });
    child.stderr?.on("data", (chunk) => {
      stderr = append(stderr, chunk);
      if (onStderr) {
        try {
          onStderr(chunk);
        } catch {
          // ignore consumer errors
        }
      }
    });
    child.on("error", (err) => {
      error = err?.message || String(err);
      finish(null, null);
    });
    child.on("close", (code, signal) => finish(code, signal));

    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        killProcessTree(pid, { force: true });
        // Safety net: if something still keeps the pipes open, settle anyway.
        hardKillTimer = setTimeout(() => {
          killProcessTree(pid, { force: true });
          finish(124, null);
        }, 5000);
        if (hardKillTimer.unref) hardKillTimer.unref();
      }, timeoutMs);
    }
  });
}

/** Quote a single argument for cmd.exe (used only with simple, quote-free text). */
export function quoteCmdArg(value) {
  const text = String(value ?? "");
  if (!/[\s"&|<>^()%!`]/.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
}
