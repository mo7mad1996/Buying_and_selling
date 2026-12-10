<#
.SYNOPSIS
  Runs the built dashboard locally and opens it in Chrome/Edge with --kiosk-printing,
  so receipts print straight to the default printer without the print dialog.

.DESCRIPTION
  1. Builds the app if there is no build yet (or when -Build is passed). A deployed copy
     (made by install.bat) has no source code left, only the build, so it never rebuilds.
  2. Starts the production server on http://localhost:<Port>.
  3. Opens the browser in app mode with --kiosk-printing, using its own profile so the
     flag works even if your normal browser is already open.
  4. Turns on automatic receipt printing in that browser (80 mm paper, or -Paper 58 / -Paper a4).
  5. Everything runs in this one console window. When the dashboard is closed, the
     server it started is stopped. If the server is already running, it only opens
     the dashboard and exits.
  6. A second, https server on port <Port>+443 serves this computer's LAN IPv4 address,
     so phones and other devices on the same network can open it (link + QR code in
     Settings). It is https because phones only allow the camera (barcode scanning) on
     secure pages; a self-signed certificate is created in .cert\ for this IP.
     Pass -LocalOnly to keep everything on this computer only.

  Set the receipt printer as the Windows default printer before using it.

.EXAMPLE
  .\start.bat
  .\start.bat -Build
  .\start.bat -Port 4000 -Fullscreen
  .\start.bat -Browser edge
  .\start.bat -Paper 58
  .\start.bat -Paper a4
#>
param(
  [int]$Port = 3000,
  [switch]$Build,
  [switch]$Fullscreen,
  [ValidateSet('auto', 'chrome', 'edge')][string]$Browser = 'auto',
  [ValidateSet('80', '58', 'a4')][string]$Paper = '80',
  [switch]$LocalOnly,
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$serverEntry = Join-Path $root '.output\server\index.mjs'
$url = "http://localhost:$Port"
# Health checks go to 127.0.0.1: "localhost" tries IPv6 first, which an IPv4 listener never answers.
$probeUrl = "http://127.0.0.1:$Port"

function Write-Step($text) { Write-Host "  > $text" -ForegroundColor Cyan }

# ---------------------------------------------------------------- build
$hasSource = Test-Path (Join-Path $root 'nuxt.config.ts')
if (-not $hasSource -and -not (Test-Path $serverEntry)) {
  throw 'The build (.output) is missing and there is no source code to build it. Run install.bat from a fresh copy.'
}
if ($hasSource -and ($Build -or -not (Test-Path $serverEntry))) {
  Write-Step 'Building the app (npm run build)...'
  & npm run build
  if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
}

# ---------------------------------------------------------------- server
function Test-Server {
  try { Invoke-WebRequest -UseBasicParsing -Uri $probeUrl -TimeoutSec 2 | Out-Null; return $true } catch { return $false }
}

# This computer's IPv4 address on the local network: the interface behind the default route.
function Get-LanIPv4 {
  $route = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object RouteMetric | Select-Object -First 1
  if (-not $route) { return $null }
  (Get-NetIPAddress -InterfaceIndex $route.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1).IPAddress
}
function Test-Port([int]$p) {
  $c = New-Object Net.Sockets.TcpClient
  try { return $c.ConnectAsync('127.0.0.1', $p).Wait(1000) -and $c.Connected } catch { return $false } finally { $c.Dispose() }
}

function Start-AppServer([int]$p, [string]$bindHost, [hashtable]$extraEnv) {
  $env:PORT = "$p"
  $env:HOST = $bindHost
  $env:NITRO_HOST = $bindHost
  $env:NUXT_PUBLIC_LAN_URL = if ($lanUrl) { $lanUrl } else { '' }
  $env:NITRO_SSL_CERT = $null; $env:NITRO_SSL_KEY = $null
  foreach ($k in $extraEnv.Keys) { Set-Item "env:$k" $extraEnv[$k] }
  # -NoNewWindow keeps every server in this same console: one window for everything.
  Start-Process -FilePath 'node' -ArgumentList "`"$serverEntry`"" -WorkingDirectory $root -NoNewWindow -PassThru
}

function Wait-Ready($proc, [scriptblock]$ready, [string]$what) {
  $deadline = (Get-Date).AddSeconds(30)
  while (-not (& $ready)) {
    if ($proc.HasExited) { throw "The $what stopped while starting. Run `"npm run build`" and try again." }
    if ((Get-Date) -gt $deadline) { throw "The $what did not answer within 30 seconds." }
    Start-Sleep -Milliseconds 400
  }
}

