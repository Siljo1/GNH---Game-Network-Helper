#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--stop-installed-relay")) {
        let stopped = siljo_relay_host_lib::stop_installed_from_installer();
        std::process::exit(if stopped { 0 } else { 1 });
    }
    siljo_relay_host_lib::run();
}
