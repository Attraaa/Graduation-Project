; Moti Setup — customisation of electron-builder's assisted NSIS installer (front/package.json build.nsis.include).
;
; electron-builder includes this file before its own script (app-builder-lib/templates/nsis) and inserts the custom*
; macros below at the points their names describe. The installer and the uninstaller are compiled separately (the
; uninstaller with BUILD_UNINSTALLER) by makensis -WX, where an unused function or variable fails the build: hence the
; !ifdef guards around functions and variables.
;
; What it changes (docs/development.md, "Windows 설치 파일"):
; - Korean-only wording without "(을)를"-style placeholders, Malgun Gothic and sharp text on scaled displays;
; - pages: welcome → privacy, camera and AI notice (privacy-agreement.txt) → folder → install → finish; no
;   "install for whom" page (always this user, no administrator rights), Cancel asks before quitting;
; - side art drawn for several display scales (build/installer-art);
; - a running Moti is asked to close (it saves the measurement it is recording) before it is forced, and a keyboard
;   analyzer left behind by a crash is stopped so reinstall/uninstall never meets locked files;
; - uninstall can also delete the settings, sign-in and records kept on this PC (unchecked by default);
; - the copy of Setup that electron-builder keeps for auto-updates (Moti has none) is not left on disk.

!include LogicLib.nsh

; Started by electron/main.ts from resources/keyboard (keyboard-detect/packaging/moti-keyboard.spec).
!define MOTI_KEYBOARD_EXE "moti-keyboard.exe"
; Electron's userData (electron/main.ts names the app Moti) under %APPDATA%, the analyzer cache under %LOCALAPPDATA%
; (keyboard-detect/packaging/entry.py).
!define MOTI_DATA_DIR "Moti"
!define MOTI_ART "${BUILD_RESOURCES_DIR}\installer-art"

!define MUI_ABORTWARNING
!define MUI_UNABORTWARNING

; Korean text of the standard pages. MUI2 language files keep a string that is already defined when the language is
; loaded, so these replace the generic ones ("Moti(을)를 …", "사용권 계약").
!define MUI_TEXT_LICENSE_TITLE "개인정보·카메라·AI 이용 안내"
!define MUI_TEXT_LICENSE_SUBTITLE "Moti가 수집하는 정보와 카메라·AI를 쓰는 방식을 확인해 주세요."
; One line above the notice: what users ask first (privacy-agreement.txt, 2. 카메라).
!define MUI_INNERTEXT_LICENSE_TOP "카메라 영상은 이 PC 안에서만 분석하며, 저장하거나 서버로 보내지 않습니다."
!define MUI_INNERTEXT_LICENSE_BOTTOM "내용에 동의하면 [동의함]을 눌러 주세요. 동의해야 Moti를 설치할 수 있습니다."
!define MUI_TEXT_DIRECTORY_TITLE "설치 위치"
!define MUI_TEXT_DIRECTORY_SUBTITLE "Moti를 설치할 폴더를 확인해 주세요."
!define MUI_TEXT_INSTALLING_TITLE "설치하는 중"
!define MUI_TEXT_INSTALLING_SUBTITLE "Moti를 설치하고 있습니다. 잠시만 기다려 주세요."
!define MUI_TEXT_FINISH_TITLE "설치 완료"
!define MUI_TEXT_FINISH_SUBTITLE "Moti를 설치했습니다."
!define MUI_TEXT_ABORT_TITLE "설치 중단"
!define MUI_TEXT_ABORT_SUBTITLE "설치를 마치지 못했습니다."
!define MUI_TEXT_ABORTWARNING "Moti 설치를 그만두시겠습니까?"
!define MUI_UNTEXT_UNINSTALLING_TITLE "제거하는 중"
!define MUI_UNTEXT_UNINSTALLING_SUBTITLE "Moti를 제거하고 있습니다. 잠시만 기다려 주세요."
!define MUI_UNTEXT_FINISH_TITLE "제거 완료"
!define MUI_UNTEXT_FINISH_SUBTITLE "Moti를 제거했습니다."
!define MUI_UNTEXT_ABORT_TITLE "제거 중단"
!define MUI_UNTEXT_ABORT_SUBTITLE "제거를 마치지 못했습니다."
!define MUI_UNTEXT_ABORTWARNING "Moti 제거를 그만두시겠습니까?"

