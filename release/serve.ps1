<#
  Serves the DeezNuts web app from the "app" folder next to this file, on this computer only
  (localhost), and opens it in your default browser. Uses only what Windows already has.
  Close this window to stop it. Your data stays in the browser, on this computer.
#>
param(
  [int]$Port = 5199,
  [string]$Root = (Join-Path $PSScriptRoot 'app'),
  [switch]$NoBrowser
)
$ErrorActionPreference = 'Stop'
$rootPath = (Resolve-Path -LiteralPath $Root).Path.TrimEnd('\')
$url = "http://localhost:$Port/"

$types = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
  '.mjs' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'; '.webmanifest' = 'application/manifest+json'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.ico' = 'image/x-icon'
  '.woff' = 'font/woff'; '.woff2' = 'font/woff2'; '.wasm' = 'application/wasm'; '.txt' = 'text/plain; charset=utf-8'
  '.map' = 'application/json'
}

$listener = New-Object System.Net.HttpListener
# Only localhost: nobody else on the network can reach it.
$listener.Prefixes.Add($url)
try {
  $listener.Start()
} catch {
  # Already running (a second double-click): just open the page that is already being served.
  Write-Host "DeezNuts seems to be running already at $url"
  if (-not $NoBrowser) { Start-Process $url }
  exit 0
}

Write-Host "DeezNuts is running at $url"
Write-Host 'Leave this window open while you use it. Close it to stop.'
if (-not $NoBrowser) { Start-Process $url }

try {
  while ($listener.IsListening) {
    $pending = $listener.GetContextAsync()
    # Poll so Ctrl+C still works while waiting.
    while (-not $pending.AsyncWaitHandle.WaitOne(300)) { }
    $ctx = $pending.GetAwaiter().GetResult()
    $res = $ctx.Response
    try {
      if ($ctx.Request.HttpMethod -notin @('GET', 'HEAD')) { $res.StatusCode = 405; continue }
      $path = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
      if ($path -eq '/') { $path = '/index.html' }
      $candidate = [System.IO.Path]::GetFullPath((Join-Path $rootPath $path.TrimStart('/').Replace('/', '\')))
      # A folder address serves that folder's index.html, like a normal web host.
      if ((Test-Path -LiteralPath $candidate -PathType Container)) { $candidate = Join-Path $candidate 'index.html' }
      # Never serve anything outside the app folder.
      $inside = $candidate.StartsWith($rootPath + '\', [System.StringComparison]::OrdinalIgnoreCase)
      if (-not $inside -or -not (Test-Path -LiteralPath $candidate -PathType Leaf)) { $res.StatusCode = 404; continue }
      $ext = [System.IO.Path]::GetExtension($candidate).ToLowerInvariant()
      $res.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
      $res.Headers.Add('Cache-Control', 'no-cache')
      $bytes = [System.IO.File]::ReadAllBytes($candidate)
      $res.ContentLength64 = $bytes.Length
      if ($ctx.Request.HttpMethod -eq 'GET') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
    } catch {
      try { $res.StatusCode = 400 } catch { }
    } finally {
      $res.Close()
    }
  }
} finally {
  $listener.Stop()
}
