<#
.SYNOPSIS
  Runs plan tasks from docs/plan/QUEUE.md one at a time, each in its own headless Claude session.

.DESCRIPTION
  For every loop: take the first unchecked task, run `claude -p` for it, then check that exactly
  the expected happened (HEAD moved, branch unchanged, working tree clean, queue file untouched).
  On success the task is ticked and that change committed; on any doubt the script stops.
  It does not push, does not switch branches and does not bypass permission prompts. A session can
  only run what .claude/settings.json allows plus file edits; anything else makes it stop and explain.

.PARAMETER MaxTasks        Most tasks to run in this invocation (default 3).
.PARAMETER BudgetPerTask   Spending limit per task in USD, passed to claude (default 3.0).
.PARAMETER DryRun          Print the task and the command, run nothing, change nothing.
.PARAMETER TimeoutMinutes  Wall-clock limit per task; a session still running then is killed (default 45).
.PARAMETER AllowMain      Allow running while main or master is checked out (refused by default).
#>
[CmdletBinding()]
param(
    [int]$MaxTasks = 3,
    [double]$BudgetPerTask = 3.0,
    [switch]$DryRun,
    [switch]$AllowMain,
    [double]$TimeoutMinutes = 45,
    [string]$QueueFile,
    [string]$LogDir,
    [string]$ClaudeExe = 'claude'
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'queue-lib.ps1')
if (-not $QueueFile) { $QueueFile = Join-Path $repo 'docs\plan\QUEUE.md' }
if (-not $LogDir) { $LogDir = Join-Path $repo 'logs' }
Set-Location $repo
$utf8 = New-Object Text.UTF8Encoding $false

function Stop-Queue {
    param([string]$TaskId, [string]$Reason, [string]$Log)
    Write-Host ''
    Write-Host "STOPPED at $TaskId : $Reason" -ForegroundColor Red
    if ($Log) { Write-Host "Read the log: $Log" }
    Write-Host 'Nothing was pushed. Inspect with: git status ; git log --oneline -5'
    exit 1
}

function Get-Git {
    param([string[]]$GitArgs)
    $out = & git @GitArgs
    if ($LASTEXITCODE -ne 0) { throw "git $($GitArgs -join ' ') failed" }
    return $out
}

$pending = @(Get-PendingTasks -Path $QueueFile)
if ($pending.Count -eq 0) { Write-Host 'Queue is empty: every task is ticked.'; exit 0 }
$cliArgs = Get-ClaudeArgs -Budget $BudgetPerTask

if ($DryRun) {
    $first = $pending[0]
    $count = [Math]::Min($MaxTasks, $pending.Count)
    Write-Host "DRY RUN: would run $count task(s): $(($pending | Select-Object -First $count) -join ', ')"
    Write-Host "First task: $first"
    Write-Host "Command: $ClaudeExe $($cliArgs -join ' ')   (prompt on stdin, output to $(Join-Path $LogDir "$first.log"))"
    Write-Host 'Prompt:'
    Write-Host (Get-ClaudePrompt -TaskId $first)
    Write-Host 'Worst case for this run: ' -NoNewline
    Write-Host ("{0} tasks x {1} USD = {2} USD" -f $count, $BudgetPerTask.ToString('0.0##', [Globalization.CultureInfo]::InvariantCulture), ($count * $BudgetPerTask).ToString('0.0##', [Globalization.CultureInfo]::InvariantCulture))
    exit 0
}

# Preconditions
$cmd = Get-Command $ClaudeExe -ErrorAction SilentlyContinue
if (-not $cmd) { Stop-Queue -TaskId '(start)' -Reason "'$ClaudeExe' was not found on PATH. Install Claude Code or pass -ClaudeExe <path>." }
$claudePath = $cmd.Source
if ($claudePath -like '*.ps1') { Stop-Queue -TaskId '(start)' -Reason 'Point -ClaudeExe at claude.exe or claude.cmd, not a .ps1 shim.' }
$help = (& $claudePath --help | Out-String)
$missingFlags = @(Test-ClaudeFlags -HelpText $help)
if ($missingFlags.Count -gt 0) { Stop-Queue -TaskId '(start)' -Reason "This claude version does not list: $($missingFlags -join ', '). Update Claude Code or adjust queue-lib.ps1." }

$status = (& $claudePath auth status | Out-String)
if (-not (Test-ClaudeSignedIn -StatusText $status)) { Stop-Queue -TaskId '(start)' -Reason 'claude is not signed in. Run: claude auth login (or set ANTHROPIC_API_KEY), then try again.' }

