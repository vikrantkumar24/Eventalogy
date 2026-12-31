param(
  [string]$TaskName = "EventalogyQA",
  [int]$IntervalHours = 4,
  [string]$NodePath = "",
  [switch]$AutoFix,
  [switch]$RunNow,
  [switch]$Uninstall
)

# Registers (or removes) a Windows Scheduled Task that runs
# `node automation/run-automation.mjs` every $IntervalHours hours (default 4 h
# = 6 runs/day). Output is appended to automation/reports/schedule.log.
#
# Usage (PowerShell):
#   .\automation\install-schedule.ps1
#   .\automation\install-schedule.ps1 -AutoFix -RunNow
#   .\automation\install-schedule.ps1 -Uninstall
#
# Run as Administrator if Windows refuses to register a task for your account.

$ErrorActionPreference = "Stop"
$automationDir = $PSScriptRoot
$repoDir = Split-Path -Parent $automationDir
$wrapper = Join-Path $automationDir "run-scheduled.ps1"

if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "Removed scheduled task '$TaskName'."
  exit 0
}

if ($IntervalHours -lt 1 -or $IntervalHours -gt 24) {
  throw "IntervalHours must be between 1 and 24 (default 4 = six runs per day)."
}
if (-not (Test-Path -LiteralPath $wrapper)) {
  throw "Wrapper script not found: $wrapper"
}
if (-not (Test-Path -LiteralPath (Join-Path $automationDir "run-automation.mjs"))) {
  throw "run-automation.mjs not found in $automationDir"
}

if (-not $NodePath) {
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if (-not $nodeCmd) {
    throw "Node.js (node) was not found on PATH. Install Node 22+ or pass -NodePath 'C:\Program Files\nodejs\node.exe'."
  }
  $NodePath = $nodeCmd.Source
}
if (-not (Test-Path -LiteralPath $NodePath)) {
  throw "Node executable not found at: $NodePath"
}

$reportsDir = Join-Path $automationDir "reports"
if (-not (Test-Path -LiteralPath $reportsDir)) {
  New-Item -ItemType Directory -Path $reportsDir -Force | Out-Null
}

$argList = "-NoProfile -ExecutionPolicy Bypass -File `"$wrapper`" -NodePath `"$NodePath`""
if ($AutoFix) { $argList += " -AutoFix" }

$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $argList -WorkingDirectory $repoDir
$startAt = (Get-Date).AddMinutes(2)
$trigger = New-ScheduledTaskTrigger -Once -At $startAt `
  -RepetitionInterval (New-TimeSpan -Hours $IntervalHours) `
  -RepetitionDuration (New-TimeSpan -Days 3650)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2)

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
  -Description "Eventalogy QA + architect benchmark + self-improvement loop (every $IntervalHours hours)" -Force | Out-Null

$runsPerDay = [math]::Round(24 / $IntervalHours, 1)
Write-Host "Scheduled task '$TaskName' registered: every $IntervalHours hour(s) (~$runsPerDay runs/day), first run $($startAt.ToString('yyyy-MM-dd HH:mm'))."
Write-Host "Auto-fix: $(if ($AutoFix) { 'ON (clean git tree + opencode CLI required to invoke; prompt always written when faults exist)' } else { 'off (prompt only; enable with -AutoFix)' })"
Write-Host "Log file: $reportsDir\schedule.log"
Write-Host "Inspect: Get-ScheduledTask -TaskName '$TaskName' | Get-ScheduledTaskInfo"
if ($RunNow) {
  Start-ScheduledTask -TaskName $TaskName
  Write-Host "Started '$TaskName' now."
}
