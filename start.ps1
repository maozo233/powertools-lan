param(
  [int]$Port = 0,
  [switch]$NoAuth,
  [switch]$Setup,
  [switch]$Tray
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

if ($Tray) {
  Start-Process "wscript.exe" -ArgumentList "`"$Root\Powertools-LAN.vbs`""
  exit 0
}

$argsList = @("$Root\bin\powertools-lan.mjs")
if ($Setup) { $argsList += "--setup" }
if ($Port -gt 0) { $argsList += @("--port", "$Port") }
if ($NoAuth) { $argsList += "--no-auth" }

& node @argsList
