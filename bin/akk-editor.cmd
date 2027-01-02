@echo off
setlocal
set "EXE=%~dp0..\src-tauri\target\release\akkhara_editor.exe"
if not exist "%EXE%" set "EXE=%~dp0..\src-tauri\target\debug\akkhara_editor.exe"
if not exist "%EXE%" (
  echo Akkhara Editor was not found. Build it first: npm run tauri build
  exit /b 1
)
start "" "%EXE%" %*
