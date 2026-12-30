// Standalone launcher for the OpenKeeper distribution supported by GNH.
// The classpath preserves Gradle's ordering, including platform-specific libraries.
use std::{env, os::windows::process::CommandExt, path::PathBuf, process::Command};

fn java_exe() -> Result<PathBuf, String> {
    if let Some(home) = env::var_os("JAVA_HOME").filter(|s| !s.is_empty()) {
        let java = PathBuf::from(home.to_string_lossy().trim_matches('"')).join("bin").join("java.exe");
        if java.is_file() { return Ok(java); }
        return Err("JAVA_HOME does not contain bin/java.exe".into());
    }
    env::split_paths(&env::var_os("PATH").unwrap_or_default())
        .filter(|dir| dir.is_absolute())
        .map(|dir| dir.join("java.exe"))
        .find(|path| path.is_file())
        .ok_or_else(|| "Cannot find java.exe in PATH. Check JAVA_HOME.".into())
}

fn run() -> Result<i32, String> {
    let exe = env::current_exe().map_err(|e| e.to_string())?;
    let bin = exe.parent().ok_or("Missing bin directory")?;
    let lib = bin.parent().ok_or("Missing OpenKeeper directory")?.join("lib");
    if !lib.join("OpenKeeper.jar").is_file() { return Err("Missing lib/OpenKeeper.jar".into()); }
    let jars = include_str!("openkeeper_classpath.txt").lines().map(|name| lib.join(name));
    let classpath = env::join_paths(jars).map_err(|e| e.to_string())?;
    let mut java = Command::new(java_exe()?);
    java.current_dir(bin).creation_flags(0x08000000)
        .arg("-Dvisualvm.display.name=OpenKeeper")
        .arg("-Djava.util.logging.manager=org.apache.logging.log4j.jul.LogManager");
    // Match the script's two user-supplied JVM option strings, including quoted paths.
    // These arguments are passed to java.exe directly, with no shell.
    for key in ["JAVA_OPTS", "OPEN_KEEPER_OPTS"] {
        if let Some(opts) = env::var_os(key).filter(|s| !s.is_empty()) {
            java.raw_arg(opts);
        }
    }
    let status = java.arg("-classpath").arg(classpath).arg("toniarts.openkeeper.Main")
        .args(env::args_os().skip(1)).status().map_err(|e| format!("Cannot start Java: {e}"))?;
    Ok(status.code().unwrap_or(1))
}

fn main() {
    match run() {
        Ok(code) => {
            if code != 0 { eprintln!("OpenKeeper Java error: exit code {code}"); }
            std::process::exit(code);
        }
        Err(error) => {
            eprintln!("OpenKeeper launcher error: {error}");
            std::process::exit(1);
        }
    }
}
