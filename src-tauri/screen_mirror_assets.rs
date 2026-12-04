//! Fail before building an installer with the old embedded native EXEs.
use std::{fs, path::Path};
const ASSETS: &[(&str, &str, &str)] = &[
    ("deluxe_ski_jump_2", "dsj-netplay.exe", "Deluxe Ski Jump Netplay 1.6.1"),
    ("fifa_international_soccer", "fifaclassic-netplay.exe", "FIFAClassic Netplay 2.6.3"),
    ("international_tennis_open", "international-tennis-netplay.exe", "International Tennis Netplay 0.6.2"),
    ("nba_jam_te", "nbajamte-netplay.exe", "NBA Jam TE Netplay 1.8.3"),
    ("rise_of_robots", "rise-netplay.exe", "Rise of the Robots Netplay 0.5.2"),
    ("super_off_road_ironman", "super-offroad-netplay.exe", "Super Off Road Netplay 0.5.2"),
];
fn has(bytes: &[u8], text: &str) -> bool { bytes.windows(text.len()).any(|chunk| chunk == text.as_bytes()) }
fn u16_at(bytes: &[u8], at: usize) -> Option<u16> { Some(u16::from_le_bytes(bytes.get(at..at.checked_add(2)?)?.try_into().ok()?)) }
fn validate(bytes: &[u8], name: &str, marker: &str) -> Result<(), String> {
    let stale = || format!("{name}: missing/stale x64 Screen Mirror helper. Rebuild/copy the matching native helper before GNH 0.7.081. For DSJ 1.6.1 use DSJNetplay/build-windows.cmd, then copy its EXE into src-tauri/src/netplay/deluxe_ski_jump_2/. Keep your manual native build workflow.");
    if bytes.len() < 256 || bytes.get(..2) != Some(b"MZ") { return Err(stale()); }
    let at = u32::from_le_bytes(bytes[0x3c..0x40].try_into().unwrap()) as usize;
    if at > bytes.len().saturating_sub(26) || bytes.get(at..at+4) != Some(b"PE\0\0")
        || u16_at(bytes, at+4) != Some(0x8664) || u16_at(bytes, at+24) != Some(0x20b) || !has(bytes, marker) { return Err(stale()); }
    if name == "dsj-netplay.exe" && !has(bytes, "DSJ 1.6 lossless 640x480") { return Err(stale()); }
    Ok(())
}
pub fn verify(manifest_dir: &Path) -> Result<(), String> {
    for &(game, exe, marker) in ASSETS {
        let file = manifest_dir.join("src/netplay").join(game).join(exe);
        println!("cargo:rerun-if-changed={}", file.display());
        let bytes = fs::read(&file).map_err(|error| format!("Cannot read embedded Screen Mirror helper {}: {error}", file.display()))?;
        validate(&bytes, exe, marker)?;
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    fn exe() -> Vec<u8> { let mut b = vec![0u8; 512]; b[..2].copy_from_slice(b"MZ"); b[0x3c..0x40].copy_from_slice(&128u32.to_le_bytes()); b[128..132].copy_from_slice(b"PE\0\0"); b[132..134].copy_from_slice(&0x8664u16.to_le_bytes()); b[152..154].copy_from_slice(&0x20bu16.to_le_bytes()); b }
    #[test]
    fn rejects_old_wrong_architecture_truncated_and_invalid_offset_binaries() {
        let mut b = exe(); assert!(validate(&b, "dsj-netplay.exe", "Deluxe Ski Jump Netplay 1.6.1").is_err());
        let text = b"Deluxe Ski Jump Netplay 1.6.1 DSJ 1.6 lossless 640x480"; b[256..256+text.len()].copy_from_slice(text); assert!(validate(&b,"dsj-netplay.exe","Deluxe Ski Jump Netplay 1.6.1").is_ok());
        b[132..134].copy_from_slice(&0x14cu16.to_le_bytes()); assert!(validate(&b,"dsj-netplay.exe","Deluxe Ski Jump Netplay 1.6.1").is_err());
        b[0x3c..0x40].copy_from_slice(&u32::MAX.to_le_bytes()); assert!(validate(&b,"dsj-netplay.exe","Deluxe Ski Jump Netplay 1.6.1").is_err());
        assert!(validate(&b[..40],"dsj-netplay.exe","Deluxe Ski Jump Netplay 1.6.1").is_err());
    }
}
