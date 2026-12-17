#Requires -Version 5.1
[CmdletBinding()]
param(
    [switch]$Stop,
    [string]$CloudflaredPath,
    [ValidateRange(1024, 65535)]
    [int]$Port = 3000
)

$ErrorActionPreference = 'Stop'
$stopFile = Join-Path $PSScriptRoot '.account-uploader-tunnel.stop'
if ($Stop) {
    New-Item -Path $stopFile -ItemType File -Force | Out-Null
    return
}
if (Test-Path -LiteralPath $stopFile) { Remove-Item -LiteralPath $stopFile }

$nodePath = Get-Command node.exe -CommandType Application | Select-Object -First 1 -ExpandProperty Source
$curlPath = Get-Command curl.exe -CommandType Application | Select-Object -First 1 -ExpandProperty Source
if (!$CloudflaredPath) {
    $CloudflaredPath = Get-Command cloudflared.exe -CommandType Application | Select-Object -First 1 -ExpandProperty Source
}
$CloudflaredPath = (Resolve-Path -LiteralPath $CloudflaredPath).ProviderPath

$env:PORT = [string]$Port
$env:UPLOADER_TUNNEL_ENABLED = '1'
$origin = "http://127.0.0.1:$Port"
$appProcess = $null
$tunnelProcess = $null

try {
    $appProcess = Start-Process -FilePath $nodePath -ArgumentList 'apps/server/dist/main.js' `
        -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $PSScriptRoot 'uploader.stdout.log') `
        -RedirectStandardError (Join-Path $PSScriptRoot 'uploader.stderr.log')

    $deadline = (Get-Date).AddSeconds(15)
    do {
        if (Test-Path -LiteralPath $stopFile) { return }
        if ($appProcess.HasExited) { throw 'Account Uploader failed to start. See uploader.stderr.log.' }
        $headers = & $curlPath --silent --noproxy '*' --max-time 2 --dump-header - --output NUL $origin
        if (!$headers) { Start-Sleep -Milliseconds 200 }
    } until ($headers -or (Get-Date) -ge $deadline)

    if ($appProcess.HasExited -or !($headers -match '^HTTP/1\.1 401\b') -or
        !($headers -match '^WWW-Authenticate: Basic realm="Account Uploader"')) {
        throw 'Account Uploader did not return the expected login challenge. Tunnel startup cancelled.'
    }

    $tunnelProcess = Start-Process -FilePath $CloudflaredPath `
        -ArgumentList @('tunnel', '--no-autoupdate', '--metrics', '127.0.0.1:0', '--url', $origin) `
        -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $PSScriptRoot 'tunnel.stdout.log') `
        -RedirectStandardError (Join-Path $PSScriptRoot 'tunnel.stderr.log')

    while (!$appProcess.HasExited -and !$tunnelProcess.HasExited) {
        if (Test-Path -LiteralPath $stopFile) { return }
        Start-Sleep -Seconds 1
    }
    throw 'Account Uploader or cloudflared exited. See the log files in the project directory.'
} finally {
    foreach ($process in @($tunnelProcess, $appProcess)) {
        if ($process -and !$process.HasExited) {
            Stop-Process -InputObject $process -ErrorAction SilentlyContinue
        }
    }
}
