param(
    [string]$FrontendUrl,
    [string]$BackendUrl,
    [ValidateSet('Local','Production')][string]$Mode = 'Production',
    [switch]$Probe,
    [string]$SettingsPath = (Join-Path $PSScriptRoot '../../BE/Doosii.API/appsettings.json')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$settings = Get-Content -LiteralPath $SettingsPath -Raw | ConvertFrom-Json
$localSecrets = @{}
# Match ASP.NET's local precedence without printing any secret values. Production never reads this store.
if ($Mode -eq 'Local' -and $env:APPDATA) {
    $projectPath = Join-Path (Split-Path -Parent $SettingsPath) 'Doosii.API.csproj'
    if (Test-Path -LiteralPath $projectPath) {
        $projectText = Get-Content -LiteralPath $projectPath -Raw
        $idMatch = [regex]::Match($projectText, '<UserSecretsId>([\w.-]+)</UserSecretsId>')
        if ($idMatch.Success) {
            $secretPath = Join-Path $env:APPDATA ("Microsoft/UserSecrets/" + $idMatch.Groups[1].Value + '/secrets.json')
            if (Test-Path -LiteralPath $secretPath) {
                $privateSettings = Get-Content -LiteralPath $secretPath -Raw | ConvertFrom-Json -AsHashtable
                foreach ($key in $privateSettings.Keys) { $localSecrets[$key] = $privateSettings[$key] }
            }
        }
    }
}
function PayOsSetting([string]$key) {
    $fromEnvironment = [Environment]::GetEnvironmentVariable("PayOS__$key")
    if ($null -ne $fromEnvironment) { return $fromEnvironment }
    if ($localSecrets.ContainsKey("PayOS:$key")) { return $localSecrets["PayOS:$key"] }
    return $settings.PayOS.$key
}
$findings = [Collections.Generic.List[object]]::new()
function Finding([string]$check, [bool]$passed, [string]$detail) {
    $findings.Add([pscustomobject]@{ Check = $check; Passed = $passed; Detail = $detail })
}
function PublicOrigin([string]$value) {
    $uri = $null
    if (-not [Uri]::TryCreate($value, [UriKind]::Absolute, [ref]$uri)) { return $null }
    if ($uri.UserInfo -or $uri.Query -or $uri.Fragment) { return $null }
    if ($Mode -eq 'Production' -and ($uri.Scheme -ne 'https' -or $uri.IsLoopback)) { return $null }
    if ($Mode -eq 'Local' -and (-not $uri.IsLoopback -or $uri.Scheme -notin @('http','https'))) { return $null }
    if ($uri.AbsolutePath -ne '/') { return $null }
    return $uri.GetLeftPart([UriPartial]::Authority)
}
foreach ($key in @('ClientId','ApiKey','ChecksumKey')) {
    $value = PayOsSetting $key
    Finding "PayOS:$key" (-not [string]::IsNullOrWhiteSpace($value) -and $value -notmatch 'your-payos') 'Only presence checked; no provider call or values printed. Local reads user-secrets; hosting overrides outside this process are not read.'
}
$frontend = PublicOrigin $FrontendUrl
$backend = PublicOrigin $BackendUrl
Finding 'FrontendOrigin' ([bool]$frontend) "Supply -FrontendUrl as a valid $Mode origin, without a path."
Finding 'BackendOrigin' ([bool]$backend) "Supply -BackendUrl as a valid $Mode origin, without /api."
foreach ($pair in @(@('ReturnUrl','/payment/success'), @('CancelUrl','/payment/cancel'))) {
    $configured = PayOsSetting $pair[0]
    Finding "PayOS:$($pair[0])" ([bool]$frontend -and $configured -ceq "$frontend$($pair[1])") 'Must match the public frontend route. Script does not rewrite settings.'
}
if ($Probe) {
    if (-not $frontend -or -not $backend) { throw 'Valid origins required before probing.' }
    $client = [Net.Http.HttpClient]::new([Net.Http.HttpClientHandler]@{ AllowAutoRedirect = $false })
    $client.Timeout = [TimeSpan]::FromSeconds(15)
    try {
        $response = $client.GetAsync("$frontend/payment/success").GetAwaiter().GetResult()
        Finding 'FrontendReturnRoute' ([int]$response.StatusCode -eq 200) "HTTP $([int]$response.StatusCode); manual SPA verification still required."
        $response.Dispose()
        $response = $client.GetAsync("$backend/api/Payments/order/2147483647/status").GetAwaiter().GetResult()
        Finding 'PaymentAuthentication' ([int]$response.StatusCode -eq 401) "HTTP $([int]$response.StatusCode); expect authentication challenge, no redirects."
        $response.Dispose()
        # Unsigned empty input cannot confirm or alter a payment. No provider API is called.
        $body = [Net.Http.StringContent]::new('{}', [Text.Encoding]::UTF8, 'application/json')
        $response = $client.PostAsync("$backend/api/Payments/webhook", $body).GetAwaiter().GetResult()
        Finding 'WebhookRejectsUnsignedInput' ([int]$response.StatusCode -eq 400) "HTTP $([int]$response.StatusCode); does not prove PayOS registration or signed delivery."
        $body.Dispose(); $response.Dispose()
    } finally { $client.Dispose() }
}
$findings | Format-Table -Wrap
if ($frontend -and $backend) {
    Write-Output "Suggested PayOS__ReturnUrl=$frontend/payment/success"
    Write-Output "Suggested PayOS__CancelUrl=$frontend/payment/cancel"
    if ($Mode -eq 'Production') { Write-Output "Register webhook separately in PayOS: $backend/api/Payments/webhook" }
    else { Write-Output 'Local checks do not establish a public webhook. PayOS requires a public HTTPS tunnel/domain pointing to /api/Payments/webhook.' }
}
if ($findings.Where({ -not $_.Passed }).Count) { exit 1 }
