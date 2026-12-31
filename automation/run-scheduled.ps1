param(
  [switch]$AutoFix,
  [string]$NodePath = "node"
)

# Wrapper used by the Windows scheduled task. Runs the full automation and
# appends all output to automation/reports/schedule.log.
$ErrorActionPreference = "Continue"
$automationDir = $PSScriptRoot
$repoDir = Split-Path -Parent $automationDir
$reportsDir = Join-Path $automationDir "reports"
if (-not (Test-Path -LiteralPath $reportsDir)) {
  New-Item -ItemType Directory -Path $reportsDir -Force | Out-Null
}
$logFile = Join-Path $reportsDir "schedule.log"
$runner = Join-Path $automationDir "run-automation.mjs"
$stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"

"===== [$stamp] Eventalogy automation run =====" | Out-File -LiteralPath $logFile -Append -Encoding utf8
$nodeArgs = @($runner)
if ($AutoFix) { $nodeArgs += "--auto-fix" }

Push-Location -LiteralPath $repoDir
try {
  & $NodePath @nodeArgs *>> $logFile
  $exitCode = $LASTEXITCODE
} catch {
  "Runner error: $($_.Exception.Message)" | Out-File -LiteralPath $logFile -Append -Encoding utf8
  $exitCode = 2
} finally {
  Pop-Location
}
"===== [$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] exit code $exitCode =====" | Out-File -LiteralPath $logFile -Append -Encoding utf8
exit $exitCode
