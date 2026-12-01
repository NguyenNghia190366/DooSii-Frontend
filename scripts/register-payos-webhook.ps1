param(
    [Parameter(Mandatory)][string]$WebhookUrl,
    [string]$SettingsPath = (Join-Path $PSScriptRoot '../../BE/Doosii.API/appsettings.json')
)
$ErrorActionPreference = 'Stop'
$uri = $null
if (-not [Uri]::TryCreate($WebhookUrl, [UriKind]::Absolute, [ref]$uri) -or $uri.Scheme -ne 'https' -or $uri.IsLoopback -or $uri.AbsolutePath -cne '/api/Payments/webhook' -or $uri.UserInfo -or $uri.Query -or $uri.Fragment) {
    throw 'Expected a public HTTPS URL ending exactly in /api/Payments/webhook.'
}
$settings = Get-Content -LiteralPath $SettingsPath -Raw | ConvertFrom-Json
$clientId = [Environment]::GetEnvironmentVariable('PayOS__ClientId')
$apiKey = [Environment]::GetEnvironmentVariable('PayOS__ApiKey')
if ([string]::IsNullOrWhiteSpace($clientId)) { $clientId = $settings.PayOS.ClientId }
if ([string]::IsNullOrWhiteSpace($apiKey)) { $apiKey = $settings.PayOS.ApiKey }
if ([string]::IsNullOrWhiteSpace($clientId) -or [string]::IsNullOrWhiteSpace($apiKey)) { throw 'PayOS credentials missing. Values are not logged.' }
$body = @{ webhookUrl = $uri.AbsoluteUri } | ConvertTo-Json -Compress
try {
    # This is the only external destination receiving the PayOS API credentials.
    $result = Invoke-RestMethod -Method Post -Uri 'https://api-merchant.payos.vn/confirm-webhook' -Headers @{ 'x-client-id' = $clientId; 'x-api-key' = $apiKey } -ContentType 'application/json' -Body $body -TimeoutSec 30
} catch { throw 'PayOS webhook registration request failed. Check channel credentials and public relay availability; response contents are not logged.' }
finally { $apiKey = $null; $clientId = $null; $settings = $null }
if ($result.code -ne '00') { throw "PayOS rejected webhook registration (code $($result.code)); no bank details are logged." }
if ($result.data.webhookUrl -cne $uri.AbsoluteUri) { throw 'PayOS returned a different webhook URL; verify the channel in the dashboard.' }
[pscustomobject]@{ Confirmed = $true; WebhookUrl = $result.data.webhookUrl; ConfirmedAtUtc = [DateTime]::UtcNow.ToString('o') }
