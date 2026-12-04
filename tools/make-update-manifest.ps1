[CmdletBinding()]
param(
    [string]$Version = "",
    [string]$InstallerPath = "",
    [string]$Url = "",
    [string]$Notes = "",
    [string]$OutputPath = ""
)
$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not $Version) { $Version = (Get-Content -LiteralPath (Join-Path $projectRoot "package.json") -Raw | ConvertFrom-Json).version }
if (-not $OutputPath) { $OutputPath = Join-Path $projectRoot "release\update-installer.json" }
$displayVersion = (($Version.Split('.')[0..1] -join '.') + '.' + ('{0:000}' -f [int]$Version.Split('.')[2]))

function New-GnhInstallerManifest {
    param([string]$ReleaseVersion, [string]$SetupPath, [string]$DownloadUrl, [string]$ReleaseNotes, [string]$Destination)
    if ($ReleaseVersion -notmatch '^\d+\.\d+\.\d+$') { throw "Use a stable numeric version such as 0.7.60." }
    $release = [version]$ReleaseVersion
    $releaseText = '{0}.{1}.{2}' -f $release.Major, $release.Minor, $release.Build
    if (-not (Test-Path -LiteralPath $SetupPath -PathType Leaf)) { throw "Installer EXE not found: $SetupPath" }
    $setup = (Resolve-Path -LiteralPath $SetupPath).Path
    if ([IO.Path]::GetExtension($setup) -ine '.exe') { throw "Select the complete NSIS setup EXE, not the source ZIP or portable app." }
    $uri = $null
    if (-not [Uri]::TryCreate($DownloadUrl, [UriKind]::Absolute, [ref]$uri) -or $uri.Scheme -ne 'https' -or $uri.UserInfo -or $uri.Fragment -or -not $uri.AbsolutePath.EndsWith('.exe', [StringComparison]::OrdinalIgnoreCase)) {
        throw "Use the final direct HTTPS URL of the setup EXE, without credentials, fragments or redirects."
    }
    $stream = [IO.File]::OpenRead($setup)
    $reader = [IO.BinaryReader]::new($stream)
    try {
        if ($reader.ReadUInt16() -ne 23117) { throw "Not a Windows setup executable." }
        $stream.Position = 60; $pe = $reader.ReadUInt32()
        $stream.Position = $pe
        if ($reader.ReadUInt32() -ne 17744) { throw "Invalid PE header." }
        $stream.Position = $pe + 6; $sections = $reader.ReadUInt16()
        $stream.Position = $pe + 20; $optionalSize = $reader.ReadUInt16()
        if ($sections -lt 1 -or $sections -gt 96) { throw "Invalid setup section count." }
        $table = $pe + 24 + $optionalSize; $overlay = $table + 40 * $sections
        for ($section = 0; $section -lt $sections; $section++) {
            $stream.Position = $table + $section * 40 + 16
            $rawSize = $reader.ReadUInt32(); $rawOffset = $reader.ReadUInt32()
            $overlay = [Math]::Max([long]$overlay, ([long]$rawOffset + [long]$rawSize))
        }
        $stream.Position = $overlay; $flags = $reader.ReadUInt32()
        $magic = $reader.ReadUInt32(); $name = [Text.Encoding]::ASCII.GetString($reader.ReadBytes(12))
        if (($flags -band 1) -ne 0 -or ($flags -band 4294967280) -ne 0 -or $magic -ne 3735928559 -or $name -cne 'NullsoftInst') {
            throw "Choose the full NSIS setup EXE. The portable app and uninstaller are not valid update packages."
        }
    } finally { $reader.Dispose() }
    $fileVersion = [Diagnostics.FileVersionInfo]::GetVersionInfo($setup).ProductVersion
    if (-not $fileVersion -or ([version]$fileVersion) -ne $release) { throw "Setup ProductVersion '$fileVersion' does not match release $releaseText. Select the matching NSIS installer." }
    $signature = Get-AuthenticodeSignature -LiteralPath $setup
    if ($signature.Status -notin @('Valid', 'NotSigned')) { throw "Installer signature is not valid: $($signature.Status). Complete signing before generating the manifest." }
    if ($signature.Status -eq 'NotSigned') { Write-Warning "Setup is unsigned. An installer and SHA-256 alone do not remove antivirus or SmartScreen warnings." }
    $manifest = [ordered]@{
        version = $releaseText
        package_type = 'nsis'
        notes = $ReleaseNotes
        pub_date = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
        url = $uri.AbsoluteUri
        sha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $setup).Hash.ToLowerInvariant()
    }
    $destinationPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($destinationPath)) | Out-Null
    [IO.File]::WriteAllText($destinationPath, ($manifest | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))
    return $destinationPath
}

