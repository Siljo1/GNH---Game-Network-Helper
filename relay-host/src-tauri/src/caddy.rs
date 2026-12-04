use crate::{p, run_cmd};
use reqwest::blocking::Client;
use semver::Version;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::{self, Read},
    path::{Path, PathBuf},
    process::Command,
    time::Duration,
};

const RELEASE_URL: &str = "https://api.github.com/repos/caddyserver/caddy/releases/latest";
const MAX_ARCHIVE_BYTES: u64 = 128 * 1024 * 1024;

fn client(timeout: Duration) -> Result<Client, String> {
    Client::builder()
        .https_only(true)
        .user_agent(concat!("GnhRelayHost/", env!("CARGO_PKG_VERSION")))
        .timeout(timeout)
        .build()
        .map_err(|error| error.to_string())
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    size: u64,
    digest: Option<String>,
}

#[derive(Serialize)]
pub struct Status {
    installed: Option<String>,
    latest: Option<String>,
    update_available: bool,
    message: Option<String>,
}

pub fn executable(root: &Path) -> PathBuf {
    p(root, "runtime/caddy/caddy.exe")
}

fn version(exe: &Path) -> Result<Version, String> {
    let output = run_cmd(Command::new(exe).arg("version"))?;
    let version = output.split_whitespace().next().ok_or("Caddy returned an empty version.")?;
    parse_version(version)
}

fn parse_version(value: &str) -> Result<Version, String> {
    Version::parse(value.trim_start_matches('v')).map_err(|error| format!("Invalid Caddy version: {error}"))
}

fn latest_release() -> Result<(Version, Release), String> {
    let response = client(Duration::from_secs(8))?
        .get(RELEASE_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .and_then(|response| response.error_for_status())
        .map_err(|error| format!("Check official Caddy release: {error}"))?;
    let release: Release = serde_json::from_reader(response.take(1024 * 1024))
        .map_err(|error| format!("Read Caddy release information: {error}"))?;
    let current = parse_version(&release.tag_name)?;
    if !current.pre.is_empty() {
        return Err("GitHub did not return a stable Caddy release.".into());
    }
    Ok((current, release))
}

pub fn check(root: &Path) -> Status {
    let local_exe = executable(root);
    let mut status = Status { installed: None, latest: None, update_available: false, message: None };
    let installed = if local_exe.is_file() {
        match version(&local_exe) {
            Ok(installed) => {
                status.installed = Some(installed.to_string());
                Some(installed)
            }
            Err(error) => {
                status.message = Some(error);
                None
            }
        }
    } else {
        None
    };
    match latest_release() {
        Ok((latest, _)) => {
            status.update_available = installed.as_ref().is_some_and(|installed| installed < &latest);
            status.latest = Some(latest.to_string());
        }
        Err(error) => status.message = Some(error),
    }
    status
}

fn download_verified(stage: &Path, release: &Release, latest: &Version) -> Result<(), String> {
    let name = format!("caddy_{latest}_windows_amd64.zip");
    let asset = release.assets.iter().find(|asset| asset.name == name)
        .ok_or("Official Caddy Windows x64 ZIP is unavailable.")?;
    let digest = asset.digest.as_deref().and_then(|value| value.strip_prefix("sha256:"))
        .filter(|value| value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit()))
        .ok_or("The official Caddy release did not provide a SHA-256 digest for the Windows ZIP.")?;
    if asset.size == 0 || asset.size > MAX_ARCHIVE_BYTES {
        return Err("The Caddy ZIP has an unexpected size.".into());
    }

    let url = format!("https://github.com/caddyserver/caddy/releases/download/v{latest}/{name}");
    let response = client(Duration::from_secs(120))?.get(url).send().and_then(|response| response.error_for_status())
        .map_err(|error| format!("Download Caddy: {error}"))?;
    let zip_path = stage.join("caddy.zip");
    let mut archive = File::create(&zip_path).map_err(|error| error.to_string())?;
    let bytes = io::copy(&mut response.take(asset.size + 1), &mut archive).map_err(|error| error.to_string())?;
    drop(archive);
    if bytes != asset.size {
        return Err("Caddy download did not match the published size.".into());
    }

    let mut archive = File::open(&zip_path).map_err(|error| error.to_string())?;
    let mut hash = Sha256::new();
    let mut buffer = [0u8; 65536];
    loop {
        let count = archive.read(&mut buffer).map_err(|error| error.to_string())?;
        if count == 0 {
            break;
        }
        hash.update(&buffer[..count]);
    }
    if !format!("{:x}", hash.finalize()).eq_ignore_ascii_case(digest) {
        return Err("Caddy download failed the SHA-256 check.".into());
    }

    let mut zip = zip::ZipArchive::new(File::open(zip_path).map_err(|error| error.to_string())?)
        .map_err(|error| error.to_string())?;
    let mut binary = zip.by_name("caddy.exe").map_err(|error| format!("Read Caddy executable: {error}"))?;
    if binary.size() > MAX_ARCHIVE_BYTES || binary.is_dir() {
        return Err("The Caddy ZIP has an unexpected executable entry.".into());
    }
    let exe = stage.join("caddy.exe");
    let mut output = File::create(&exe).map_err(|error| error.to_string())?;
    io::copy(&mut binary, &mut output).map_err(|error| error.to_string())?;
    drop(output);
    if version(&exe)? != *latest {
        return Err("The downloaded Caddy executable reported an unexpected version.".into());
    }
    Ok(())
}

pub fn download(root: &Path) -> Result<String, String> {
    let exe = executable(root);
    let (latest, release) = latest_release()?;
    if exe.is_file() && version(&exe).is_ok_and(|installed| installed >= latest) {
        return Ok(format!("Caddy {latest} or newer is already installed."));
    }
    let stage = p(root, "runtime/caddy-download");
    if stage.exists() {
        fs::remove_dir_all(&stage).map_err(|error| error.to_string())?;
    }
    fs::create_dir_all(&stage).map_err(|error| error.to_string())?;
    let result = download_verified(&stage, &release, &latest).and_then(|()| {
        fs::create_dir_all(exe.parent().ok_or("Invalid Caddy runtime folder.")?)
            .map_err(|error| error.to_string())?;
        fs::rename(stage.join("caddy.exe"), exe).map_err(|error| format!("Install Caddy: {error}"))
    });
    let _ = fs::remove_dir_all(&stage);
    result?;
    Ok(format!("Caddy {latest} installed. Download verified with SHA-256."))
}
