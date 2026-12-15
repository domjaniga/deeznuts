<#
  One command to open early access (plan M21): makes your key (once), an admin code for you and a
  code per friend, commits apps/web/public/access.json and pushes main so the site updates.

    powershell -File scripts/go-live.ps1 -Friends "Alex,Sam"

  Run it again later with new names to add more people; it never replaces your key.
  -Admin  also make a new admin code for you (always done the first time).   -NoPush  do everything except push.   -Days 30  how long a friend's code lasts (0 = never).
#>
param(
  [string[]]$Friends = @(),
  [int]$Days = 30,
  [string]$Dir = (Join-Path $HOME '.deeznuts-access'),
  [switch]$Admin,
  [switch]$NoPush
)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$access = 'node scripts/access.mjs'

if ((git branch --show-current) -ne 'main') { git switch main; if ($LASTEXITCODE) { throw 'Could not switch to main.' } }
if (git status --porcelain -- . ':!apps/web/public/access.json') { throw 'You have uncommitted changes. Commit or stash them first.' }

$firstTime = -not (Test-Path (Join-Path $Dir 'keys.json'))
if ($firstTime) { node scripts/access.mjs keygen --dir $Dir }

function Get-Code([string]$name, [string]$role, [int]$days) {
  $args2 = @('scripts/access.mjs', 'issue', '--name', $name, '--role', $role, '--dir', $Dir)
  if ($days -gt 0) { $args2 += @('--days', $days) }
  (node @args2 | Select-Object -Last 1)
}

$codes = [ordered]@{}
if ($firstTime -or $Admin) { $codes['YOU (admin, never expires)'] = Get-Code 'Owner' 'admin' 0 }
# `powershell -File` hands over "Alex","Sam" as one string, so split on commas too.
foreach ($f in ($Friends -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })) { $codes[$f] = Get-Code $f 'tester' $Days }

git add apps/web/public/access.json
git commit -m "chore: publish early access config" | Out-Null
if ($LASTEXITCODE) { throw "Commit failed (see the check output above). Nothing was pushed; fix it and run again with -Admin to get new codes." }
if (-not $NoPush) { git push origin main; if ($LASTEXITCODE) { throw 'Push failed.' } }

Write-Host ''
Write-Host '=== CODES (send each person only their own) ===' -ForegroundColor Green
foreach ($k in $codes.Keys) { Write-Host "`n$k" -ForegroundColor Yellow; Write-Host $codes[$k] }
Write-Host ''
Write-Host "Your key is in $Dir. BACK IT UP somewhere safe (cloud drive or USB); if it is lost every code stops working." -ForegroundColor Red
if ($NoPush) { Write-Host 'Not pushed (-NoPush). Run: git push origin main' }