# With explicit installer and URL this is a non-interactive publisher tool.
if ($InstallerPath -or $Url) {
    if (-not $InstallerPath -or -not $Url) { throw "Supply both -InstallerPath and -Url, or neither to open the form." }
    New-GnhInstallerManifest $Version $InstallerPath $Url $Notes $OutputPath
    exit 0
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$form = New-Object Windows.Forms.Form
$form.Text = 'GNH Installer Update Manifest'
$form.StartPosition = 'CenterScreen'
$form.ClientSize = New-Object Drawing.Size(850, 340)
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$defaults = [ordered]@{
    Version = $Version
    Installer = (Join-Path $projectRoot "release\GNH-$displayVersion-Setup.exe")
    Url = "https://www.siljo-planet.net/gnh/GNH-$displayVersion-Setup.exe"
    Notes = "GNH $displayVersion"
    Output = $OutputPath
}
$fields = @{}
$row = 0
foreach ($key in $defaults.Keys) {
    $label = New-Object Windows.Forms.Label
    $label.Text = if ($key -eq 'Installer') { 'Setup EXE:' } else { $key + ':' }
    $label.Location = New-Object Drawing.Point(15, (24 + $row * 44))
    $label.AutoSize = $true
    $form.Controls.Add($label)
    $text = New-Object Windows.Forms.TextBox
    $text.Text = $defaults[$key]
    $text.Location = New-Object Drawing.Point(115, (20 + $row * 44))
    $text.Size = New-Object Drawing.Size(650, 24)
    $form.Controls.Add($text)
    $fields[$key] = $text
    $row++
}
$browse = New-Object Windows.Forms.Button
$browse.Text = '...'
$browse.Location = New-Object Drawing.Point(775, 63)
$browse.Size = New-Object Drawing.Size(55, 26)
$browse.Add_Click({
    $dialog = New-Object Windows.Forms.OpenFileDialog
    $dialog.Filter = 'Windows setup EXE (*.exe)|*.exe'
    if ($dialog.ShowDialog() -eq 'OK') { $fields.Installer.Text = $dialog.FileName }
    $dialog.Dispose()
})
$form.Controls.Add($browse)
$hint = New-Object Windows.Forms.Label
$hint.Text = 'Hash the final setup after signing. Upload the EXE first, then update-installer.json.'
$hint.Location = New-Object Drawing.Point(15, 247)
$hint.Size = New-Object Drawing.Size(810, 30)
$form.Controls.Add($hint)
$create = New-Object Windows.Forms.Button
$create.Text = 'Create manifest'
$create.Location = New-Object Drawing.Point(540, 290)
$create.Size = New-Object Drawing.Size(160, 32)
$create.Add_Click({
    try {
        $saved = New-GnhInstallerManifest ($fields.Version.Text.Trim()) ($fields.Installer.Text.Trim()) ($fields.Url.Text.Trim()) ($fields.Notes.Text.Trim()) ($fields.Output.Text.Trim())
        [Windows.Forms.MessageBox]::Show("Installer manifest created:`r`n$saved", 'GNH publisher') | Out-Null
        $form.Close()
    } catch { [Windows.Forms.MessageBox]::Show($_.Exception.Message, 'GNH publisher error') | Out-Null }
})
$form.Controls.Add($create)
$cancel = New-Object Windows.Forms.Button
$cancel.Text = 'Cancel'
$cancel.Location = New-Object Drawing.Point(715, 290)
$cancel.Size = New-Object Drawing.Size(115, 32)
$cancel.Add_Click({ $form.Close() })
$form.Controls.Add($cancel)
[void]$form.ShowDialog()
$form.Dispose()
