param([switch]$Register, [switch]$DownloadCloudflared)
$ErrorActionPreference = 'Stop'
$taskRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$stateDir = Join-Path $taskRoot '.codex-tmp/payos-tunnel'
New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
$binary = Join-Path $stateDir 'cloudflared.exe'
if (-not (Test-Path -LiteralPath $binary)) {
    if (-not $DownloadCloudflared) { throw 'cloudflared missing. Re-run with -DownloadCloudflared to fetch the official executable into .codex-tmp.' }
    Invoke-WebRequest 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $binary -TimeoutSec 90
}
function ManagedProcess([string]$pidFile, [string]$image, [string]$marker) {
    if (-not (Test-Path -LiteralPath $pidFile)) { return $null }
    $savedPid = 0
    if (-not [int]::TryParse((Get-Content -LiteralPath $pidFile -Raw).Trim(), [ref]$savedPid)) { throw 'Invalid managed PID file.' }
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$savedPid"
    if (-not $process) { return $null }
    if ($process.ExecutablePath -ine $image -or -not $process.CommandLine.Contains($marker)) { throw 'Saved PID belongs to another process; refusing to reuse or stop it.' }
    return $process
}
$node = (Get-Command node).Source
$relayScript = Join-Path $PSScriptRoot 'payos-webhook-relay.mjs'
$relayPidFile = Join-Path $stateDir 'relay.pid'
if (-not (ManagedProcess $relayPidFile $node $relayScript)) {
    $relay = Start-Process -FilePath $node -ArgumentList ('"'+$relayScript+'"') -WorkingDirectory $taskRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $stateDir 'relay.out.log') -RedirectStandardError (Join-Path $stateDir 'relay.err.log') -PassThru
    $relay.Id | Set-Content -LiteralPath $relayPidFile
}
$tunnelPidFile = Join-Path $stateDir 'tunnel.pid'
$existing = ManagedProcess $tunnelPidFile $binary 'http://127.0.0.1:5191'
if (-not $existing) {
    $tunnel = Start-Process -FilePath $binary -ArgumentList @('tunnel','--url','http://127.0.0.1:5191','--no-autoupdate','--protocol','http2','--metrics','127.0.0.1:5192') -WorkingDirectory $taskRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $stateDir 'tunnel.out.log') -RedirectStandardError (Join-Path $stateDir 'tunnel.err.log') -PassThru
    $tunnel.Id | Set-Content -LiteralPath $tunnelPidFile
}
$base = $null
for ($attempt = 0; $attempt -lt 40; $attempt++) {
    $logFile = Join-Path $stateDir 'tunnel.err.log'
    if (Test-Path -LiteralPath $logFile) {
        $log = Get-Content -LiteralPath $logFile -Raw
        $matches = [regex]::Matches($log, 'https://[a-z0-9-]+\.trycloudflare\.com')
        if ($matches.Count -and $log.Contains('Registered tunnel connection')) { $base = $matches[$matches.Count-1].Value; break }
    }
    Start-Sleep -Milliseconds 500
}
if (-not $base) { throw 'Tunnel did not become ready. See .codex-tmp/payos-tunnel/tunnel.err.log; helper processes were left running for inspection.' }
$base | Set-Content -LiteralPath (Join-Path $stateDir 'public-url.txt')
$webhook = $base + '/api/Payments/webhook'
if ($Register) {
    $result = & (Join-Path $PSScriptRoot 'register-payos-webhook.ps1') -WebhookUrl $webhook
    $result | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $stateDir 'registration.json')
    $result
} else { [pscustomobject]@{ WebhookUrl = $webhook; RegisteredByThisRun = $false } }
