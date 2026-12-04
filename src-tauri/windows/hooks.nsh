; Called before Tauri checks whether the application is still running.
; An update waits for its own GNH process to close, without killing another instance.
!macro NSIS_HOOK_PREINSTALL
  ${GetOptions} $CMDLINE "/GNHWAITPID=" $0
  ${IfNot} ${Errors}
    System::Call 'kernel32::OpenProcess(i 0x00100000, i 0, i r0) p.r1'
    ${If} $1 != 0
      System::Call 'kernel32::WaitForSingleObject(p r1, i 45000) i.r2'
      System::Call 'kernel32::CloseHandle(p r1)'
      ${If} $2 != 0
        MessageBox MB_OK|MB_ICONSTOP "GNH did not close in time. Close GNH and run this installer again."
        SetErrorLevel 2
        Abort
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend

Var GnhConfigError
Var GnhWritableFilename

; Keep settings in $INSTDIR while leaving program binaries administrator-owned.
; Use an empty file as the first-launch slot; existing settings are never copied
; from the package or truncated. The application can populate it without elevation.
Function GnhPrepareWritableFile
  Push $0
  Push $1
  Push $2
  Push $3
  Push $4
  Push $5
  Push $6
  Push $7
  StrCpy $GnhConfigError ""

  System::Call 'kernel32::GetFileAttributesW(w "$INSTDIR\$GnhWritableFilename") i.r0'
  ${If} $0 == -1
    ClearErrors
    FileOpen $0 "$INSTDIR\$GnhWritableFilename" a
    ${If} ${Errors}
      StrCpy $GnhConfigError "Could not create $GnhWritableFilename in the installation folder."
    ${Else}
      FileClose $0
    ${EndIf}
  ${Else}
    IntOp $1 $0 & 0x410
    ${If} $1 != 0
      StrCpy $GnhConfigError "$GnhWritableFilename must be a regular file."
    ${EndIf}
  ${EndIf}

  ${If} $GnhConfigError == ""
    ; Hold the checked file without FILE_SHARE_DELETE while updating its ACL.
    ; FILE_FLAG_OPEN_REPARSE_POINT prevents following a substituted symbolic link.
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\$GnhWritableFilename", i 0x80, i 3, p 0, i 3, i 0x00200000, p 0) p.r3'
    IntOp $5 $3 + 0
    ${If} $5 == -1
      StrCpy $GnhConfigError "Could not inspect $GnhWritableFilename permissions."
    ${Else}
      System::Alloc 52
      Pop $4
      ${If} $4 == 0
        StrCpy $GnhConfigError "Could not allocate $GnhWritableFilename file information."
      ${Else}
        System::Call 'kernel32::GetFileInformationByHandle(p r3, p r4) i.r5'
        ${If} $5 == 0
          StrCpy $GnhConfigError "Could not inspect $GnhWritableFilename file information."
        ${Else}
          ; BY_HANDLE_FILE_INFORMATION: attributes at 0, number of links at 40.
          System::Call '*$4(i.r6)'
          IntOp $5 $4 + 40
          System::Call '*$5(i.r7)'
          IntOp $6 $6 & 0x410
          ${If} $6 != 0
          ${OrIf} $7 != 1
            StrCpy $GnhConfigError "$GnhWritableFilename must be a regular file with a single link."
          ${Else}
            ; Built-in Users SID works independently of the Windows language.
            ; Generic read/write applies only to this file; no directory grant.
            nsExec::ExecToStack '"$SYSDIR\icacls.exe" "$INSTDIR\$GnhWritableFilename" /grant "*S-1-5-32-545:(GR,GW)"'
            Pop $0
            Pop $1
            ${If} $0 != 0
              StrCpy $GnhConfigError "Could not grant read/write access to $GnhWritableFilename (icacls $0): $1"
            ${EndIf}
          ${EndIf}
        ${EndIf}
        System::Free $4
      ${EndIf}
      System::Call 'kernel32::CloseHandle(p r3)'
    ${EndIf}
  ${EndIf}

  Pop $7
  Pop $6
  Pop $5
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
  ${If} $GnhConfigError != ""
    ${If} $GnhWritableFilename == "config.json"
      MessageBox MB_OK|MB_ICONSTOP "$GnhConfigError"
      SetErrorLevel 2
      Abort
    ${Else}
      DetailPrint "$GnhConfigError"
    ${EndIf}
  ${EndIf}
FunctionEnd

!macro NSIS_HOOK_POSTINSTALL
  StrCpy $GnhWritableFilename "config.json"
  Call GnhPrepareWritableFile
  StrCpy $GnhWritableFilename "minecraft-server-options.json"
  Call GnhPrepareWritableFile
  ; Website sign-in was removed. Retire its installation-local token on update.
  Delete "$INSTDIR\website-account.bin"
  ClearErrors
  StrCpy $GnhWritableFilename "gnh.log"
  Call GnhPrepareWritableFile
!macroend
