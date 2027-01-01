param(
  [string]$TaskName = "EventalogyQA",
  [int]$IntervalHours = 4,
  [string]$NodePath = "",
  [int]$TimeoutMinutes = 25,
  [switch]$AutoFix,
  [switch]$RunNow,
  [switch]$RunWhetherLoggedOn,
  [switch]$Uninstall
)

# Registers (or removes) a Windows Scheduled Task that runs
# automation/run-scheduled.ps1 -> node automation/run-automation.mjs every
# $IntervalHours hours (default 4 h = 6 runs/day).
#
# The wrapper enforces a hard timeout ($TimeoutMinutes, default 25 min), uses a
# lock file to avoid overlapping runs, writes UTF-8 per-run logs under
# automation/reports/logs/ and run start/end records under automation/reports/runs/.
#
# Usage (PowerShell):
#   .\automation\install-schedule.ps1
#   .\automation\install-schedule.ps1 -AutoFix -RunNow
#   .\automation\install-schedule.ps1 -IntervalHours 6 -TimeoutMinutes 25 -TaskName "EventalogyQA"
#   .\automation\install-schedule.ps1 -RunWhetherLoggedOn   # needs Administrator
#   .\automation\install-schedule.ps1 -Uninstall
#
# Run as Administrator if Windows refuses to register a task for your account.

$ErrorActionPreference = "Stop"
$automationDir = $PSScriptRoot
$repoDir = Split-Path -Parent $automationDir
$wrapper = Join-Path $automationDir "run-scheduled.ps1"

if ($Uninstall) {
  $existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  if ($existing) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host "Removed scheduled task '$TaskName'."
  } else {
    Write-Host "Scheduled task '$TaskName' was not registered."
  }
  exit 0
}

if ($IntervalHours -lt 1 -or $IntervalHours -gt 24) {
  throw "IntervalHours must be between 1 and 24 (default 4 = six runs per day)."
}
if ($TimeoutMinutes -lt 5 -or $TimeoutMinutes -gt 180) {
  throw "TimeoutMinutes must be between 5 and 180 (default 25)."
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
foreach ($dir in @($reportsDir, (Join-Path $reportsDir "runs"), (Join-Path $reportsDir "logs"))) {
  if (-not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
  }
}

$argList = "-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$wrapper`" -NodePath `"$NodePath`" -TimeoutMinutes $TimeoutMinutes"
if ($AutoFix) { $argList += " -AutoFix" }

$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $argList -WorkingDirectory $repoDir
$startAt = (Get-Date).AddMinutes(2)
$trigger = New-ScheduledTaskTrigger -Once -At $startAt `
  -RepetitionInterval (New-TimeSpan -Hours $IntervalHours) `
  -RepetitionDuration (New-TimeSpan -Days 3650)
# Do not stop on battery/idle changes (a classic cause of 0xC000013A aborts),
# and give the OS-level limit some headroom over the wrapper's own hard timeout.
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit (New-TimeSpan -Minutes ($TimeoutMinutes + 5)) `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -DontStopOnIdleEnd

$registerParams = @{
  TaskName    = $TaskName
  Action      = $action
  Trigger     = $trigger
  Settings    = $settings
  Description = "Eventalogy QA + architect benchmark + self-improvement loop (every $IntervalHours hours, timeout $TimeoutMinutes min)"
  Force       = $true
}

if ($RunWhetherLoggedOn) {
  $principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType S4U -RunLevel Limited
  $registerParams.Principal = $principal
}

try {
  Register-ScheduledTask @registerParams | Out-Null
} catch {
  if ($RunWhetherLoggedOn) {
    throw "Could not register task as 'run whether logged on or not' (S4U needs Administrator). Re-run PowerShell as Administrator or omit -RunWhetherLoggedOn. Details: $($_.Exception.Message)"
  }
  throw
}

$runsPerDay = [math]::Round(24 / $IntervalHours, 1)
Write-Host "Scheduled task '$TaskName' registered: every $IntervalHours hour(s) (~$runsPerDay runs/day), first run $($startAt.ToString('yyyy-MM-dd HH:mm')), timeout $TimeoutMinutes min."
Write-Host "Wrapper: $wrapper"
Write-Host "Auto-fix: $(if ($AutoFix) { 'ON (writes FIX_PROMPT.md; invokes opencode in a dedicated auto/fix-* worktree only when tracked files are clean)' } else { 'off (prompt only; enable with -AutoFix)' })"
Write-Host "Principal: $(if ($RunWhetherLoggedOn) { 'S4U - runs whether user is logged on or not' } else { 'Interactive - runs while user is logged on' })"
Write-Host "Logs: $reportsDir\schedule.log , per-run logs in $reportsDir\logs\ , run records in $reportsDir\runs\"
Write-Host "Inspect: Get-ScheduledTask -TaskName '$TaskName' | Get-ScheduledTaskInfo"
if ($RunNow) {
  Start-ScheduledTask -TaskName $TaskName
  Write-Host "Started '$TaskName' now."
}
