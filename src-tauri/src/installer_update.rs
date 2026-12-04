//! Installer update policy, independent of the Windows download/launch adapter.

pub const MANIFEST_URL: &str = "https://www.siljo-planet.net/gnh/update-installer.json";

pub fn migrate_manifest_url(value: String) -> String {
    if value.trim() == "https://www.siljo-planet.net/gnh/update.json" {
        MANIFEST_URL.to_string()
    } else { value }
}

pub fn validate_url(value: &str, label: &str) -> Result<String, String> {
    let url = value.trim();
    if url.is_empty() || url.chars().any(|ch| ch.is_control() || ch.is_whitespace() || ch == '\\') {
        return Err(format!("{label} is empty or contains invalid characters."));
    }
    let (scheme, remainder) = url.split_once("://").ok_or_else(|| format!("{label} is not an absolute URL."))?;
    let authority = remainder.split(&['/', '?', '#'][..]).next().unwrap_or("");
    if authority.is_empty() || authority.contains('@') || authority.contains('%') || url.contains('#') {
        return Err(format!("{label} must have a host and must not contain credentials or a fragment."));
    }
    let (host, port) = if let Some(ipv6) = authority.strip_prefix('[') {
        let (host, tail) = ipv6.split_once(']').ok_or_else(|| format!("{label} has an invalid IPv6 host."))?;
        host.parse::<std::net::Ipv6Addr>().map_err(|_| format!("{label} has an invalid IPv6 host."))?;
        (host, if tail.is_empty() { None } else { Some(tail.strip_prefix(':').ok_or_else(|| format!("{label} has an invalid port."))?) })
    } else {
        let (host, port) = match authority.split_once(':') {
            Some((host, port)) => (host, Some(port)),
            None => (authority, None),
        };
        if host.is_empty() || !host.bytes().all(|ch| ch.is_ascii_alphanumeric() || ch == b'.' || ch == b'-') {
            return Err(format!("{label} has an invalid host."));
        }
        (host, port)
    };
    if let Some(port) = port {
        if port.is_empty() || !port.bytes().all(|ch| ch.is_ascii_digit()) || port.parse::<u16>().unwrap_or(0) == 0 {
            return Err(format!("{label} has an invalid port."));
        }
    }
    let localhost = host.eq_ignore_ascii_case("localhost") || host == "127.0.0.1" || host == "::1";
    if !scheme.eq_ignore_ascii_case("https") && !(scheme.eq_ignore_ascii_case("http") && localhost) {
        return Err(format!("{label} must use HTTPS. Plain HTTP is allowed only for localhost testing."));
    }
    Ok(url.to_string())
}

pub fn parse_version(value: &str) -> Result<(u64, u64, u64), String> {
    let trimmed = value.trim().trim_start_matches(|ch| ch == 'v' || ch == 'V');
    // Only stable releases are installed automatically; no path/shell text or prerelease ambiguity.
    let parts = trimmed.split('.').collect::<Vec<_>>();
    if parts.len() != 3 || parts.iter().any(|part| part.is_empty() || !part.bytes().all(|ch| ch.is_ascii_digit())) {
        return Err(format!("Update version must contain numeric major.minor.patch, got: {value}"));
    }
    let parse = |part: &str| part.parse::<u64>().map_err(|_| format!("Invalid update version: {value}"));
    Ok((parse(parts[0])?, parse(parts[1])?, parse(parts[2])?))
}

pub fn validate_package(package_type: &str, url: &str, hash: &str) -> Result<(), String> {
    if package_type != "nsis" {
        return Err("This GNH version needs an installer manifest with package_type=nsis. Old portable ZIP manifests cannot be installed; use update-installer.json.".into());
    }
    validate_url(url, "Installer URL")?;
    if !url.split('?').next().unwrap_or("").to_ascii_lowercase().ends_with(".exe") {
        return Err("The installer URL must point to a Windows .exe setup program.".into());
    }
    let hash = hash.trim();
    if hash.len() != 64 || !hash.chars().all(|ch| ch.is_ascii_hexdigit()) {
        return Err("Update manifest sha256 must contain exactly 64 hexadecimal characters.".into());
    }
    Ok(())
}