!macro customHeader
  ; System-DPI aware: text stays sharp at 125–200 % instead of being stretched by Windows.
  ManifestDPIAware true
  !ifdef LANG_KOREAN
    ; The Korean language file uses Gulim; Malgun Gothic is the Windows UI font since Vista.
    SetFont /LANG=${LANG_KOREAN} "Malgun Gothic" 9
  !endif

  ; Page callbacks. They are defined here because this macro comes after the page declarations that create the MUI
  ; variables they use.
  !ifndef BUILD_UNINSTALLER
    !insertmacro motiFitSidebarFunction ""

    Function motiWelcomeShow
      Push $mui.WelcomePage.Image
      Push $mui.WelcomePage.Image.Bitmap
      Call motiFitSidebar
      Pop $mui.WelcomePage.Image.Bitmap
    FunctionEnd

    Function motiFinishShow
      Push $mui.FinishPage.Image
      Push $mui.FinishPage.Image.Bitmap
      Call motiFitSidebar
      Pop $mui.FinishPage.Image.Bitmap
    FunctionEnd

    !ifndef HIDE_RUN_AFTER_FINISH
      ; Same as electron-builder's finish page: start Moti through its Start menu shortcut, without elevation.
      Function motiStartApp
        ${if} ${isUpdated}
          StrCpy $1 "--updated"
        ${else}
          StrCpy $1 ""
        ${endif}
        ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
      FunctionEnd
    !endif
  !else
    !insertmacro motiFitSidebarFunction "un."

    Function un.motiWelcomeShow
      Push $0
      Push $1
      Push $2
      Push $mui.WelcomePage.Image
      Push $mui.WelcomePage.Image.Bitmap
      Call un.motiFitSidebar
      Pop $mui.WelcomePage.Image.Bitmap

      ; Shorten the text (130 → 96 dialog units) to make room for the data option under it.
      System::Call "*(i, i, i, i) p .r0"
      System::Call "user32::GetClientRect(p $mui.WelcomePage.Text, p r0)"
      System::Call "*$0(i, i, i .r1, i .r2)"
      System::Free $0
      IntOp $2 $2 * 96
      IntOp $2 $2 / 130
      System::Call "user32::SetWindowPos(p $mui.WelcomePage.Text, p 0, i 0, i 0, i r1, i r2, i 0x16)"

      ${NSD_CreateCheckbox} 120u 150u 195u 24u "이 PC에 남은 설정·로그인 정보·기록도 함께 삭제"
      Pop $motiDeleteCheckbox
      SetCtlColors $motiDeleteCheckbox "" "${MUI_BGCOLOR}"
      ${NSD_SetState} $motiDeleteCheckbox $motiDeleteUserData

      ; The next page removes Moti at once; the button says so instead of "다음".
      GetDlgItem $0 $HWNDPARENT 1
      SendMessage $0 ${WM_SETTEXT} 0 "STR:제거(&U)"
      Pop $2
      Pop $1
      Pop $0
    FunctionEnd

    Function un.motiWelcomeLeave
      ${NSD_GetState} $motiDeleteCheckbox $motiDeleteUserData
    FunctionEnd

    Function un.motiFinishShow
      Push $mui.FinishPage.Image
      Push $mui.FinishPage.Image.Bitmap
      Call un.motiFitSidebar
      Pop $mui.FinishPage.Image.Bitmap
      ${If} $motiDeleteUserData == ${BST_CHECKED}
        ${NSD_SetText} $mui.FinishPage.Text "Moti를 이 컴퓨터에서 제거했습니다.$\r$\n$\r$\n이 PC에 남아 있던 설정과 로그인 정보, 기록도 함께 삭제했습니다."
      ${EndIf}
    FunctionEnd
  !endif
!macroend

; ---------------------------------------------------------------------------------------------------------------------
; Side art. The image control of the welcome/finish pages grows with the display scale and the dialog font; MUI would
; stretch one bitmap to it pixel by pixel. Setup carries the art drawn at several widths (build/installer-art/
; generate.py: WIDTHS, height = width × 2.25), takes the closest one and scales it to the control's width; the plain
; bottom of the art may be cut.

!macro motiExtractSidebars
  InitPluginsDir
  File "/oname=$PLUGINSDIR\moti-sidebar-164.bmp" "${MOTI_ART}\sidebar-164.bmp"
  File "/oname=$PLUGINSDIR\moti-sidebar-194.bmp" "${MOTI_ART}\sidebar-194.bmp"
  File "/oname=$PLUGINSDIR\moti-sidebar-237.bmp" "${MOTI_ART}\sidebar-237.bmp"
  File "/oname=$PLUGINSDIR\moti-sidebar-290.bmp" "${MOTI_ART}\sidebar-290.bmp"
  File "/oname=$PLUGINSDIR\moti-sidebar-355.bmp" "${MOTI_ART}\sidebar-355.bmp"
  File "/oname=$PLUGINSDIR\moti-sidebar-434.bmp" "${MOTI_ART}\sidebar-434.bmp"
