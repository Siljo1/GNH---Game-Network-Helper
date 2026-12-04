//! The same hook watchers can report to the UI or an elevated broker's status file.
use std::{fs::OpenOptions, io::Write, path::PathBuf, sync::{Arc, Mutex}};

#[derive(Clone)]
pub struct RouteHookReporter(Arc<dyn Fn(&str, String) + Send + Sync>);

impl RouteHookReporter {
    pub fn new(report: impl Fn(&str, String) + Send + Sync + 'static) -> Self {
        Self(Arc::new(report))
    }

    pub fn status_file(path: PathBuf) -> Self {
        let lock = Mutex::new(());
        Self::new(move |kind, message| {
            let Ok(_guard) = lock.lock() else { return; };
            // The parent removes this file when the broker is no longer wanted.
            // Never recreate it after cleanup or a stopped watcher.
            let Ok(mut file) = OpenOptions::new().append(true).open(&path) else { return; };
            let record = match kind {
                "error" => "ERROR",
                "broker-running" => "RUNNING",
                "broker-pulse" => "PULSE",
                "broker-done" => "DONE",
                _ => "STATUS",
            };
            let clean = message.replace(['\r', '\n'], " ");
            let _ = writeln!(file, "{record}|{clean}");
            let _ = file.flush();
        })
    }

    pub fn emit(&self, kind: &str, message: String) { (self.0)(kind, message); }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn concurrent_broker_reports_preserve_complete_records_and_stop_after_cleanup() {
        let path = std::env::temp_dir().join(format!("gnh-route-report-test-{}.status", std::process::id()));
        std::fs::write(&path, "").unwrap();
        let reporter = RouteHookReporter::status_file(path.clone());
        let mut workers = Vec::new();
        for worker in 0..4 {
            let output = reporter.clone();
            workers.push(std::thread::spawn(move || {
                for line in 0..20 { output.emit("hook-status", format!("worker={worker} line={line}\nnext")); }
            }));
        }
        for worker in workers { worker.join().unwrap(); }
        let text = std::fs::read_to_string(&path).unwrap();
        assert_eq!(text.lines().count(), 80);
        assert!(text.lines().all(|line| line.starts_with("STATUS|worker=") && line.ends_with(" next")));
        reporter.emit("error", "cancelled\r\nno game".into());
        assert!(std::fs::read_to_string(&path).unwrap().ends_with("ERROR|cancelled  no game\n"));
        std::fs::remove_file(&path).unwrap();
        reporter.emit("hook-status", "late event".into());
        assert!(!path.exists());
    }
}
