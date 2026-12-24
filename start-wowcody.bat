@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

set "WOWCODY_PORT=3000"
if exist ".env" (
  for /f "usebackq tokens=1,2 delims==" %%A in (".env") do (
    if /i "%%A"=="PORT" set "WOWCODY_PORT=%%B"
  )
)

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

echo Checking for existing listener on port %WOWCODY_PORT%...
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":%WOWCODY_PORT% " ^| findstr "LISTENING"') do (
  if not defined NODE_EXE (
    for /f "usebackq delims=" %%X in (`powershell -NoProfile -Command "(Get-Process -Id %%P -ErrorAction SilentlyContinue).Path" 2^>nul`) do (
      if exist "%%X" (
        for %%N in ("%%X") do if /i "%%~nxN"=="node.exe" set "NODE_EXE=%%X"
      )
    )
  )
  echo Stopping old server PID %%P on port %WOWCODY_PORT%...
  taskkill /PID %%P /F >nul 2>&1
)

if not defined NODE_EXE (
  echo [ERROR] Node.js was not found on this PC.
  echo Install Node.js LTS from https://nodejs.org or run:
  echo   winget install OpenJS.NodeJS.LTS
  pause
  exit /b 1
)

echo Using Node.js: "%NODE_EXE%"
echo Checking Firebase configuration...
"%NODE_EXE%" scripts\check-firebase.js

echo.
echo Starting WowCody server on http://localhost:%WOWCODY_PORT% ...
"%NODE_EXE%" server.js
pause
