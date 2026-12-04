param(
    [switch]$SdkOnly,
    [string]$SevenZipPath,
    [string]$CacheDirectory
)
$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$Manifest = Get-Content -LiteralPath (Join-Path $RepoRoot 'third_party/dependencies.json') -Raw | ConvertFrom-Json
if (-not $CacheDirectory) { $CacheDirectory = Join-Path $RepoRoot 'vendor/downloads' }
New-Item -ItemType Directory -Force -Path $CacheDirectory | Out-Null
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
function Get-VerifiedInput($Entry) {
    $File = Join-Path $CacheDirectory $Entry.name
    if (-not (Test-Path -LiteralPath $File)) {
        $Partial = $File + '.partial'
        try {
            Invoke-WebRequest -Uri $Entry.url -OutFile $Partial -UseBasicParsing -UserAgent 'curl/8.7.1' -Uri $Entry.url -OutFile $Partial -UseBasicParsing
            $Hash = (Get-FileHash -LiteralPath $Partial -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($Hash -ne $Entry.sha256) { throw "SHA-256 mismatch: $($Entry.name)" }
            Move-Item -LiteralPath $Partial -Destination $File -Force
        } finally { Remove-Item -LiteralPath $Partial -Force -ErrorAction SilentlyContinue }
    }
    if ((Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLowerInvariant() -ne $Entry.sha256) { throw "Cached file SHA-256 mismatch: $File" }
    return $File
}
$SdkEntry = $Manifest.downloads | Where-Object kind -eq 'sdk'
$SdkFile = Get-VerifiedInput $SdkEntry
$SdkTarget = Join-Path $RepoRoot 'vendor/npcap-sdk'
New-Item -ItemType Directory -Force -Path $SdkTarget | Out-Null
Expand-Archive -LiteralPath $SdkFile -DestinationPath $SdkTarget -Force
if (-not (Test-Path -LiteralPath (Join-Path $SdkTarget 'Lib/x64/wpcap.lib'))) { throw 'Npcap SDK does not contain Lib/x64/wpcap.lib' }
Write-Host "Verified build-only Npcap SDK: $SdkTarget"
if ($SdkOnly) { return }
if (-not $SevenZipPath) {
    $Candidate = Get-Command 7z -ErrorAction SilentlyContinue
    if ($Candidate) { $SevenZipPath = $Candidate.Source }
    elseif (Test-Path -LiteralPath 'C:\Program Files\7-Zip\7z.exe') { $SevenZipPath = 'C:\Program Files\7-Zip\7z.exe' }
    else { throw 'Install full 7-Zip or pass -SevenZipPath. The DOSBox installer is extracted, never executed.' }
}
$DosboxEntry = $Manifest.downloads | Where-Object kind -eq 'payload'
$DosboxFile = Get-VerifiedInput $DosboxEntry
$Extracted = Join-Path $CacheDirectory 'dosbox-extracted'
& $SevenZipPath x $DosboxFile "-o$Extracted" -y | Out-Null
if ($LASTEXITCODE -ne 0) { throw "7-Zip extraction failed: $LASTEXITCODE" }
$Payload = Join-Path $RepoRoot 'relay-host/payload/dosbox'
$VerifiedFiles = @()
foreach ($Property in $Manifest.dosbox_files.PSObject.Properties) {
    $Matches = @(Get-ChildItem -LiteralPath $Extracted -Recurse -File | Where-Object Name -eq $Property.Name)
    if ($Matches.Count -ne 1) { throw "Expected one $($Property.Name), found $($Matches.Count)" }
    if ((Get-FileHash -LiteralPath $Matches[0].FullName -Algorithm SHA256).Hash.ToLowerInvariant() -ne $Property.Value) { throw "Payload SHA-256 mismatch: $($Property.Name)" }
    $VerifiedFiles += $Matches[0].FullName
}
New-Item -ItemType Directory -Force -Path $Payload | Out-Null
foreach ($File in $VerifiedFiles) { Copy-Item -LiteralPath $File -Destination $Payload -Force }
$Sources = Join-Path $RepoRoot 'third_party/sources'
New-Item -ItemType Directory -Force -Path $Sources | Out-Null
foreach ($Entry in $Manifest.downloads | Where-Object kind -eq 'source') {
    $File = Get-VerifiedInput $Entry
    Copy-Item -LiteralPath $File -Destination (Join-Path $Sources $Entry.name) -Force
}
Write-Host 'Verified DOSBox/SDL payload and exact upstream source archives prepared.'