!macroend

; $3 control width, $4 closest width so far; uses $2 and $5.
!macro motiCloserWidth WIDTH
  IntOp $5 $3 - $4
  ${If} $5 < 0
    IntOp $5 0 - $5
  ${EndIf}
  IntOp $2 $3 - ${WIDTH}
  ${If} $2 < 0
    IntOp $2 0 - $2
  ${EndIf}
  ${If} $2 < $5
    StrCpy $4 ${WIDTH}
  ${EndIf}
!macroend

; Stack in: image control, the bitmap MUI put in it. Stack out: the bitmap now shown (MUI frees it with the page).
!macro motiFitSidebarFunction UN
  Function ${UN}motiFitSidebar
    Exch $1
    Exch
    Exch $0
    Push $2
    Push $3
    Push $4
    Push $5
    System::Call "*(i, i, i, i) p .r2"
    System::Call "user32::GetClientRect(p r0, p r2)"
    System::Call "*$2(i, i, i .r3, i)"
    System::Free $2
    ${If} $3 > 0
      StrCpy $4 164
      !insertmacro motiCloserWidth 194
      !insertmacro motiCloserWidth 237
      !insertmacro motiCloserWidth 290
      !insertmacro motiCloserWidth 355
      !insertmacro motiCloserWidth 434
      IntOp $5 $3 * 9
      IntOp $5 $5 / 4
      ; IMAGE_BITMAP, LR_LOADFROMFILE. The static control takes the bitmap's size; the page clips the bottom.
      StrCpy $2 "$PLUGINSDIR\moti-sidebar-$4.bmp"
      System::Call "user32::LoadImage(p 0, t r2, i 0, i r3, i r5, i 0x10) p .r2"
      ${If} $2 != 0
        SendMessage $0 0x0172 0 $2 ; STM_SETIMAGE
        System::Call "gdi32::DeleteObject(p r1)"
        StrCpy $1 $2
      ${EndIf}
    ${EndIf}
    Pop $5
    Pop $4
    Pop $3
    Pop $2
    Pop $0
    Exch $1
  FunctionEnd
!macroend

; ---------------------------------------------------------------------------------------------------------------------
; Pages. electron-builder's order is welcome (this hook) → privacy notice (license) → install-mode page, skipped by
; customInstallMode → folder → install → finish (customFinishPage).

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Moti 설치를 시작합니다"
  !define MUI_WELCOMEPAGE_TEXT "Moti는 컴퓨터로 일하는 동안 카메라와 AI로 자세와 작업 습관을 살펴보고, 자세를 바꾸거나 쉬어야 할 때를 알려 줍니다.$\r$\n$\r$\n카메라 영상은 이 PC 안에서만 분석하며 저장하거나 서버로 보내지 않습니다. 다음 화면에서 개인정보·카메라·AI 이용 안내를 확인해 주세요.$\r$\n$\r$\n계속하려면 [다음]을 눌러 주세요."
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW motiWelcomeShow
  !insertmacro MUI_PAGE_WELCOME

  ; There is no hook right before electron-builder's folder page; these defines are read by it.
  !define MUI_DIRECTORYPAGE_TEXT_TOP "아래 폴더에 Moti를 설치합니다. 다른 곳에 설치하려면 [찾아보기]를 눌러 폴더를 고르세요.$\r$\n$\r$\n준비되면 [설치]를 눌러 주세요."
  !define MUI_DIRECTORYPAGE_TEXT_DESTINATION "설치 폴더"
!macroend

!macro customFinishPage
  !ifndef HIDE_RUN_AFTER_FINISH
    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION motiStartApp
    !define MUI_FINISHPAGE_RUN_TEXT "지금 Moti 실행"
  !endif
  !define MUI_FINISHPAGE_TITLE "Moti 설치를 마쳤습니다"
  !define MUI_FINISHPAGE_TEXT "이제 Moti를 쓸 수 있습니다. 바탕 화면이나 시작 메뉴의 Moti로 언제든 실행할 수 있습니다."
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW motiFinishShow
  !insertmacro MUI_PAGE_FINISH
