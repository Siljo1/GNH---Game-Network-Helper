# Native Screen Mirror sources

Six Windows C++ helper projects are built and staged by
`npm run build:screenmirror` from the repository root. Visual Studio C++/CMake and
an x64 Windows SDK are required. No game files or prebuilt helpers are included.

| Project | Internal version | Output |
| --- | --- | --- |
| DSJNetplay | 1.6.1 | dsj-netplay.exe |
| FIFAClassicNetplay | 2.6.3 | fifaclassic-netplay.exe |
| InternationalTennisNetplay | 0.6.2 | international-tennis-netplay.exe |
| NBAJamTENetplay | 1.8.3 | nbajamte-netplay.exe |
| RiseOfTheRobotsNetplay | 0.5.2 | rise-netplay.exe |
| SuperOffRoadNetplay | 0.5.2 | super-offroad-netplay.exe |

`GnhVersion.cmake` adds GNH-owned Windows product metadata using the root package
version. It does not alter native protocol versions. DSJ includes two portable
CMake test targets, also run in CI; the other applications use Windows APIs.
The root MIT license applies to owned source. Do not add game assets to this tree.