pub fn validate_nsis_installer(path: &std::path::Path) -> Result<(), String> {
    use std::io::{Read, Seek, SeekFrom};
    // Identify the NSIS firstheader at the PE overlay, not an incidental string
    // inside the app. FH_FLAGS_UNINSTALL=1 must never be run as an update.
    // https://github.com/kichik/nsis/blob/master/Source/exehead/fileform.h
    let inspect = || -> std::io::Result<bool> {
        let mut file = std::fs::File::open(path)?;
        let length = file.metadata()?.len();
        let mut dos = [0u8; 64]; file.read_exact(&mut dos)?;
        if dos[..2] != *b"MZ" { return Ok(false); }
        let pe_offset = u32::from_le_bytes(dos[60..64].try_into().unwrap()) as u64;
        if pe_offset > length.saturating_sub(24) { return Ok(false); }
        file.seek(SeekFrom::Start(pe_offset))?;
        let mut coff = [0u8; 24]; file.read_exact(&mut coff)?;
        if coff[..4] != *b"PE\0\0" { return Ok(false); }
        let count = u16::from_le_bytes(coff[6..8].try_into().unwrap()) as u64;
        if count == 0 || count > 96 { return Ok(false); }
        let table = pe_offset + 24 + u16::from_le_bytes(coff[20..22].try_into().unwrap()) as u64;
        if table + count * 40 > length { return Ok(false); }
        file.seek(SeekFrom::Start(table))?;
        let mut overlay = table + count * 40;
        for _ in 0..count {
            let mut section = [0u8; 40]; file.read_exact(&mut section)?;
            let size = u32::from_le_bytes(section[16..20].try_into().unwrap()) as u64;
            let position = u32::from_le_bytes(section[20..24].try_into().unwrap()) as u64;
            overlay = overlay.max(position + size);
        }
        if overlay > length.saturating_sub(20) { return Ok(false); }
        file.seek(SeekFrom::Start(overlay))?;
        let mut header = [0u8; 20]; file.read_exact(&mut header)?;
        let flags = u32::from_le_bytes(header[..4].try_into().unwrap());
        Ok(flags & !15 == 0 && flags & 1 == 0 && &header[4..] == b"\xef\xbe\xad\xdeNullsoftInst")
    };
    if inspect().unwrap_or(false) { Ok(()) }
    else { Err("The download is not an NSIS setup installer. Portable apps, uninstallers and other EXEs cannot be used as an update.".into()) }
}

pub fn installer_arguments(pid: u32, installed_dir: Option<&std::path::Path>) -> Result<String, String> {
    let mut result = format!("/P /R /GNHWAITPID={pid}");
    if let Some(dir) = installed_dir {
        let dir = dir.to_str().ok_or("The installation path must be valid Unicode.")?;
        if dir.is_empty() || dir.chars().any(|ch| ch.is_control() || ch == '"') {
            return Err("The installation path contains invalid characters.".into());
        }
        // NSIS requires /D= last; it deliberately takes an unquoted path, including spaces.
        result.push_str(" /UPDATE /D="); result.push_str(dir);
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn download_authorities_cannot_bypass_https() {
        for url in ["https://www.siljo-planet.net/gnh/update-installer.json", "http://localhost:8123/update.json", "http://127.0.0.1/file", "http://[::1]:8123/file"] {
            assert!(validate_url(url, "test").is_ok(), "{url}");
        }
        for url in ["http://localhost.evil/x", "http://localhost@evil/x", "http://127.0.0.10/x", "http://192.168.1.9/x", "https://", "https://good\\@evil/x", "https://good:0/x", "https://good:99999/x", "https://good/x\n.exe", "https://good/#fragment"] {
            assert!(validate_url(url, "test").is_err(), "{url}");
        }
    }
    #[test]
    fn legacy_zip_is_never_executed_as_an_installer() {
        let hash = "a".repeat(64);
        assert!(validate_package("nsis", "https://example.com/GNH-Setup.exe", &hash).is_ok());
        assert!(validate_package("", "https://example.com/portable.zip", &hash).is_err());
        assert!(validate_package("nsis", "https://example.com/portable.zip", &hash).is_err());
        assert!(validate_package("nsis", "https://example.com/setup.exe", "bad").is_err());
        assert_eq!(migrate_manifest_url("https://www.siljo-planet.net/gnh/update.json".into()), MANIFEST_URL);
        assert_eq!(migrate_manifest_url("https://custom.example/update.json".into()), "https://custom.example/update.json");
    }
    #[test]
    fn stable_version_comparison_and_windows_arguments() {
        assert_eq!(parse_version("0.7.060").unwrap(), parse_version("0.7.60").unwrap());
        assert!(parse_version("0.7.67").unwrap() > parse_version("0.7.060").unwrap());
        for version in ["0.7", "0.7.67-beta", "0.7.67/../../x", "0.+7.60"] { assert!(parse_version(version).is_err()); }
        let args = installer_arguments(42, Some(std::path::Path::new(r"C:\Custom GNH"))).unwrap();
        assert_eq!(args, r"/P /R /GNHWAITPID=42 /UPDATE /D=C:\Custom GNH");
        assert!(!installer_arguments(42, None).unwrap().contains("/D="));
        assert!(installer_arguments(42, Some(std::path::Path::new("bad\npath"))).is_err());
    }
}
