param([switch]$Clean)
$ErrorActionPreference = 'Stop'
$RelayRoot = $PSScriptRoot
$RepoRoot = Split-Path -Parent $RelayRoot
Push-Location $RepoRoot
function Invoke-BuildStep([string]$Command) {
    & $env:ComSpec /d /c $Command
    if ($LASTEXITCODE -ne 0) { throw "Build step failed ($LASTEXITCODE): $Command" }
}
try {
    if ($Clean) {
        Remove-Item -Recurse -Force (Join-Path $RelayRoot 'dist-portable') -ErrorAction SilentlyContinue
        Remove-Item -Recurse -Force (Join-Path $RelayRoot 'src-tauri/target') -ErrorAction SilentlyContinue
    }
    Invoke-BuildStep 'npm ci'
    Invoke-BuildStep 'npm --prefix relay-host ci'
    Invoke-BuildStep 'npm --prefix relay-host/payload/pcem-relay ci'
    Invoke-BuildStep 'npm run generate:notices'
    Invoke-BuildStep 'npm run build:relay-host'
    $Staging = Join-Path $RepoRoot 'src-tauri/windows/relay-host-bundle'
    $Output = Join-Path $RelayRoot 'dist-portable/RelayHost'
    Remove-Item -Recurse -Force $Output -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force $Output | Out-Null
    Copy-Item -Path (Join-Path $Staging '*') -Destination $Output -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'third_party/generated-notices') -Destination (Join-Path $Output 'dependency-notices') -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $RepoRoot 'third_party/sources') -Destination (Join-Path $Output 'sources') -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $RelayRoot 'README-PORTABLE.txt') -Destination (Join-Path $Output 'README.txt') -Force
    $Archive = Join-Path $RelayRoot 'dist-portable/RelayHost-portable.zip'
    Compress-Archive -LiteralPath $Output -DestinationPath $Archive -Force
    Write-Host "Built unsigned Relay Host: $Archive"
} finally { Pop-Location }
