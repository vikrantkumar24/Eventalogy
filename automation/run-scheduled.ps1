[CmdletBinding()]
param(
  [switch]$AutoFix,
  [string]$NodePath = "node",
  [double]$TimeoutMinutes = 0,
  [string]$RunnerPath = "",
  [string[]]$AutomationArgs = @()
)

# Robust wrapper used by the Windows scheduled task.
# - Explicit UTF-8 log files (UTF-8 without BOM).
# - Node stdout/stderr are redirected by the OS to per-run log files (live, no
#   PowerShell pipeline buffering) and tailed into reports/schedule.log.
# - Hard per-run timeout (default 25 min, env EVENTOLOGY_RUN_TIMEOUT_MINUTES)
#   kills the whole node process tree (including Chrome/opencode children).
# - Lock file (.scheduler.lock) prevents overlapping scheduled/manual runs.
# - Writes reports/runs/run-<stamp>.start.json and .end.json for auditability.
# - Exit codes: node exit code (0 pass, 1 faults, 2 harness error), 124 = wrapper
#   timeout, 0 = skipped because another run is active.

$ErrorActionPreference = "Continue"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
try { [Console]::OutputEncoding = $utf8NoBom } catch { }
$OutputEncoding = $utf8NoBom

$automationDir = $PSScriptRoot
if (-not $automationDir) { $automationDir = Split-Path -Parent $MyInvocation.MyCommand.Path }
$repoDir = Split-Path -Parent $automationDir
$reportsDir = Join-Path $automationDir "reports"
$runsDir = Join-Path $reportsDir "runs"
$logsDir = Join-Path $reportsDir "logs"
$logFile = Join-Path $reportsDir "schedule.log"
$lockFile = Join-Path $reportsDir ".scheduler.lock"

foreach ($dir in @($reportsDir, $runsDir, $logsDir)) {
  if (-not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
  }
}

function Write-ScheduleLog([string]$text) {
  try {
    [System.IO.File]::AppendAllText($logFile, $text, $utf8NoBom)
  } catch {
    # best effort
  }
}

function Write-ScheduleLogSafe([string]$text) {
  try {
    if (-not (Test-Path -LiteralPath $reportsDir)) {
      New-Item -ItemType Directory -Path $reportsDir -Force | Out-Null
    }
    Write-ScheduleLog ($text + [Environment]::NewLine)
  } catch { }
}

