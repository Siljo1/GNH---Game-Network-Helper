Siljo PCem localhost PCAP shim — GNH 0.7.039

GNH supports both current Windows PCem layouts from the same shim source:

PCem v17 (official Windows release)
- PE32 / x86
- imports wpcap.dll
- build-x86.bat produces the x86 shim
- GNH installs it next to PCem.exe as wpcap.dll

PCem vNext (current Windows development build)
- PE32+ / x64
- imports libpcap.dll
- build-x64.bat produces the x64 shim
- GNH embeds that build and installs it next to PCem.exe as libpcap.dll

Do not manually rename/copy the GNH shim. Launch PCem through GNH localhost-DLL
mode and GNH reads the PCem PE architecture/import name, backs up the native
PCAP DLL as *.original.dll, and installs the matching shim automatically.
Network-adapter mode restores the original DLL.

Both architectures expose the same virtual device:
- name: siljo-pcem-relay
- description: Siljo Planet Relay (localhost)

The localhost data/telemetry ports remain controlled by SILJO_HELPER_PORT,
SILJO_PCEM_PORT, SILJO_DIAG_PORT and SILJO_DIAG_SAMPLE.

GNH 0.7.039 vNext compatibility diagnostics
- x64 localhost launch forces existing vNext pcem.cfg network keys to:
  net_type = 0
  pcap_device = siljo-pcem-relay
- original network-key values are stored in a tiny .gnh-network sidecar and are
  restored when PCem is launched in normal/native-adapter mode through GNH.
- H294 is x64-only and emits one-shot PCAP API trace events for lib_version,
  device enumeration, open_live, nonblocking setup, filter setup, first TX,
  first RX poll/packet and close. Hot polling is not logged per packet.
- PCem vNext may reopen the selected PCAP device using a runtime-generated
  libpcap alias instead of the literal siljo-pcem-relay name. The x64 shim
  accepts that alias and maps it to the same localhost backend; H294 reports
  only alias length + FNV-1a hash, never the source string itself.
- H289 RX-consume telemetry remains available for both x86/v17 and x64/vNext.
