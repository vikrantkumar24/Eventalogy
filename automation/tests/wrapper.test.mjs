import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTOMATION_DIR = path.resolve(__dirname, "..");
const WRAPPER = path.join(AUTOMATION_DIR, "run-scheduled.ps1");
const REPORTS_DIR = path.join(AUTOMATION_DIR, "reports");
const RUNS_DIR = path.join(REPORTS_DIR, "runs");
const LOGS_DIR = path.join(REPORTS_DIR, "logs");
const SCHEDULE_LOG = path.join(REPORTS_DIR, "schedule.log");
const LOCK_FILE = path.join(REPORTS_DIR, ".scheduler.lock");

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}

function runWrapper(args, extraEnv = {}) {
  return spawnSync(
    "powershell.exe",
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", WRAPPER, ...args],
    {
      encoding: "utf8",
      timeout: 60000,
      windowsHide: true,
      env: { ...process.env, ...extraEnv },
    }
  );
}

test("scheduled wrapper: runs, logs UTF-8 output, enforces timeout/tree kill, and honours lock", { skip: process.platform !== "win32" }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eventalogy-wrapper-test-"));
  const pidFile = path.join(tmp, "child.pid");
  const originalLog = fs.existsSync(SCHEDULE_LOG) ? fs.readFileSync(SCHEDULE_LOG, "utf8") : null;
  const existedReports = fs.existsSync(REPORTS_DIR);
  const beforeRuns = new Set(fs.existsSync(RUNS_DIR) ? fs.readdirSync(RUNS_DIR) : []);
  const beforeLogs = new Set(fs.existsSync(LOGS_DIR) ? fs.readdirSync(LOGS_DIR) : []);

  try {
    const okRunner = path.join(tmp, "fake-ok.cjs");
    fs.writeFileSync(
      okRunner,
      "console.log('fake runner ok');\nconsole.error('fake stderr line');\nprocess.exit(0);\n"
    );
    const marker = path.join(tmp, "marker.txt");
    const markerRunner = path.join(tmp, "fake-marker.cjs");
    fs.writeFileSync(
      markerRunner,
      `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'ran'); console.log('marker runner ran'); process.exit(0);\n`
    );
    const timeoutRunner = path.join(tmp, "fake-timeout.cjs");
    fs.writeFileSync(
      timeoutRunner,
      `const { spawn } = require('node:child_process');
const fs = require('node:fs');
const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)'], { stdio: 'ignore' });
fs.writeFileSync(${JSON.stringify(pidFile)}, String(child.pid));
console.log('started child ' + child.pid);
setTimeout(() => {}, 120000);
`
    );

    await t.test("short run logs stdout/stderr and writes start/end records", () => {
      const res = runWrapper([
        "-NodePath", process.execPath,
        "-RunnerPath", okRunner,
        "-TimeoutMinutes", "0.1",
      ]);
      assert.equal(res.status, 0, `wrapper failed: ${res.stdout}\n${res.stderr}`);
      const log = fs.readFileSync(SCHEDULE_LOG, "utf8");
      assert.match(log, /Eventalogy automation run/);
      assert.match(log, /fake runner ok/);
      assert.match(log, /\[stderr\] fake stderr line/);
      assert.match(log, /exit code 0/);
      const endFiles = fs.readdirSync(RUNS_DIR).filter((f) => f.endsWith(".end.json") && !beforeRuns.has(f));
      assert.ok(endFiles.length >= 1, "expected a new .end.json run record");
      const end = JSON.parse(fs.readFileSync(path.join(RUNS_DIR, endFiles.sort().at(-1)), "utf8"));
      assert.equal(end.exitCode, 0);
      assert.equal(end.timedOut, false);
      const startFiles = fs.readdirSync(RUNS_DIR).filter((f) => f.endsWith(".start.json") && !beforeRuns.has(f));
      assert.ok(startFiles.length >= 1);
      const stdoutFiles = fs.readdirSync(LOGS_DIR).filter((f) => f.endsWith(".stdout.log") && !beforeLogs.has(f));
      assert.ok(stdoutFiles.length >= 1);
      assert.match(fs.readFileSync(path.join(LOGS_DIR, stdoutFiles[0]), "utf8"), /fake runner ok/);
    });

    await t.test("timeout guard kills node and its child process tree", () => {
      const res = runWrapper(
        [
          "-NodePath", process.execPath,
          "-RunnerPath", timeoutRunner,
          "-TimeoutMinutes", "0.05",
        ],
        { EVENTOLOGY_WRAPPER_TEST_PIDFILE: pidFile }
      );
      assert.equal(res.status, 124, `expected timeout exit 124, got ${res.status}: ${res.stdout}\n${res.stderr}`);
      const log = fs.readFileSync(SCHEDULE_LOG, "utf8");
      assert.match(log, /TIMED OUT|Wrapper timeout guard/);
      const endFiles = fs.readdirSync(RUNS_DIR).filter((f) => f.endsWith(".end.json") && !beforeRuns.has(f)).sort();
      const ends = endFiles.map((f) => JSON.parse(fs.readFileSync(path.join(RUNS_DIR, f), "utf8")));
      const timeoutEnd = ends.find((e) => e.timedOut === true);
      assert.ok(timeoutEnd, "expected a timedOut end record");
      assert.equal(timeoutEnd.exitCode, 124);
      assert.ok(fs.existsSync(pidFile), "child pid file should exist");
      const childPid = Number(fs.readFileSync(pidFile, "utf8").trim());
      assert.ok(Number.isInteger(childPid) && childPid > 0);
      // Give Windows a moment to reap the killed tree.
      let alive = isAlive(childPid);
      for (let i = 0; i < 20 && alive; i += 1) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
        alive = isAlive(childPid);
      }
      assert.equal(alive, false, `child process ${childPid} should have been killed with the tree`);
    });

    await t.test("lock file prevents overlapping runs", () => {
      fs.writeFileSync(
        LOCK_FILE,
        JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), host: os.hostname() })
      );
      try {
        const res = runWrapper([
          "-NodePath", process.execPath,
          "-RunnerPath", markerRunner,
          "-TimeoutMinutes", "0.1",
        ]);
        assert.equal(res.status, 0);
        assert.equal(fs.existsSync(marker), false, "locked run must not execute the runner");
        const log = fs.readFileSync(SCHEDULE_LOG, "utf8");
        assert.match(log, /skipped: another run holds/);
      } finally {
        fs.rmSync(LOCK_FILE, { force: true });
      }
    });

    await t.test("stale lock is reclaimed and wrapper releases its own lock", () => {
      fs.writeFileSync(
        LOCK_FILE,
        JSON.stringify({ pid: 999999, startedAt: "2020-01-01T00:00:00.000Z", host: os.hostname() })
      );
      const res = runWrapper([
        "-NodePath", process.execPath,
        "-RunnerPath", markerRunner,
        "-TimeoutMinutes", "0.1",
      ]);
      assert.equal(res.status, 0, `wrapper failed: ${res.stdout}\n${res.stderr}`);
      assert.equal(fs.existsSync(marker), true);
      assert.equal(fs.existsSync(LOCK_FILE), false, "lock must be released after the run");
    });
  } finally {
    try {
      fs.rmSync(LOCK_FILE, { force: true });
    } catch {
      // ignore
    }
    if (originalLog === null) {
      try {
        fs.rmSync(SCHEDULE_LOG, { force: true });
      } catch {
        // ignore
      }
    } else {
      fs.writeFileSync(SCHEDULE_LOG, originalLog);
    }
    try {
      for (const f of fs.existsSync(RUNS_DIR) ? fs.readdirSync(RUNS_DIR) : []) {
        if (!beforeRuns.has(f)) fs.rmSync(path.join(RUNS_DIR, f), { force: true });
      }
      for (const f of fs.existsSync(LOGS_DIR) ? fs.readdirSync(LOGS_DIR) : []) {
        if (!beforeLogs.has(f)) fs.rmSync(path.join(LOGS_DIR, f), { force: true });
      }
      if (fs.existsSync(pidFile)) {
        const pid = Number(fs.readFileSync(pidFile, "utf8").trim());
        if (pid && isAlive(pid)) {
          try {
            process.kill(pid, "SIGKILL");
          } catch {
            // ignore
          }
        }
      }
      if (!existedReports) {
        // leave empty reports dir (gitignored) only if it has leftovers; nothing to do
      }
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // ignore
    }
  }
});
