# Helpers for scripts/run-queue.ps1 (Windows PowerShell 5.1 compatible, ASCII only).
# Kept separate so the queue logic can be tested without starting any Claude session.

$script:TaskLine = '^- \[ \] (M\d+\.\d+)\s*$'

# All unchecked task ids in file order. Only a line that is exactly "- [ ] M<n>.<n>" counts, so
# prose or a malformed line can never reach the prompt or the command line.
function Get-PendingTasks {
    param([Parameter(Mandatory = $true)][string]$Path)
    $text = [IO.File]::ReadAllText($Path, (New-Object Text.UTF8Encoding $false))
    $ids = @()
    foreach ($line in ($text -split "`r?`n")) {
        $m = [regex]::Match($line, $script:TaskLine)
        if ($m.Success) { $ids += $m.Groups[1].Value }
    }
    return $ids
}

function Get-NextTask {
    param([Parameter(Mandatory = $true)][string]$Path)
    $ids = @(Get-PendingTasks -Path $Path)
    if ($ids.Count -eq 0) { return $null }
    return $ids[0]
}

# Tick one task. Keeps the file's line endings and writes UTF-8 without a BOM
# (scripts/check-encoding.mjs rejects a BOM).
function Set-TaskDone {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$TaskId
    )
    if ($TaskId -notmatch '^M\d+\.\d+$') { throw "Not a task id: $TaskId" }
    $enc = New-Object Text.UTF8Encoding $false
    $text = [IO.File]::ReadAllText($Path, $enc)
    $pattern = '(?m)^- \[ \] ' + [regex]::Escape($TaskId) + '(?=\r?$)'
    if (-not [regex]::IsMatch($text, $pattern)) { throw "Task $TaskId is not an unchecked line in $Path" }
    $updated = [regex]::Replace($text, $pattern, "- [x] $TaskId")
    [IO.File]::WriteAllText($Path, $updated, $enc)
}

# Arguments for one headless session. The prompt is sent on stdin, so it needs no quoting.
function Get-ClaudeArgs {
    param([Parameter(Mandatory = $true)][double]$Budget)
    $b = $Budget.ToString('0.0##', [Globalization.CultureInfo]::InvariantCulture)
    return @('-p', '--permission-mode', 'acceptEdits', '--max-budget-usd', $b)
}

function Get-ClaudePrompt {
    param([Parameter(Mandatory = $true)][string]$TaskId)
    $lines = @(
        "You are running unattended as a queue worker in this repository. Do plan task $TaskId, exactly as CLAUDE.md says.",
        '',
        '1. Read CLAUDE.md first.',
        "2. Read only the row for $TaskId in docs/plan/STUDY_APP_PLAN.md (section 9) and the test IDs listed for it (task to test map in docs/plan/STUDY_APP_TEST_PLAN.md, section 19). Do not read or build other tasks.",
        '3. Write the tests first and see them fail for the right reason. Then implement the smallest thing that passes.',
        '4. `pnpm run check` must be green. Update CHANGELOG.md (and help tips / user guide if the task has UI).',
        "5. Make exactly one commit with `git add <your files>` (never add everything) and the message format `$TaskId: <summary>`.",
        '6. Do not push, do not switch or create branches, do not use --no-verify, do not touch docs/plan/QUEUE.md.',
        '',
        'If you are blocked (the plan is unclear or wrong, a dependency is missing, a command is not permitted, a check fails and you cannot fix it, or a decision is the user''s to make), stop. Make no commit, and finish with a short explanation of what blocks you and what you tried. Do not guess.'
    )
    return ($lines -join "`n")
}

# Names of the required claude flags that the help text does not mention.
function Test-ClaudeFlags {
    param([Parameter(Mandatory = $true)][string]$HelpText)
    $missing = @()
    foreach ($flag in @('--print', '--permission-mode', '--max-budget-usd')) {
        if ($HelpText.IndexOf($flag, [StringComparison]::Ordinal) -lt 0) { $missing += $flag }
    }
    return $missing
}

# True when `claude auth status` reports a signed-in account. Unreadable output counts as not signed in.
function Test-ClaudeSignedIn {
    param([Parameter(Mandatory = $true)][string]$StatusText)
    return ($StatusText -match '"loggedIn"\s*:\s*true')
}
