//! Optional direct Screen Mirror HOST mappings. Other DOSBox/IPX paths use relay/P2P.
use std::net::Ipv4Addr;
use std::sync::{Arc, atomic::AtomicBool};
#[cfg(windows)]
use std::sync::atomic::Ordering;

pub fn ports(host: bool, enabled: bool, input: u16) -> Vec<(&'static str, u16)> {
    if !host || !enabled || input == 0 || input == u16::MAX { return Vec::new(); }
    vec![("UDP", input), ("TCP", input + 1)]
}

fn requests(input: u16) -> String {
    ports(true, true, input).iter().map(|(protocol, port)| format!("@{{P='{protocol}';E={port}}}")).collect::<Vec<_>>().join(",")
}

fn add_script(client: Ipv4Addr, input: u16, owner: &str) -> String {
    format!("$ErrorActionPreference='Stop'; $client='{client}'; $owner='{owner}'; $req=@({}); \
        $maps=(New-Object -ComObject HNetCfg.NATUPnP).StaticPortMappingCollection; \
        if($null -eq $maps){{Write-Output 'NO_IGD'; exit 3}}; \
        foreach($r in $req){{ \
          $old=$maps | Where-Object {{[int]$_.ExternalPort -eq $r.E -and $_.Protocol -eq $r.P}} | Select-Object -First 1; \
          if($null -ne $old){{ \
            if($old.InternalClient -eq $client -and [int]$old.InternalPort -eq $r.E -and $old.Enabled){{Write-Output ('EXISTS|'+$r.P+'|'+$r.E)}} \
            else{{Write-Output ('CONFLICT|'+$r.P+'|'+$r.E)}} \
          }}else{{ \
            try{{$null=$maps.Add([int]$r.E,$r.P,[int]$r.E,$client,$true,$owner); Write-Output ('ADDED|'+$r.P+'|'+$r.E)}} \
            catch{{Write-Output ('FAILED|'+$r.P+'|'+$r.E)}} \
          }} \
        }}", requests(input))
}

fn remove_script(client: Ipv4Addr, input: u16, owner: &str) -> String {
    format!("$ErrorActionPreference='SilentlyContinue'; $client='{client}'; $owner='{owner}'; $req=@({}); \
        $maps=(New-Object -ComObject HNetCfg.NATUPnP).StaticPortMappingCollection; \
        if($null -ne $maps){{foreach($r in $req){{ \
          $old=$maps | Where-Object {{[int]$_.ExternalPort -eq $r.E -and $_.Protocol -eq $r.P}} | Select-Object -First 1; \
          if($null -ne $old -and $old.InternalClient -eq $client -and [int]$old.InternalPort -eq $r.E -and [string]$old.Description -ceq $owner){{ $maps.Remove([int]$r.E,$r.P) }} \
        }}}}", requests(input))
}

#[cfg(windows)]
fn powershell(script: &str, timeout_secs: u64) -> Result<String, String> {
    use std::{io::Read, os::windows::process::CommandExt, process::{Command, Stdio}, time::{Duration, Instant}};
    let mut child = Command::new("powershell").creation_flags(0x08000000)
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script])
        .stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|e| e.to_string())?;
    let deadline = Instant::now() + Duration::from_secs(timeout_secs);
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(50)),
            other => {
                let _ = child.kill(); let _ = child.wait();
                return Err(match other { Err(e) => e.to_string(), _ => "router discovery timed out".into() });
            }
        }
    }
    let mut bytes = Vec::new();
    if let Some(out) = child.stdout.take() { let _ = out.take(8192).read_to_end(&mut bytes); }
    Ok(String::from_utf8_lossy(&bytes).trim().to_string())
}

#[cfg(windows)]
pub fn run(stop: Arc<AtomicBool>, input: u16, client: Ipv4Addr, report: impl Fn(String)) {
    use std::time::{Duration, SystemTime, UNIX_EPOCH};
    if stop.load(Ordering::SeqCst) || ports(true, true, input).is_empty() { return; }
    let owner = format!("GNH ScreenMirror {} {}", std::process::id(), SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos());
    struct Lease { client: Ipv4Addr, input: u16, owner: String }
    impl Drop for Lease {
        fn drop(&mut self) { let _ = powershell(&remove_script(self.client, self.input, &self.owner), 6); }
    }
    // Even a timed-out Add may have created a rule. Cleanup always checks this
    // exact unique owner plus client/port; existing/manual mappings stay intact.
    let _lease = Lease { client, input, owner };
    match powershell(&add_script(client, input, &_lease.owner), 8) {
        Ok(status) => report(format!("Screen Mirror HOST UPnP: {}. Existing rules are preserved; test external reachability separately.", if status.is_empty() { "no router confirmation" } else { &status })),
        Err(error) => report(format!("Screen Mirror HOST UPnP unavailable: {error}. Use the working manual UDP {input} / TCP {} forwarding.", input + 1)),
    }
    while !stop.load(Ordering::SeqCst) { std::thread::sleep(Duration::from_millis(200)); }
}

#[cfg(not(windows))]
pub fn run(_: Arc<AtomicBool>, _: u16, _: Ipv4Addr, report: impl Fn(String)) {
    report("Screen Mirror UPnP requires Windows. Keep manual forwarding.".into());
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn only_host_exact_input_video() {
        assert_eq!(ports(true,true,55280),vec![("UDP",55280),("TCP",55281)]);
        assert!(ports(false,true,55280).is_empty());
        assert!(ports(true,false,55280).is_empty());
        assert!(ports(true,true,0).is_empty());
        assert!(ports(true,true,65535).is_empty());
    }
    #[test] fn never_replaces_existing_mapping_and_deletes_only_own_rules() {
        let ip=Ipv4Addr::new(192,168,1,9);
        let add=add_script(ip,55280,"GNH ScreenMirror test");
        assert!(add.contains("CONFLICT|") && add.contains("EXISTS|"));
        assert!(!add.contains(".Remove("));
        let remove=remove_script(ip,55280,"GNH ScreenMirror test");
        assert!(remove.contains("Description -ceq $owner"));
        assert!(remove.contains("InternalClient -eq $client"));
        assert!(remove.contains("InternalPort -eq $r.E"));
        assert!(remove.contains("P='UDP';E=55280") && remove.contains("P='TCP';E=55281"));
    }
}