!macroend

!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Moti 제거"
  !define MUI_WELCOMEPAGE_TEXT "이 컴퓨터에서 Moti를 제거합니다. 실행 중인 Moti는 측정 기록을 저장한 뒤 닫힙니다.$\r$\n$\r$\n서버에 저장된 계정과 학습 기록은 지워지지 않습니다."
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW un.motiWelcomeShow
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE un.motiWelcomeLeave
  !insertmacro MUI_UNPAGE_WELCOME
!macroend

; Inserted right before electron-builder's uninstall finish page: these defines are read by it.
!macro customUninstallPage
  !define MUI_FINISHPAGE_TITLE "Moti를 제거했습니다"
  !define MUI_FINISHPAGE_TEXT "Moti를 이 컴퓨터에서 제거했습니다.$\r$\n$\r$\n이 PC의 설정과 로그인 정보는 남겨 두었습니다. 다시 설치하면 이어서 쓸 수 있습니다."
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW un.motiFinishShow
!macroend

; ---------------------------------------------------------------------------------------------------------------------
; Install for the current user, without administrator rights and without asking. A per-machine copy that an older
; Setup made is kept per-machine, so it is replaced instead of a second copy being added.

!macro customInstallMode
  ${if} $hasPerMachineInstallation == "1"
  ${andIf} $hasPerUserInstallation == "0"
    StrCpy $isForceMachineInstall "1"
  ${else}
    StrCpy $isForceCurrentInstall "1"
  ${endif}
!macroend
; multiUserUi.nsh tests for "customInstallmode" but inserts "customInstallMode"; this keeps both names working whether
; makensis compares macro names with or without case.
!ifmacrondef customInstallmode
  !macro customInstallmode
    !insertmacro customInstallMode
  !macroend
!endif

; ---------------------------------------------------------------------------------------------------------------------
; Closing Moti before its files are replaced or removed (installer section and uninstaller). electron-builder's default
; kills the processes at once, before Moti can save the measurement it is recording.

; ${RESULT} is 0 while a process with this file name runs for this user (for anyone in a per-machine install).
!macro motiFindProcess IMAGE RESULT
  ${If} $installMode == "all"
    nsExec::Exec `"$SYSDIR\cmd.exe" /C tasklist /FI "IMAGENAME eq ${IMAGE}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${IMAGE}\""`
  ${Else}
    nsExec::Exec `"$SYSDIR\cmd.exe" /C tasklist /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${IMAGE}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${IMAGE}\""`
  ${EndIf}
  Pop ${RESULT}
!macroend

; Without /F, taskkill asks the windows to close (WM_CLOSE): Moti then saves and quits like after the X button.
!macro motiStopProcess IMAGE OPTIONS
  ${If} $installMode == "all"
    nsExec::Exec `"$SYSDIR\cmd.exe" /C taskkill ${OPTIONS} /IM "${IMAGE}"`
  ${Else}
    nsExec::Exec `"$SYSDIR\cmd.exe" /C taskkill ${OPTIONS} /IM "${IMAGE}" /FI "USERNAME eq %USERNAME%"`
  ${EndIf}
  Pop $R2
!macroend

; The line above the progress bar; nothing else is printed there afterwards.
!macro motiStatus TEXT
  SetDetailsPrint textonly
  DetailPrint "${TEXT}"
  SetDetailsPrint none
!macroend