# Phones only allow the camera on https pages, so the LAN copy is served over https
# (self-signed certificate for this IP). The till itself stays on http://localhost.
$HttpsPort = $Port + 443
$lanIp = if ($LocalOnly) { $null } else { Get-LanIPv4 }
$lanUrl = if ($lanIp) { "https://${lanIp}:$HttpsPort" } else { $null }

$servers = @()
if (Test-Server) {
  Write-Step "The dashboard is already running at $url."
} else {
  Write-Step "Starting the server at $url..."
  $server = Start-AppServer $Port '127.0.0.1' @{}
  $servers += $server
  Wait-Ready $server { Test-Server } 'server'

  if ($lanUrl) {
    Write-Step "Starting the secure network server at $lanUrl..."
    # install.bat bundles the certificate script into lan-cert.cjs, so it runs without node_modules.
    $certScript = Join-Path $PSScriptRoot 'lan-cert.cjs'
    if (-not (Test-Path $certScript)) { $certScript = Join-Path $PSScriptRoot 'lan-cert.mjs' }
    $certDir = (& node $certScript $lanIp | Select-Object -Last 1)
    if ($LASTEXITCODE -ne 0 -or -not $certDir) { throw 'Could not create the network certificate.' }
    $lanServer = Start-AppServer $HttpsPort '0.0.0.0' @{
      NITRO_SSL_CERT = [IO.File]::ReadAllText((Join-Path $certDir 'cert.pem'))
      NITRO_SSL_KEY  = [IO.File]::ReadAllText((Join-Path $certDir 'key.pem'))
    }
    $servers += $lanServer
    Wait-Ready $lanServer { Test-Port $HttpsPort } 'network server'

    Write-Host ''
    Write-Host "  Phones and other devices on this network: $lanUrl" -ForegroundColor Green
    Write-Host '  (QR code in Settings. The first time, the phone warns about the certificate: tap Advanced, then Proceed.)' -ForegroundColor DarkGray
    Write-Host '  (If a phone cannot connect, allow Node.js on Private networks in Windows Firewall.)' -ForegroundColor DarkGray
    Write-Host ''
  }
}
$server = $servers | Select-Object -First 1

if ($NoBrowser) {
  Write-Step "Server ready at $url (no browser opened)."
  if ($servers.Count) { Write-Host "    Stop it with: Stop-Process -Id $(($servers | ForEach-Object Id) -join ',')" }
  return
}

# ---------------------------------------------------------------- browser
$candidates = @{
  chrome = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  )
  edge = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
  )
}
$order = if ($Browser -eq 'auto') { @('chrome', 'edge') } else { @($Browser) }
$exe = $order | ForEach-Object { $candidates[$_] } | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $exe) {
  $servers | ForEach-Object { Stop-Process -Id $_.Id -ErrorAction SilentlyContinue }
  throw 'Neither Chrome nor Edge was found. Install one of them, or pass -Browser chrome|edge.'
}

# A dedicated profile: flags only apply to a fresh browser process, and the
# dashboard data (kept in the browser) stays in this one place for the till.
$profileDir = Join-Path $env:LOCALAPPDATA 'TrueEmit\kiosk-profile'
New-Item -ItemType Directory -Force -Path $profileDir | Out-Null

# ?kiosk=1 tells the app this is the till: print each receipt automatically on $Paper mm paper.
$browserArgs = @(
  '--kiosk-printing',
  "--app=$url/?kiosk=1&paper=$Paper",
  "--user-data-dir=`"$profileDir`"",
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-features=Translate'
)
if ($Fullscreen) { $browserArgs += '--kiosk' }

Write-Step "Opening the dashboard..."
Start-Process -FilePath $exe -ArgumentList $browserArgs | Out-Null

# Server was already running: the dashboard is open, nothing else to do here.
if (-not $server) {
  Write-Host '  Opened. This window will close.' -ForegroundColor Green
  Start-Sleep -Seconds 2
  return
}

Write-Host ''
Write-Host '  Ready. Receipts print straight to the default printer.' -ForegroundColor Green
Write-Host '  Keep this window open. Closing the dashboard (or this window) stops the server.' -ForegroundColor DarkGray
Write-Host ''

# The dashboard is "open" while any browser process uses the kiosk profile.
$exeName = Split-Path -Leaf $exe
function Test-Dashboard {
  @(Get-CimInstance Win32_Process -Filter "Name='$exeName'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*$profileDir*" }).Count -gt 0
}

try {
  Start-Sleep -Seconds 3
  while ((Test-Dashboard) -and -not $server.HasExited) { Start-Sleep -Seconds 2 }
} finally {
  $running = @($servers | Where-Object { -not $_.HasExited })
  if ($running.Count) {
    Write-Step 'Dashboard closed, stopping the server...'
    $running | ForEach-Object { Stop-Process -Id $_.Id -ErrorAction SilentlyContinue }
  }
}