$branch = (Get-Git @('rev-parse', '--abbrev-ref', 'HEAD') | Select-Object -First 1).Trim()
if (($branch -eq 'main' -or $branch -eq 'master') -and -not $AllowMain) {
    Stop-Queue -TaskId '(start)' -Reason "Branch is '$branch'. Check out a work branch first (unattended commits should never land on main)."
}
if (@(Get-Git @('status', '--porcelain')).Count -gt 0) {
    Stop-Queue -TaskId '(start)' -Reason 'The working tree is not clean. Commit or stash your changes first.'
}

New-Item -ItemType Directory -Force $LogDir | Out-Null
$done = 0
for ($i = 1; $i -le $MaxTasks; $i++) {
    $task = Get-NextTask -Path $QueueFile
    if ($null -eq $task) { Write-Host 'Queue is empty: every task is ticked.'; break }

    $head0 = (Get-Git @('rev-parse', 'HEAD') | Select-Object -First 1).Trim()
    $log = Join-Path $LogDir "$task.log"
    $promptFile = Join-Path $LogDir "$task.prompt.txt"
    $outFile = Join-Path $LogDir "$task.out.tmp"
    $errFile = Join-Path $LogDir "$task.err.tmp"
    [IO.File]::WriteAllText($promptFile, (Get-ClaudePrompt -TaskId $task), $utf8)

    Write-Host ("[{0}/{1}] {2}: starting at {3}" -f $i, $MaxTasks, $task, (Get-Date -Format 'HH:mm:ss'))
    $proc = Start-Process -FilePath $claudePath -ArgumentList $cliArgs -WorkingDirectory $repo `
        -RedirectStandardInput $promptFile -RedirectStandardOutput $outFile -RedirectStandardError $errFile `
        -NoNewWindow -PassThru
    $null = $proc.Handle   # keep the handle so ExitCode is readable after WaitForExit
    $finished = $proc.WaitForExit([int]($TimeoutMinutes * 60000))
    if (-not $finished) { & taskkill /PID $proc.Id /T /F | Out-Null; $proc.WaitForExit(10000) | Out-Null }
    $combined = [IO.File]::ReadAllText($outFile, $utf8) + "`r`n--- stderr ---`r`n" + [IO.File]::ReadAllText($errFile, $utf8) + "`r`n--- exit code $($proc.ExitCode) ---`r`n"
    [IO.File]::WriteAllText($log, $combined, $utf8)
    Remove-Item $outFile, $errFile, $promptFile -ErrorAction SilentlyContinue

    # Verify what happened
    if (-not $finished) { Stop-Queue -TaskId $task -Reason ("timed out after {0} minutes (session killed)" -f $TimeoutMinutes) -Log $log }
    if ($proc.ExitCode -ne 0) { Stop-Queue -TaskId $task -Reason "claude exited with code $($proc.ExitCode)" -Log $log }
    $branchNow = (Get-Git @('rev-parse', '--abbrev-ref', 'HEAD') | Select-Object -First 1).Trim()
    if ($branchNow -ne $branch) { Stop-Queue -TaskId $task -Reason "Branch changed from '$branch' to '$branchNow'" -Log $log }
    $head1 = (Get-Git @('rev-parse', 'HEAD') | Select-Object -First 1).Trim()
    if ($head1 -eq $head0) { Stop-Queue -TaskId $task -Reason 'No commit was made (the task was probably blocked; the log says why)' -Log $log }
    if (@(Get-Git @('status', '--porcelain')).Count -gt 0) { Stop-Queue -TaskId $task -Reason 'The working tree is not clean after the session' -Log $log }
    $queueRel = (Resolve-Path -Relative $QueueFile) -replace '^\.\\', ''
    if (@(Get-Git @('diff', '--name-only', $head0, $head1, '--', $queueRel)).Count -gt 0) {
        Stop-Queue -TaskId $task -Reason 'The session changed the queue file, which only this script may do' -Log $log
    }

    Set-TaskDone -Path $QueueFile -TaskId $task
    Get-Git @('add', '--', $queueRel) | Out-Null
    Get-Git @('commit', '-q', '-m', "chore(queue): tick $task") | Out-Null
    $done++
    Write-Host ("[{0}/{1}] {2}: done, {3} commit(s) added. Log: {4}" -f $i, $MaxTasks, $task, @(Get-Git @('rev-list', "$head0..HEAD")).Count, $log) -ForegroundColor Green
}
Write-Host "Finished: $done task(s) completed. Review with: git log --stat $branch -$($done * 2 + 1)"