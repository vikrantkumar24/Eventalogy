import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { acquireRunLock } from "../lib/lock.mjs";
import { runProcess, killProcessTree } from "../lib/process.mjs";
import { computeDelta, normalizeIntegrationReport } from "../run-automation.mjs";
import { collectFixFaults } from "../feedback-loop.mjs";

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("run lock prevents overlapping runs and reclaims stale locks", () => {
  const dir = makeTempDir("eventalogy-lock-");
  const lockFile = path.join(dir, ".automation.lock");
  try {
    const first = acquireRunLock(lockFile, { pid: process.pid, host: "test-host", staleMs: 60000, now: 1_000_000 });
    assert.equal(first.acquired, true);
    assert.equal(first.reclaimedStale, false);

    const second = acquireRunLock(lockFile, { pid: process.pid + 1, host: "test-host", staleMs: 60000, now: 1_001_000 });
    assert.equal(second.acquired, false);
    assert.equal(second.holder.pid, process.pid);
    assert.equal(fs.existsSync(lockFile), true);

    // A stale lock (age > staleMs) is reclaimed even if the PID is still alive.
    const stale = acquireRunLock(lockFile, { pid: process.pid, host: "test-host", staleMs: 60000, now: 2_000_000 });
    assert.equal(stale.acquired, true);
    assert.equal(stale.reclaimedStale, true);

    stale.release();
    assert.equal(fs.existsSync(lockFile), false);

    // Dead-PID lock on the same host is reclaimed immediately.
    fs.writeFileSync(
      lockFile,
      JSON.stringify({ pid: 999999, host: os.hostname(), startedAt: new Date().toISOString(), startedAtMs: Date.now() })
    );
    const reclaimed = acquireRunLock(lockFile, { staleMs: 60_000 });
    assert.equal(reclaimed.acquired, true);
    assert.equal(reclaimed.reclaimedStale, true);
    reclaimed.release();
    assert.equal(fs.existsSync(lockFile), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

test("computeDelta summarises changes between consecutive runs", () => {
  assert.equal(computeDelta(null, { failureCount: 0 }), null);
  const prev = {
    generatedAt: "2026-01-01T10:00:00.000Z",
    failureCount: 3,
    qa: { summary: { fail: 2 } },
    benchmark: { summary: { failedCount: 1, averageScore: 60 } },
    topFaults: [{ code: "A" }, { code: "B" }],
    autoFix: { status: "committed", branch: "auto/fix-prev", commit: "abc123", patchFile: "reports/auto-fix-prev.patch" },
  };
  const curr = {
    generatedAt: "2026-01-01T14:00:00.000Z",
    failureCount: 1,
    qa: { summary: { fail: 0 } },
    integration: { summary: { fail: 0 } },
    benchmark: { summary: { failedCount: 1, averageScore: 75 } },
    topFaults: [{ code: "B" }, { code: "C" }],
  };
  const delta = computeDelta(prev, curr);
  assert.equal(delta.previousFailureCount, 3);
  assert.equal(delta.failureCountDelta, -2);
  assert.equal(delta.qaFailDelta, -2);
  assert.equal(delta.benchmarkFailedDelta, 0);
  assert.equal(delta.averageScoreDelta, 15);
  assert.deepEqual(delta.fixedTopFaultCodes, ["A"]);
  assert.deepEqual(delta.newTopFaultCodes, ["C"]);
  assert.equal(delta.previousAutoFix.branch, "auto/fix-prev");
});

test("normalizeIntegrationReport handles faults, checks, and summary-only reports generically", () => {
  const withFaults = normalizeIntegrationReport(
    {
      summary: { fail: 1, pass: 4 },
      faults: [{ code: "INT_X", severity: "error", message: "x failed", files: ["automation/run-integration-qa.mjs"] }],
    },
    { exitCode: 1 }
  );
  assert.equal(withFaults.summary.fail, 1);
  assert.equal(withFaults.faults.length, 1);
  assert.equal(withFaults.faults[0].code, "INT_X");
  assert.deepEqual(
    collectFixFaults({ integration: withFaults }).map((f) => f.code),
    ["INT_X"]
  );

  const fromChecks = normalizeIntegrationReport(
    { checks: [{ id: "flow-x", status: "fail", expected: "a", actual: "b" }] },
    null
  );
  assert.equal(fromChecks.summary.fail, 1);
  assert.equal(fromChecks.faults[0].code, "INTEGRATION_FLOW_X");
  assert.deepEqual(
    collectFixFaults({ integration: fromChecks }).map((f) => f.code),
    ["INTEGRATION_FLOW_X"]
  );

  const summaryOnly = normalizeIntegrationReport({ summary: { failed: 2 } }, null);
  assert.equal(summaryOnly.summary.fail, 2);
  assert.equal(summaryOnly.faults[0].code, "INTEGRATION_QA_FAILED");
  assert.equal(summaryOnly.faults[0].count, 2);

  const runOnly = normalizeIntegrationReport(null, { exitCode: 1 });
  assert.equal(runOnly.summary.fail, 1);
  assert.equal(runOnly.faults[0].code, "INTEGRATION_QA_FAILED");
  assert.equal(normalizeIntegrationReport(null, null, {}), null);
});

test("runProcess captures output and kills the process tree on timeout", async () => {
  const ok = await runProcess(process.execPath, ["-e", "console.log('hello'); console.error('oops')"], { timeoutMs: 10000 });
  assert.equal(ok.exitCode, 0);
  assert.match(ok.stdout, /hello/);
  assert.match(ok.stderr, /oops/);
  assert.equal(ok.timedOut, false);

  const started = Date.now();
  const timed = await runProcess(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { timeoutMs: 700 });
  const elapsed = Date.now() - started;
  assert.equal(timed.timedOut, true);
  assert.ok(elapsed < 8000, `timeout kill took too long: ${elapsed}ms`);
  assert.equal(killProcessTree(999999999), false);
});