function Try-AcquireLock([string]$path) {
  for ($attempt = 0; $attempt -lt 2; $attempt++) {
    try {
      $fs = [System.IO.File]::Open($path, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
      try {
        $payload = ([ordered]@{ pid = $PID; startedAt = (Get-Date).ToString("o"); host = $env:COMPUTERNAME } | ConvertTo-Json -Compress)
        $bytes = $utf8NoBom.GetBytes($payload)
        $fs.Write($bytes, 0, $bytes.Length)
        $fs.Flush()
      } finally {
        $fs.Close()
      }
      return $true
    } catch [System.IO.IOException] {
      $stale = $false
      try {
        $info = Get-Item -LiteralPath $path -ErrorAction Stop
        $raw = Get-Content -LiteralPath $path -Raw -ErrorAction SilentlyContinue
        $obj = $null
        try { $obj = $raw | ConvertFrom-Json } catch { $obj = $null }
        if (-not $obj -or -not $obj.pid) {
          $stale = $true
        } else {
          $maxAgeMin = [Math]::Max(30, (2 * $TimeoutMinutes) + 10)
          if ($info.LastWriteTime -lt (Get-Date).AddMinutes(-$maxAgeMin)) { $stale = $true }
          elseif ([int]$obj.pid -eq $PID) { $stale = $true }
          else {
            $proc = Get-Process -Id ([int]$obj.pid) -ErrorAction SilentlyContinue
            if (-not $proc) { $stale = $true }
          }
        }
        if ($stale) {
          Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
          continue
        }
      } catch {
        # fall through: treat as locked by another run
      }
      return $false
    } catch {
      return $false
    }
  }
  return $false
}

function Release-Lock([string]$path) {
  try {
    if (Test-Path -LiteralPath $path) {
      $raw = Get-Content -LiteralPath $path -Raw -ErrorAction SilentlyContinue
      $obj = $null
      try { $obj = $raw | ConvertFrom-Json } catch { $obj = $null }
      if (-not $obj -or [int]$obj.pid -eq $PID) {
        Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
      }
    }
  } catch { }
}

function Quote-Arg([string]$value) {
  if ($null -eq $value) { return '""' }
  if ($value -notmatch '[\s"]') { return $value }
  return '"' + ($value -replace '"', '\"') + '"'
}

if ($TimeoutMinutes -le 0) {
  $envMinutes = $env:EVENTOLOGY_RUN_TIMEOUT_MINUTES
  if ($envMinutes) {
    try { $TimeoutMinutes = [double]$envMinutes } catch { $TimeoutMinutes = 0 }
  }
}
if ($TimeoutMinutes -le 0) { $TimeoutMinutes = 25 }
if ($TimeoutMinutes -lt 0.02) { $TimeoutMinutes = 0.02 }
$timeoutMs = [double]($TimeoutMinutes * 60000)

if (-not $RunnerPath) {
  $RunnerPath = Join-Path $automationDir "run-automation.mjs"
} elseif (-not [System.IO.Path]::IsPathRooted($RunnerPath)) {
  $RunnerPath = [System.IO.Path]::GetFullPath((Join-Path $repoDir $RunnerPath))
}
if (-not (Test-Path -LiteralPath $RunnerPath)) {
  Write-ScheduleLogSafe ("===== [{0}] ERROR runner not found: {1} =====" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $RunnerPath)
  exit 2
}

$now = Get-Date
$stamp = $now.ToString("yyyyMMdd-HHmmss")
if (Test-Path -LiteralPath (Join-Path $runsDir "run-$stamp.start.json")) {
  $stamp = "$stamp-$PID"
}

if (-not (Try-AcquireLock $lockFile)) {
  $skippedLine = "===== [$($now.ToString('yyyy-MM-dd HH:mm:ss'))] Eventalogy automation run skipped: another run holds reports/.scheduler.lock ====="
  Write-ScheduleLog ($skippedLine + [Environment]::NewLine)
  Write-Output $skippedLine
  exit 0
}

$proc = $null
$exitCode = 2
$timedOut = $false
$startedLocal = Get-Date
$startInfo = $null
$startFile = Join-Path $runsDir "run-$stamp.start.json"
$endFile = Join-Path $runsDir "run-$stamp.end.json"
$stdoutLog = Join-Path $logsDir "$stamp.stdout.log"
$stderrLog = Join-Path $logsDir "$stamp.stderr.log"

try {
  $nodeArgs = @($RunnerPath)
  if ($AutoFix) { $nodeArgs += "--auto-fix" }
  if ($AutomationArgs -and $AutomationArgs.Count -gt 0) { $nodeArgs += $AutomationArgs }
  $argString = ($nodeArgs | ForEach-Object { Quote-Arg ([string]$_) }) -join " "

  Write-ScheduleLog ((("===== [{0}] Eventalogy automation run (run {1}, timeout {2:0.##} min, args: {3}) =====" -f $startedLocal.ToString("yyyy-MM-dd HH:mm:ss"), $stamp, $TimeoutMinutes, $argString)) + [Environment]::NewLine)

  # Give the Node orchestrator a budget 1 minute shorter than the wrapper's hard
  # kill timeout so it can finish writing reports and release its lock cleanly.
  $env:EVENTOLOGY_RUN_TIMEOUT_MINUTES = [string]([Math]::Max(0.02, $TimeoutMinutes - 1))

  $proc = Start-Process -FilePath $NodePath -ArgumentList $argString -WorkingDirectory $repoDir `
    -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog -PassThru -WindowStyle Hidden -ErrorAction Stop
  # Cache the process handle before it exits so ExitCode is populated in Windows PowerShell 5.1.
  try { $null = $proc.Handle } catch { }
  $startInfo = [ordered]@{
    run = $stamp
    startedAt = $startedLocal.ToString("o")
    wrapperPid = $PID
    nodePid = $proc.Id
    nodePath = $NodePath
    runner = $RunnerPath
    args = $argString
    autoFix = [bool]$AutoFix
    repoDir = $repoDir
    timeoutMinutes = $TimeoutMinutes
    stdoutLog = "logs/$stamp.stdout.log"
    stderrLog = "logs/$stamp.stderr.log"
  }
  [System.IO.File]::WriteAllText($startFile, ($startInfo | ConvertTo-Json -Depth 4), $utf8NoBom)

  # Tail the OS-redirected log files into schedule.log so progress is visible live.
  $offsets = @{ out = [long]0; err = [long]0 }
  $tailStdout = {
    param([string]$file, [string]$key, [string]$prefix)
    if (-not (Test-Path -LiteralPath $file)) { return }
    try {
      $fs = [System.IO.File]::Open($file, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, ([System.IO.FileShare]::ReadWrite -bor [System.IO.FileShare]::Delete))
      try {
        $len = $fs.Length
        if ($len -le $offsets[$key]) { return }
        $fs.Seek($offsets[$key], [System.IO.SeekOrigin]::Begin) | Out-Null
        $count = [int]($len - $offsets[$key])
        $buf = New-Object byte[] $count
        $read = $fs.Read($buf, 0, $count)
        $offsets[$key] += $read
        if ($read -gt 0) {
          $text = $utf8NoBom.GetString($buf, 0, $read)
          if ($prefix) {
            $parts = $text -split "`n"
            $text = (@($parts | ForEach-Object { if ($_ -ne "") { $prefix + $_ } else { $_ } }) -join "`n")
          }
          Write-ScheduleLog $text
        }
      } finally {
        $fs.Close()
      }
    } catch { }
  }

  $deadline = (Get-Date).AddMilliseconds($timeoutMs)
  while ($true) {
    & $tailStdout $stdoutLog "out" ""
    & $tailStdout $stderrLog "err" "[stderr] "
    if ($proc.WaitForExit(400)) { break }
    if ((Get-Date) -ge $deadline) {
      $timedOut = $true
      try { & taskkill.exe /PID $proc.Id /T /F 2>&1 | Out-Null } catch { }
      if (-not $proc.WaitForExit(8000)) {
        try { $proc.Kill() } catch { }
        try { $proc.WaitForExit(3000) | Out-Null } catch { }
      }
      break
    }
  }
  Start-Sleep -Milliseconds 150
  & $tailStdout $stdoutLog "out" ""
  & $tailStdout $stderrLog "err" "[stderr] "

  if ($timedOut) {
    $exitCode = 124
  } else {
    try {
      $proc.WaitForExit()
      $proc.Refresh()
      if ($null -ne $proc.ExitCode) { $exitCode = [int]$proc.ExitCode } else { $exitCode = 2 }
    } catch {
      $exitCode = 2
    }
  }
  if ($timedOut) {
    Write-ScheduleLog ((("----- [{0}] Wrapper timeout guard killed node process tree after {1:0.##} min -----" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $TimeoutMinutes)) + [Environment]::NewLine)
  }
} catch {
  $timedOut = $false
  if ($exitCode -eq 0) { $exitCode = 2 }
  Write-ScheduleLog ((("Runner error: {0}" -f $_.Exception.Message)) + [Environment]::NewLine)
  $exitCode = 2
} finally {
  $finishedLocal = Get-Date
  $durationSec = [Math]::Round(($finishedLocal - $startedLocal).TotalSeconds, 1)
  $endInfo = [ordered]@{
    run = $stamp
    startedAt = $startedLocal.ToString("o")
    finishedAt = $finishedLocal.ToString("o")
    durationSec = $durationSec
    exitCode = $exitCode
    timedOut = [bool]$timedOut
    args = if ($startInfo) { $startInfo.args } else { "" }
    nodePid = if ($proc) { $proc.Id } else { $null }
    stdoutLog = "logs/$stamp.stdout.log"
    stderrLog = "logs/$stamp.stderr.log"
    status = if ($timedOut) { "timeout" } elseif ($exitCode -eq 0) { "ok" } elseif ($exitCode -eq 1) { "faults" } else { "error" }
  }
  try {
    [System.IO.File]::WriteAllText($endFile, ($endInfo | ConvertTo-Json -Depth 4), $utf8NoBom)
  } catch { }
  $footer = "===== [{0}] exit code {1} (duration {2}s{3}, run {4}) =====" -f $finishedLocal.ToString("yyyy-MM-dd HH:mm:ss"), $exitCode, $durationSec, $(if ($timedOut) { ", TIMED OUT" } else { "" }), $stamp
  Write-ScheduleLog ($footer + [Environment]::NewLine)
  Write-Output $footer
  Release-Lock $lockFile
}

exit $exitCode
