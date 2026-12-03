param(
  [switch]$Sign,
  [switch]$Package,
  [string]$CertSubject = "CN=maozo233"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$proj = Join-Path $PSScriptRoot "WebViewHost\PowertoolsLan.csproj"
$publishDir = Join-Path $PSScriptRoot "WebViewHost\bin\Release\net10.0-windows\win-x64\publish"
$outExe = Join-Path $root "Powertools-LAN.exe"

Write-Host "Publishing native WebView2 host (Release win-x64)..."
dotnet publish $proj -c Release -r win-x64 --no-self-contained -o $publishDir | Out-Host
if ($LASTEXITCODE -ne 0) {
  throw "dotnet publish failed with exit code $LASTEXITCODE"
}

$builtExe = Join-Path $publishDir "Powertools-LAN.exe"
if (-not (Test-Path $builtExe)) {
  throw "Published exe not found: $builtExe"
}

Copy-Item -Path $builtExe -Destination $outExe -Force
Write-Host "Built native WebView2 app: $outExe ($([Math]::Round((Get-Item $outExe).Length / 1KB, 1)) KB)"

$usedCert = $null
if ($Sign) {
  $cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.Subject -eq $CertSubject -and $_.NotAfter -gt (Get-Date) } | Sort-Object NotAfter -Descending | Select-Object -First 1
  if (-not $cert) {
    Write-Host "Creating local SHA-256 Code Signing certificate ($CertSubject)..."
    $cert = New-SelfSignedCertificate `
      -Type CodeSigningCert `
      -Subject $CertSubject `
      -FriendlyName "Agy Powertools LAN Code Signing" `
      -CertStoreLocation "Cert:\CurrentUser\My" `
      -HashAlgorithm SHA256 `
      -KeyLength 3072 `
      -NotAfter (Get-Date).AddYears(3)
  }
  $usedCert = $cert
  Start-Sleep -Milliseconds 500
  Write-Host "Signing $outExe with SHA-256 Authenticode..."
  $sig = Set-AuthenticodeSignature -FilePath $outExe -Certificate $cert -HashAlgorithm SHA256 -TimestampServer "http://timestamp.digicert.com"
  if ($sig.Status -eq "UnknownError") {
    # Fallback without external timestamp if offline
    $sig = Set-AuthenticodeSignature -FilePath $outExe -Certificate $cert -HashAlgorithm SHA256
  }
  Write-Host ("Signature Status=" + $sig.Status + " Thumbprint=" + $cert.Thumbprint)
}

if ($Package) {
  $distRoot = Join-Path $root "dist"
  $stageDir = Join-Path $distRoot "Powertools-LAN-win-x64"
  $zipPath = Join-Path $distRoot "Powertools-LAN-win-x64.zip"
  if (Test-Path $stageDir) { Remove-Item -Path $stageDir -Recurse -Force }
  if (Test-Path $zipPath) { Remove-Item -Path $zipPath -Force }
  New-Item -ItemType Directory -Path $stageDir -Force | Out-Null

  Copy-Item -Path $outExe -Destination (Join-Path $stageDir "Powertools-LAN.exe") -Force
  Copy-Item -Path (Join-Path $root "package.json") -Destination (Join-Path $stageDir "package.json") -Force
  if (Test-Path (Join-Path $root "README.md")) {
    Copy-Item -Path (Join-Path $root "README.md") -Destination (Join-Path $stageDir "README.md") -Force
  }
  if (Test-Path (Join-Path $root "README.en.md")) {
    Copy-Item -Path (Join-Path $root "README.en.md") -Destination (Join-Path $stageDir "README.en.md") -Force
  }
  Copy-Item -Path (Join-Path $root "bin") -Destination (Join-Path $stageDir "bin") -Recurse -Force
  Copy-Item -Path (Join-Path $root "src") -Destination (Join-Path $stageDir "src") -Recurse -Force
  Copy-Item -Path (Join-Path $root "public") -Destination (Join-Path $stageDir "public") -Recurse -Force

  if ($usedCert) {
    $cerPath = Join-Path $distRoot "Powertools-LAN-CodeSigning.cer"
    Export-Certificate -Cert $usedCert -FilePath $cerPath -Force | Out-Null
    Write-Host "Exported public certificate: $cerPath"
  }

  Compress-Archive -Path (Join-Path $stageDir "*") -DestinationPath $zipPath -CompressionLevel Optimal -Force

  $exeHash = (Get-FileHash -Path $outExe -Algorithm SHA256).Hash
  $zipHash = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash
  $sumText = "$exeHash  Powertools-LAN.exe`r`n$zipHash  Powertools-LAN-win-x64.zip`r`n"
  Set-Content -Path (Join-Path $distRoot "SHA256SUMS.txt") -Value $sumText -Encoding Ascii

  Write-Host "Packaged release ZIP: $zipPath ($([Math]::Round((Get-Item $zipPath).Length / 1KB, 1)) KB)"
  Write-Host "SHA256 (EXE): $exeHash"
  Write-Host "SHA256 (ZIP): $zipHash"
}