!macro customCheckAppRunning
  !ifdef BUILD_UNINSTALLER
    !define /redef MOTI_NEXT_STEP "제거"
  !else
    !define /redef MOTI_NEXT_STEP "설치"
  !endif

  !insertmacro motiFindProcess "${APP_EXECUTABLE_FILENAME}" $R0
  ${If} $R0 == 0
    ${IfNot} ${isUpdated}
    ${AndIfNot} ${Cmd} `MessageBox MB_OKCANCEL|MB_ICONINFORMATION|MB_TOPMOST "Moti가 실행 중입니다.$\r$\n[확인]을 누르면 측정 중인 기록을 저장하고 Moti를 닫은 다음 ${MOTI_NEXT_STEP}를 계속합니다." /SD IDOK IDOK`
      Quit
    ${EndIf}
    !insertmacro motiStatus "실행 중인 Moti를 닫는 중..."
    !insertmacro motiStopProcess "${APP_EXECUTABLE_FILENAME}" ""
    ; electron/main.ts waits up to 5 s for the screen to save before it closes.
    StrCpy $R1 0
    ${Do}
      Sleep 500
      !insertmacro motiFindProcess "${APP_EXECUTABLE_FILENAME}" $R0
      ${If} $R0 != 0
        ${ExitDo}
      ${EndIf}
      IntOp $R1 $R1 + 1
      ${If} $R1 >= 24
        ${ExitDo}
      ${EndIf}
    ${Loop}
    ${If} $R0 == 0
      !insertmacro motiStopProcess "${APP_EXECUTABLE_FILENAME}" "/F /T"
    ${EndIf}
  ${EndIf}

  ; The keyboard analyzer ends with Moti. One left behind by a crash or a forced stop would keep files of the install
  ; folder open; it has no window and nothing to save.
  !insertmacro motiStopProcess "${MOTI_KEYBOARD_EXE}" "/F"

  StrCpy $R1 0
  ${Do}
    !insertmacro motiFindProcess "${APP_EXECUTABLE_FILENAME}" $R0
    !insertmacro motiFindProcess "${MOTI_KEYBOARD_EXE}" $R2
    ${If} $R0 != 0
    ${AndIf} $R2 != 0
      ${ExitDo}
    ${EndIf}
    IntOp $R1 $R1 + 1
    ${If} $R1 < 6
      Sleep 500
    ${Else}
      ; Most likely a Moti started as administrator, which only the user can close.
      ${IfNot} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST "Moti를 닫지 못했습니다.$\r$\nMoti를 직접 닫은 뒤 [다시 시도]를 눌러 주세요." /SD IDCANCEL IDRETRY`
        Quit
      ${EndIf}
      StrCpy $R1 0
      !insertmacro motiStopProcess "${APP_EXECUTABLE_FILENAME}" "/F /T"
      !insertmacro motiStopProcess "${MOTI_KEYBOARD_EXE}" "/F"
    ${EndIf}
  ${Loop}

  !insertmacro motiStatus "Moti를 ${MOTI_NEXT_STEP}하는 중..."
!macroend

; ---------------------------------------------------------------------------------------------------------------------
; Installer.

!macro customInit
  !insertmacro motiExtractSidebars
!macroend

; The previous version's uninstaller failed (electron-builder's message is English only).
!macro customUnInstallCheck
  ${If} ${Errors}
    DetailPrint "이전 버전의 제거 프로그램을 실행하지 못했습니다."
  ${ElseIf} $R0 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST "이전에 설치된 Moti를 정리하지 못했습니다. (오류 $R0)$\r$\nMoti 창을 모두 닫은 뒤 설치 프로그램을 다시 실행해 주세요." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
!macroend

; electron-builder keeps a copy of Setup for electron-updater's differential downloads. Moti has no auto-update, so the
; copy, as large as Setup, would only take space and stay after an uninstall.
!macro motiRemoveSetupCopy
  !ifdef APP_INSTALLER_STORE_FILE
    Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
    ${StdUtils.GetParentPath} $R0 "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
    ${If} $R0 != ""
      RMDir "$R0"
    ${EndIf}
  !endif
!macroend

!macro customInstall
  ${If} $installMode == "all"
    SetShellVarContext current
  ${EndIf}
  !insertmacro motiRemoveSetupCopy
  ${If} $installMode == "all"
    SetShellVarContext all
  ${EndIf}
!macroend

; ---------------------------------------------------------------------------------------------------------------------
; Uninstaller.

!ifdef BUILD_UNINSTALLER
  Var motiDeleteCheckbox
  Var motiDeleteUserData
!endif

!macro customUnInit
  StrCpy $motiDeleteUserData ${BST_UNCHECKED}
  ${IfNot} ${Silent}
    !insertmacro motiExtractSidebars
  ${EndIf}
!macroend

; Runs after Moti is closed, before the installed files are removed. Skipped when a newer Setup runs this uninstaller
; to replace the version (--updated).
!macro customUnInstall
  ${IfNot} ${isUpdated}
    ${If} $installMode == "all"
      SetShellVarContext current
    ${EndIf}
    !insertmacro motiRemoveSetupCopy
    ${If} $motiDeleteUserData == ${BST_CHECKED}
      RMDir /r "$APPDATA\${MOTI_DATA_DIR}"
      RMDir /r "$LOCALAPPDATA\${MOTI_DATA_DIR}"
    ${EndIf}
    ${If} $installMode == "all"
      SetShellVarContext all
    ${EndIf}
  ${EndIf}
!macroend
