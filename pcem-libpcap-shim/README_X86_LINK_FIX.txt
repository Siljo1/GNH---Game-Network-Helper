MVP10.1 x86 linker fix
=======================

Fixes:
LNK2001 unresolved external symbol _pcap_...

Cause:
The x86 .def file manually aliased export names to symbols with a leading
underscore. With this MSVC toolchain that made LINK search for the wrong names.

Fix:
wpcap-x86.def now lists normal undecorated PCAP export names, same as the x64
DEF file. LINK maps them to the compiled x86 C symbols.

Also removes the duplicate _CRT_SECURE_NO_WARNINGS command-line definition.

Steps:
1. Replace/extract these files.
2. Run:
   build-x86.bat
3. Check PCem architecture:
   dumpbin /headers D:\DosBox\PCem\PCem.exe | findstr /i machine
4. Install only the DLL matching PCem.exe:
   install-to-pcem.bat

Never put x64 wpcap.dll next to an x86 PCem.exe, or vice versa.
