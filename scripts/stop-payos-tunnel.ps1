$ErrorActionPreference = 'Stop'
$taskRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$stateDir = Join-Path $taskRoot '.codex-tmp/payos-tunnel'
$node = (Get-Command node).Source
$targets = @(
    @{ PidFile = 'tunnel.pid'; Image = (Join-Path $stateDir 'cloudflared.exe'); Marker = 'http://127.0.0.1:5191' },
    @{ PidFile = 'relay.pid'; Image = $node; Marker = (Join-Path $PSScriptRoot 'payos-webhook-relay.mjs') }
)
foreach ($target in $targets) {
    $pidPath = Join-Path $stateDir $target.PidFile
    if (-not (Test-Path -LiteralPath $pidPath)) { continue }
    $savedPid = 0
    if (-not [int]::TryParse((Get-Content -LiteralPath $pidPath -Raw).Trim(), [ref]$savedPid)) { throw 'Invalid PID file; no process stopped.' }
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$savedPid"
    if (-not $process) { continue }
    if ($process.ExecutablePath -ine $target.Image -or -not $process.CommandLine.Contains($target.Marker)) { throw 'PID is not the expected project helper; refusing to stop it.' }
    Stop-Process -Id $savedPid
    Write-Output "Stopped managed webhook helper PID $savedPid"
}
Write-Output 'Tunnel stopped. PayOS still points to the previous URL; restart with -Register before testing payment again.'
