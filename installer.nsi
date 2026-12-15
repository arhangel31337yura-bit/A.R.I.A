Unicode true
Name "A.R.I.A. Desktop"
OutFile "dist/ARIA-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\ARIA"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Page instfiles
Section
SetOutPath "$INSTDIR"
File /r "dist\win-unpacked\*.*"
WriteUninstaller "$INSTDIR\Uninstall.exe"
CreateShortcut "$SMPROGRAMS\A.R.I.A.lnk" "$INSTDIR\ARIA.exe"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ARIA" "DisplayName" "A.R.I.A. Desktop"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ARIA" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
Delete "$SMPROGRAMS\A.R.I.A.lnk"
DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ARIA"
Delete "$INSTDIR\Uninstall.exe"
Delete "$INSTDIR\ARIA.exe"
Delete "$INSTDIR\*.dll"
Delete "$INSTDIR\*.pak"
Delete "$INSTDIR\*.bin"
Delete "$INSTDIR\icudtl.dat"
Delete "$INSTDIR\vk_swiftshader_icd.json"
Delete "$INSTDIR\LICENSE*"
Delete "$INSTDIR\resources\app.asar"
Delete "$INSTDIR\locales\*.pak"
RMDir "$INSTDIR\locales"
RMDir "$INSTDIR\resources"
RMDir "$INSTDIR"
SectionEnd
