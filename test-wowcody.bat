@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

set "NODE_EXE="
for /f "delims=" %%I in ('where node 2^>nul') do (
  if not defined NODE_EXE set "NODE_EXE=%%I"
)
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LocalAppData%\Programs\nodejs\node.exe" set "NODE_EXE=%LocalAppData%\Programs\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramData%\chocolatey\lib\nodejs\tools\nodejs\node.exe" set "NODE_EXE=%ProgramData%\chocolatey\lib\nodejs\tools\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramData%\nvm\current\node.exe" set "NODE_EXE=%ProgramData%\nvm\current\node.exe"
if not defined NODE_EXE if exist "%UserProfile%\.volta\bin\node.exe" set "NODE_EXE=%UserProfile%\.volta\bin\node.exe"
if not defined NODE_EXE if exist "%UserProfile%\scoop\apps\nodejs\current\node.exe" set "NODE_EXE=%UserProfile%\scoop\apps\nodejs\current\node.exe"
if not defined NODE_EXE if exist "%UserProfile%\scoop\apps\nodejs-lts\current\node.exe" set "NODE_EXE=%UserProfile%\scoop\apps\nodejs-lts\current\node.exe"
if not defined NODE_EXE if exist "%AppData%\nvm\nodejs\node.exe" set "NODE_EXE=%AppData%\nvm\nodejs\node.exe"

if not defined NODE_EXE (
  echo [FAIL] Node.js was not found on this PC.
  pause
  exit /b 1
)

echo Running GitHub secret-leak check...
"%NODE_EXE%" scripts\check-secrets.js
if errorlevel 1 exit /b 1

echo Running end-to-end app verification suite...
"%NODE_EXE%" scripts\test-app.js
set "EXIT_CODE=%ERRORLEVEL%"
pause
exit /b %EXIT_CODE%
