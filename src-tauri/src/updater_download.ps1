$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

function Assert-GnhDownloadUri {
    param([Uri]$Uri, [Uri]$InitialUri, [Uri]$PreviousUri)
    if ($null -eq $Uri -or -not $Uri.IsAbsoluteUri -or [string]::IsNullOrEmpty($Uri.Host) -or $Uri.Port -le 0) {
        throw 'GNH installer download requires an absolute HTTP(S) URL with a valid host and port.'
    }
    if ($Uri.UserInfo -ne '' -or $Uri.Fragment -ne '' -or $Uri.OriginalString -match '[\x00-\x20\x7f\\]') {
        throw 'GNH installer URL contains credentials, a fragment or invalid characters.'
    }
    if ($Uri.Scheme -eq 'https') { return }
    $loopbackHosts = @('localhost', '127.0.0.1', '::1', '[::1]')
    $localTest = $Uri.Scheme -eq 'http' -and $InitialUri.Scheme -eq 'http' -and
        $loopbackHosts -contains $InitialUri.Host -and $loopbackHosts -contains $Uri.Host
    if (-not $localTest -or ($null -ne $PreviousUri -and $PreviousUri.Scheme -eq 'https')) {
        throw 'GNH installer redirects must stay on HTTPS. HTTP is allowed only for a download started on localhost for testing.'
    }
}

function Save-GnhInstallerDownload {
    param([string]$Url, [string]$Destination)
    if ([string]::IsNullOrWhiteSpace($Destination)) { throw 'GNH installer download path is missing.' }
    $initialUri = [Uri]::new($Url, [UriKind]::Absolute)
    Assert-GnhDownloadUri -Uri $initialUri -InitialUri $initialUri
    $currentUri = $initialUri
    $visited = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    $created = $false
    $complete = $false
    try {
        for ($redirects = 0; $redirects -le 5; $redirects++) {
            if (-not $visited.Add($currentUri.AbsoluteUri)) { throw 'GNH installer download encountered a redirect loop.' }
            $request = [Net.HttpWebRequest]::Create($currentUri)
            $request.AllowAutoRedirect = $false
            $request.Timeout = 300000
            $request.ReadWriteTimeout = 300000
            $request.UserAgent = 'GNH-Updater'
            $response = $null
            try {
                try { $response = $request.GetResponse() }
                catch [Net.WebException] {
                    $failedResponse = $_.Exception.Response
                    if ($null -ne $failedResponse) {
                        $status = [int]$failedResponse.StatusCode
                        $failedResponse.Close()
                        throw "GNH installer download failed (HTTP $status)."
                    }
                    throw "GNH installer download failed: $($_.Exception.Message)"
                }
                $status = [int]$response.StatusCode
                if (@(301, 302, 303, 307, 308) -contains $status) {
                    if ($redirects -eq 5) { throw 'GNH installer download exceeded 5 redirects.' }
                    $location = [string]$response.Headers['Location']
                    if ([string]::IsNullOrWhiteSpace($location) -or $location -match '[\x00-\x20\x7f\\]') {
                        throw 'GNH installer redirect has a missing or invalid Location header.'
                    }
                    $nextUri = [Uri]::new($currentUri, $location)
                    Assert-GnhDownloadUri -Uri $nextUri -InitialUri $initialUri -PreviousUri $currentUri
                    $currentUri = $nextUri
                    continue
                }
                if ($status -ne 200) { throw "GNH installer download failed (HTTP $status)." }
                $output = [IO.File]::Open($Destination, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
                $created = $true
                try {
                    $input = $response.GetResponseStream()
                    try { $input.CopyTo($output) }
                    finally { $input.Dispose() }
                    if ($response.ContentLength -ge 0 -and $output.Length -ne $response.ContentLength) {
                        throw 'GNH installer download ended before the complete file was received.'
                    }
                } finally { $output.Dispose() }
                $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $Destination).Hash.ToLowerInvariant()
                $complete = $true
                return $hash
            } finally {
                if ($null -ne $response) { $response.Close() }
            }
        }
    } finally {
        if ($created -and -not $complete) { Remove-Item -LiteralPath $Destination -Force -ErrorAction SilentlyContinue }
    }
}

# GNH_DOWNLOAD_ENTRYPOINT
$hash = Save-GnhInstallerDownload -Url $env:GNH_UPDATE_PACKAGE_URL -Destination $env:GNH_UPDATE_PACKAGE_PATH
[Console]::Write($hash)
