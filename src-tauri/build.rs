use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
mod screen_mirror_assets;

fn run_pcem_shim_build(build_script: &Path, arch_label: &str) {
    let status = Command::new("cmd.exe")
        .arg("/C")
        .arg(build_script)
        .env("SILJO_NO_PAUSE", "1")
        .status()
        .unwrap_or_else(|error| {
            panic!(
                "Could not start the {arch_label} PCem pcap shim build {}: {error}",
                build_script.display()
            )
        });

    if !status.success() {
        panic!(
            "Building the {arch_label} PCem pcap shim failed with status {status}. Visual Studio C++ Build Tools with x86/x64 support are required."
        );
    }
}

fn prepare_pcem_pcap_shims(manifest_dir: &Path, target_os: &str, target_env: &str) {
    let project_root = manifest_dir.parent().unwrap_or(manifest_dir);
    let shim_dir = project_root.join("pcem-libpcap-shim");
    let source = shim_dir.join("siljo_pcap_shim.c");
    let header = shim_dir.join("pcap_min.h");
    let longbow_diag_header = shim_dir.join("longbow_ping_diag.h");
    let x86_def = shim_dir.join("wpcap-x86.def");
    let x64_def = shim_dir.join("wpcap-x64.def");
    let x86_build_script = shim_dir.join("build-x86.bat");
    let x64_build_script = shim_dir.join("build-x64.bat");
    let built_x86 = shim_dir.join("build").join("x86").join("wpcap.dll");
    let built_x64 = shim_dir.join("build").join("x64").join("wpcap.dll");
    let version_resource = shim_dir.join("shim-version.rc");
    let common_build_script = shim_dir.join("build-common.bat");
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("Cargo OUT_DIR is missing"));
    let output_x86 = out_dir.join("siljo-wpcap-x86.dll");
    let output_x64 = out_dir.join("siljo-libpcap-x64.dll");

    for path in [
        &source,
        &header,
        &longbow_diag_header,
        &x86_def,
        &x64_def,
        &x86_build_script,
        &x64_build_script,
        &common_build_script,
        &version_resource,
    ] {
        println!("cargo:rerun-if-changed={}", path.display());
    }

    if target_os == "windows" && target_env == "msvc" {
        if !source.is_file() || !x86_build_script.is_file() || !x64_build_script.is_file() {
            panic!(
                "PCem localhost shim source/build scripts are missing. Expected {}, {} and {}",
                source.display(),
                x86_build_script.display(),
                x64_build_script.display()
            );
        }

        // GNH 0.7.039 ships both PCem generations in one helper:
        // - PCem v17 Windows release is PE32/x86 and imports wpcap.dll.
        // - PCem vNext Windows builds are PE32+/x64 and import libpcap.dll.
        // Both DLLs are built from the same localhost shim source so transport
        // behavior and H289 telemetry stay identical across PCem versions.
        run_pcem_shim_build(&x86_build_script, "x86");
        run_pcem_shim_build(&x64_build_script, "x64");

        for (built, output, label) in [
            (&built_x86, &output_x86, "x86/wpcap"),
            (&built_x64, &output_x64, "x64/libpcap"),
        ] {
            if !built.is_file() {
                panic!(
                    "The {label} PCem pcap shim build succeeded but {} was not produced.",
                    built.display()
                );
            }

            fs::copy(built, output).unwrap_or_else(|error| {
                panic!(
                    "Could not stage freshly built {label} PCem localhost shim {} into {}: {error}",
                    built.display(),
                    output.display()
                )
            });
        }
    } else {
        // Non-Windows native builds cannot run the Visual Studio compiler.
        // The embedded PCem Windows shims are unreachable there, but keep
        // deterministic placeholder artifacts so include_bytes! still works.
        fs::write(&output_x86, []).expect("Could not stage non-Windows x86 placeholder");
        fs::write(&output_x64, []).expect("Could not stage non-Windows x64 placeholder");
    }
}

fn main() {
    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    let target_env = env::var("CARGO_CFG_TARGET_ENV").unwrap_or_default();
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap_or_else(|_| ".".into()));
    if target_os == "windows" {
        println!("cargo:rerun-if-changed=openkeeper_launcher.rs");
        println!("cargo:rerun-if-changed=openkeeper_classpath.txt");
        let out = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("OpenKeeper-GNH.exe");
        let status = Command::new(env::var_os("RUSTC").unwrap_or_else(|| "rustc".into()))
            .arg(manifest_dir.join("openkeeper_launcher.rs"))
            .args(["--crate-name", "openkeeper_gnh", "--edition=2021", "-C", "opt-level=s",
                   "-C", "strip=symbols", "--target"])
            .arg(env::var_os("TARGET").unwrap())
            .arg("-o").arg(out)
            .status().expect("Could not run rustc for OpenKeeper-GNH.exe");
        assert!(status.success(), "Failed to compile OpenKeeper-GNH.exe");
        screen_mirror_assets::verify(&manifest_dir).unwrap_or_else(|error| panic!("{error}"));
    }

    // GNH 0.7.039: stage both the legacy x86 wpcap shim (PCem v17) and the
    // x64 libpcap-compatible shim (PCem vNext) before Rust compiles
    // include_bytes!. Windows/MSVC builds rebuild both from checked-in source.
    prepare_pcem_pcap_shims(&manifest_dir, &target_os, &target_env);

    // The pcap crate normally creates a regular import for wpcap.dll, which
    // makes Windows refuse to start the whole helper when Npcap is absent.
    // Delay-load it instead: Direct Game UDP/TCP and PCem localhost mode can
    // then run without Npcap, while network-adapter mode checks the DLL before
    // it calls any pcap function.
    if target_os == "windows" && target_env == "msvc" {
        // `rustc-link-lib` is applied to the package library target when a
        // package contains both a library and a binary. The delay-load helper
        // is needed by the final EXE linker invocation, so pass it explicitly
        // to every binary target instead.
        println!("cargo:rustc-link-arg-bins=/DEFAULTLIB:delayimp.lib");
        println!("cargo:rustc-link-arg-bins=/DELAYLOAD:wpcap.dll");
    }

    tauri_build::build()
}
