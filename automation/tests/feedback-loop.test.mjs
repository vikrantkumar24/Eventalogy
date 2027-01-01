import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

import {
  buildFixPrompt,
  checkGitClean,
  collectFixFaults,
  runFeedbackLoop,
} from "../feedback-loop.mjs";

function git(cwd, args, extra = {}) {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    ...extra,
  });
  if (res.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed (${res.status}): ${res.stderr || res.stdout}`);
  }
  return String(res.stdout || "");
}

function commitAll(cwd, message) {
  git(cwd, ["add", "-A"]);
  git(cwd, [
    "-c",
    "user.name=Test User",
    "-c",
    "user.email=test@example.com",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-q",
    "-m",
    message,
  ]);
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function initTempRepo() {
  const dir = makeTempDir("eventalogy-fl-repo-");
  git(dir, ["init", "-q"]);
  git(dir, ["config", "user.name", "Test User"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "commit.gpgsign", "false"]);
  fs.writeFileSync(path.join(dir, ".gitignore"), "automation/reports/\nnode_modules/\nautomation/node_modules/\n");
  fs.writeFileSync(path.join(dir, "README.md"), "hello\n");
  fs.writeFileSync(path.join(dir, "app.js"), "console.log('ok');\n");
  commitAll(dir, "initial commit");
  return dir;
}

function sampleReport() {
  return {
    generatedAt: "2026-01-01T12:00:00.000Z",
    failureCount: 3,
    qa: {
      summary: { fail: 1 },
      checks: [
        {
          id: "website-partner",
          name: "Partner page",
          status: "fail",
          expected: "no form",
          actual: "form found",
          detail: "1 form element",
          url: "https://eventalogy.com/partner",
        },
      ],
    },
    integration: {
      summary: { fail: 1 },
      faults: [
        {
          code: "INTEGRATION_ADMIN_GATE",
          severity: "error",
          message: "admin route returned 200 without auth",
          recommendation: "Require auth on admin route",
          files: ["eventology_backend/src/api/admin_routes.ts"],
        },
      ],
    },
    benchmark: {
      summary: { failedCount: 1, errorFaults: 1, averageScore: 70 },
      topFaults: [
        {
          code: "AISLE_TOO_NARROW",
          severity: "error",
          count: 2,
          benchmarks: ["WR-200-HALL"],
          sampleMessages: ["aisle 0.9m below 1.2m"],
          recommendation: "Widen aisles in planner",
          files: ["eventology_backend/src/services/design/design_planner.ts"],
        },
      ],
      results: [
        { benchmarkId: "WR-200-HALL", source: "fixture", score: 70, passed: false, faults: [{ code: "AISLE_TOO_NARROW", severity: "error" }] },
      ],
    },
  };
}

function cleanupRepo(repo, extraDirs = []) {
  // Remove any worktrees created by tests and their branches.
  try {
    for (const dir of extraDirs) {
      if (!dir || !fs.existsSync(dir)) continue;
      for (const entry of fs.readdirSync(dir)) {
        if (!entry.startsWith("automation-fix-")) continue;
        const wtPath = path.join(dir, entry);
        spawnSync("git", ["worktree", "remove", "--force", wtPath], { cwd: repo, windowsHide: true });
        const branch = entry.replace(/^automation-fix-/, "auto/fix-");
        spawnSync("git", ["branch", "-D", branch], { cwd: repo, windowsHide: true });
      }
    }
  } catch {
    // ignore
  }
  for (const dir of [repo, ...extraDirs]) {
    try {
      if (dir) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // ignore
    }
  }
}

test("collectFixFaults includes QA, integration QA, benchmark and orchestrator faults", () => {
  const report = sampleReport();
  report.orchestratorErrors = ["Platform QA crashed (exit 2)"];
  const faults = collectFixFaults(report);
  const codes = faults.map((f) => f.code);
  assert.ok(codes.includes("QA_WEBSITE_PARTNER"));
  assert.ok(codes.includes("INTEGRATION_ADMIN_GATE"));
  assert.ok(codes.includes("AISLE_TOO_NARROW"));
  assert.ok(codes.includes("ORCHESTRATOR_ERROR"));
  const website = faults.find((f) => f.code === "QA_WEBSITE_PARTNER");
  assert.match(website.files.join(" "), /Eventology-Website/);
});

test("collectFixFaults supports generic integration checks and summary-only reports", () => {
  const fromChecks = collectFixFaults({
    integration: {
      summary: { fail: 1 },
      checks: [{ id: "booking-flow", status: "fail", expected: "201", actual: "500", detail: "server error" }],
    },
  });
  assert.equal(fromChecks.length, 1);
  assert.equal(fromChecks[0].code, "INTEGRATION_BOOKING_FLOW");
  assert.equal(fromChecks[0].category, "integrationQa");

  const fromSummary = collectFixFaults({ integration: { summary: { fail: 2 }, faults: [] } });
  assert.equal(fromSummary.length, 1);
  assert.equal(fromSummary[0].code, "INTEGRATION_QA_FAILED");
  assert.equal(fromSummary[0].count, 2);
});

test("buildFixPrompt points to real repo paths and worktree/branch rules", () => {
  const prompt = buildFixPrompt(sampleReport(), {
    branch: "auto/fix-20260101-120000",
    worktreePath: "C:\\Users\\Admin\\AppData\\Local\\Temp\\opencode\\automation-fix-20260101-120000",
  });
  assert.match(prompt, /Eventology-Website/);
  assert.ok(!prompt.includes("eventology_web/src"), "obsolete eventology_web/src path must not be referenced");
  assert.match(prompt, /auto\/fix-20260101-120000/);
  assert.match(prompt, /dedicated auto-fix git worktree/i);
  assert.match(prompt, /HANDOFF_PROMPTS\.md/);
  assert.match(prompt, /chore\(auto-fix\)/);
  assert.match(prompt, /eventology_backend/);
  assert.match(prompt, /automation/);
  assert.match(prompt, /INTEGRATION_ADMIN_GATE/);
  assert.match(prompt, /Integration QA detail/);
  assert.match(prompt, /do NOT deploy|Do NOT deploy/i);
  assert.match(prompt, /never has|never.*push|do NOT run git push/i);
});

test("checkGitClean blocks tracked changes but ignores untracked files", () => {
  const repo = initTempRepo();
  try {
    fs.writeFileSync(path.join(repo, "ANTIGRAVITY_TASK_QUEUE.md"), "untracked queue\n");
    fs.mkdirSync(path.join(repo, "automation", "reports"), { recursive: true });
    fs.writeFileSync(path.join(repo, "automation", "reports", "something.json"), "{}");
    let guard = checkGitClean(repo);
    assert.equal(guard.clean, true, `untracked files must not block auto-fix: ${guard.reason}`);

    fs.writeFileSync(path.join(repo, "README.md"), "hello changed\n");
    guard = checkGitClean(repo);
    assert.equal(guard.clean, false);
    assert.match(guard.reason, /Tracked files/);

    git(repo, ["add", "README.md"]);
    guard = checkGitClean(repo);
    assert.equal(guard.clean, false, "staged tracked changes must still block");

    git(repo, ["reset", "-q", "HEAD", "README.md"]);
    git(repo, ["checkout", "--", "README.md"]);
    guard = checkGitClean(repo);
    assert.equal(guard.clean, true);
  } finally {
    cleanupRepo(repo);
  }
});

test("no-invoke flow writes FIX_PROMPT.md and auto-fix-result.json only", async () => {
  const repo = initTempRepo();
  const reportsDir = makeTempDir("eventalogy-fl-reports-");
  const wtRoot = makeTempDir("eventalogy-fl-wt-unused-");
  try {
    const result = await runFeedbackLoop(sampleReport(), {
      invoke: false,
      repoRoot: repo,
      reportsDir,
      worktreeRoot: wtRoot,
    });
    assert.equal(result.invoked, false);
    assert.equal(result.status, "prompt-only");
    assert.equal(result.ok, true);
    assert.match(result.reason, /Prompt written only/);
    assert.ok(fs.existsSync(path.join(reportsDir, "FIX_PROMPT.md")));
    assert.ok(fs.existsSync(path.join(reportsDir, "auto-fix-result.json")));
    assert.equal(result.branch, null);
    assert.equal(result.commit, null);
    assert.equal(fs.readdirSync(wtRoot).length, 0);
  } finally {
    cleanupRepo(repo, [reportsDir, wtRoot]);
  }
});

test("dirty tracked files block invocation even when agentRunner is injected", async () => {
  const repo = initTempRepo();
  const reportsDir = makeTempDir("eventalogy-fl-reports-");
  const wtRoot = makeTempDir("wt-");
  let called = 0;
  try {
    fs.writeFileSync(path.join(repo, "README.md"), "dirty tracked\n");
    fs.writeFileSync(path.join(repo, "untracked.md"), "untracked\n");
    const result = await runFeedbackLoop(sampleReport(), {
      invoke: true,
      repoRoot: repo,
      reportsDir,
      worktreeRoot: wtRoot,
      skipCliCheck: true,
      agentRunner: async () => {
        called += 1;
        return { exitCode: 0 };
      },
    });
    assert.equal(called, 0);
    assert.equal(result.invoked, false);
    assert.equal(result.status, "skipped");
    assert.equal(result.ok, true);
    assert.match(result.reason, /tracked files have uncommitted changes/i);
    assert.equal(fs.readdirSync(wtRoot).length, 0);
  } finally {
    cleanupRepo(repo, [reportsDir, wtRoot]);
  }
});

test("worktree auto-fix commits changes on auto/fix branch and writes patch without touching main", async () => {
  const repo = initTempRepo();
  const reportsDir = makeTempDir("eventalogy-fl-reports-");
  const wtRoot = makeTempDir("wt-");
  const baseHead = git(repo, ["rev-parse", "HEAD"]).trim();
  const initialBranch = git(repo, ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
  let runnerCtx = null;
  try {
    const result = await runFeedbackLoop(sampleReport(), {
      invoke: true,
      repoRoot: repo,
      reportsDir,
      worktreeRoot: wtRoot,
      skipCliCheck: true,
      stamp: "20260101-120000",
      timeoutMs: 5000,
      agentRunner: async (ctx) => {
        runnerCtx = ctx;
        assert.notEqual(path.resolve(ctx.cwd), path.resolve(repo));
        assert.match(ctx.branch, /^auto\/fix-20260101-120000$/);
        assert.ok(fs.existsSync(path.join(ctx.cwd, "automation", "reports", "FIX_PROMPT.md")));
        fs.writeFileSync(path.join(ctx.cwd, "app.js"), "console.log('fixed');\n");
        fs.writeFileSync(path.join(ctx.cwd, "NEW_REGRESSION.txt"), "regression fixture\n");
        const handoffDir = path.join(ctx.cwd, "automation", "reports");
        fs.writeFileSync(
          path.join(handoffDir, "HANDOFF_PROMPTS.md"),
          "# Handoff\nWebsite repo fix: D:\\Projects\\Eventology-Website\\src\n"
        );
        return { exitCode: 0, stdout: "fixed everything", stderr: "" };
      },
    });

    assert.ok(runnerCtx, "agent runner should have been called");
    assert.equal(result.invoked, true);
    assert.equal(result.ok, true);
    assert.equal(result.status, "committed");
    assert.equal(result.mode, "worktree");
    assert.equal(result.branch, "auto/fix-20260101-120000");
    assert.equal(result.baseSha, baseHead);
    assert.match(result.commit, /^[0-9a-f]{40}$/);
    assert.notEqual(result.commit, baseHead);
    assert.match(result.commitSubject, /^chore\(auto-fix\):/);
    assert.equal(result.commitsSinceBase, 1);
    assert.match(result.diffstat, /app\.js/);
    assert.match(result.diffstat, /NEW_REGRESSION\.txt/);
    assert.ok(result.changedFiles.some((f) => f.file === "app.js"));
    assert.ok(result.changedFiles.some((f) => f.file === "NEW_REGRESSION.txt"));
    assert.ok(!result.changedFiles.some((f) => f.file.includes("HANDOFF_PROMPTS")), "gitignored reports must not be committed");
    assert.ok(fs.existsSync(result.worktreePath));
    assert.equal(result.worktreeKept, true);

    const patchFile = path.join(reportsDir, "auto-fix-20260101-120000.patch");
    assert.ok(fs.existsSync(patchFile));
    assert.equal(result.patchFile, patchFile);
    const patch = fs.readFileSync(patchFile, "utf8");
    assert.match(patch, /chore\(auto-fix\):/);
    assert.match(patch, /NEW_REGRESSION\.txt/);
    assert.ok(patch.includes("console.log('fixed');"));

    const handoffFile = path.join(reportsDir, "auto-fix-20260101-120000-handoff.md");
    assert.ok(fs.existsSync(handoffFile));
    assert.match(fs.readFileSync(handoffFile, "utf8"), /Eventology-Website/);

    // Main checkout stays clean and unchanged on its original branch.
    assert.equal(git(repo, ["status", "--porcelain", "--untracked-files=no"]).trim(), "");
    assert.equal(git(repo, ["rev-parse", "HEAD"]).trim(), baseHead);
    assert.equal(git(repo, ["rev-parse", "--abbrev-ref", "HEAD"]).trim(), initialBranch);
    assert.match(git(repo, ["branch", "--list", "auto/fix-20260101-120000"]), /auto\/fix-20260101-120000/);
    // Patch applies cleanly to main in dry-run check.
    const check = spawnSync("git", ["apply", "--check", patchFile], { cwd: repo, encoding: "utf8", windowsHide: true });
    assert.equal(check.status, 0, `patch should apply cleanly: ${check.stderr}`);
  } finally {
    cleanupRepo(repo, [reportsDir, wtRoot]);
  }
});

test("agent-created commit on the auto/fix branch is preserved and exported in the patch", async () => {
  const repo = initTempRepo();
  const reportsDir = makeTempDir("eventalogy-fl-reports-");
  const wtRoot = makeTempDir("wt-");
  try {
    const result = await runFeedbackLoop(sampleReport(), {
      invoke: true,
      repoRoot: repo,
      reportsDir,
      worktreeRoot: wtRoot,
      skipCliCheck: true,
      stamp: "20260101-130000",
      timeoutMs: 5000,
      agentRunner: async (ctx) => {
        fs.writeFileSync(path.join(ctx.cwd, "app.js"), "console.log('agent committed');\n");
        git(ctx.cwd, ["add", "app.js"]);
        git(ctx.cwd, [
          "-c",
          "user.name=OpenCode Build",
          "-c",
          "user.email=agent@example.com",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-q",
          "-m",
          "chore(auto-fix): agent commit",
        ]);
        return { exitCode: 0, stdout: "done", stderr: "" };
      },
    });
    assert.equal(result.status, "committed");
    assert.equal(result.commitsSinceBase, 1);
    assert.equal(result.commitSubject, "chore(auto-fix): agent commit");
    const patch = fs.readFileSync(path.join(reportsDir, "auto-fix-20260101-130000.patch"), "utf8");
    assert.match(patch, /chore\(auto-fix\): agent commit/);
    assert.equal(git(repo, ["status", "--porcelain", "--untracked-files=no"]).trim(), "");
  } finally {
    cleanupRepo(repo, [reportsDir, wtRoot]);
  }
});

test("no changes leaves no commit/branch and cleans up the worktree", async () => {
  const repo = initTempRepo();
  const reportsDir = makeTempDir("eventalogy-fl-reports-");
  const wtRoot = makeTempDir("wt-");
  try {
    // An untracked file in main must not block invocation.
    fs.writeFileSync(path.join(repo, "ANTIGRAVITY_TASK_QUEUE.md"), "queue\n");
    const result = await runFeedbackLoop(sampleReport(), {
      invoke: true,
      repoRoot: repo,
      reportsDir,
      worktreeRoot: wtRoot,
      skipCliCheck: true,
      stamp: "20260101-140000",
      timeoutMs: 5000,
      agentRunner: async () => ({ exitCode: 0, stdout: "nothing to change", stderr: "" }),
    });
    assert.equal(result.invoked, true);
    assert.equal(result.ok, true);
    assert.equal(result.status, "no-changes");
    assert.equal(result.commit, null);
    assert.equal(result.patchFile, null);
    assert.equal(result.cleanedUp, true);
    assert.equal(result.worktreeKept, false);
    assert.equal(fs.existsSync(path.join(wtRoot, "automation-fix-20260101-140000")), false);
    assert.equal(git(repo, ["branch", "--list", "auto/fix-20260101-140000"]).trim(), "");
  } finally {
    cleanupRepo(repo, [reportsDir, wtRoot]);
  }
});

test("timeout preserves the worktree and records partial changes", async () => {
  const repo = initTempRepo();
  const reportsDir = makeTempDir("eventalogy-fl-reports-");
  const wtRoot = makeTempDir("wt-");
  try {
    const result = await runFeedbackLoop(sampleReport(), {
      invoke: true,
      repoRoot: repo,
      reportsDir,
      worktreeRoot: wtRoot,
      skipCliCheck: true,
      stamp: "20260101-150000",
      timeoutMs: 1000,
      agentRunner: async (ctx) => {
        fs.writeFileSync(path.join(ctx.cwd, "PARTIAL.txt"), "partial work\n");
        return { exitCode: null, signal: "SIGKILL", timedOut: true, stdout: "started", stderr: "" };
      },
    });
    assert.equal(result.invoked, true);
    assert.equal(result.ok, false);
    assert.equal(result.status, "timeout");
    assert.equal(result.timedOut, true);
    assert.match(result.reason, /timed out/);
    assert.equal(result.worktreeKept, true);
    assert.ok(fs.existsSync(result.worktreePath), "worktree preserved for debugging");
    assert.ok(result.partialChanges.some((x) => x.includes("PARTIAL.txt")));
    assert.match(result.cleanupHint, /worktree remove --force/);
    // Main checkout untouched.
    assert.equal(git(repo, ["status", "--porcelain", "--untracked-files=no"]).trim(), "");
  } finally {
    cleanupRepo(repo, [reportsDir, wtRoot]);
  }
});

test("agent failure records error and preserves worktree without committing", async () => {
  const repo = initTempRepo();
  const reportsDir = makeTempDir("eventalogy-fl-reports-");
  const wtRoot = makeTempDir("wt-");
  const baseHead = git(repo, ["rev-parse", "HEAD"]).trim();
  try {
    const result = await runFeedbackLoop(sampleReport(), {
      invoke: true,
      repoRoot: repo,
      reportsDir,
      worktreeRoot: wtRoot,
      skipCliCheck: true,
      stamp: "20260101-160000",
      timeoutMs: 1000,
      agentRunner: async (ctx) => {
        fs.writeFileSync(path.join(ctx.cwd, "BROKEN.txt"), "attempt\n");
        return { exitCode: 3, stdout: "", stderr: "agent failed" };
      },
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, "invocation-failed");
    assert.equal(result.exitCode, 3);
    assert.match(result.reason, /exited with code 3/);
    assert.ok(fs.existsSync(result.worktreePath));
    assert.equal(git(repo, ["rev-parse", "HEAD"]).trim(), baseHead);
    assert.ok(result.partialChanges.some((x) => x.includes("BROKEN.txt")));
  } finally {
    cleanupRepo(repo, [reportsDir, wtRoot]);
  }
});
