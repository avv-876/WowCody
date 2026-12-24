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
  for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":3000 " ^| findstr "LISTENING"') do (
    for /f "usebackq delims=" %%X in (`powershell -NoProfile -Command "(Get-Process -Id %%P -ErrorAction SilentlyContinue).Path" 2^>nul`) do (
      if exist "%%X" (
        for %%N in ("%%X") do if /i "%%~nxN"=="node.exe" set "NODE_EXE=%%X"
      )
    )
  )
)

if not defined NODE_EXE (
  echo [FAIL] Node.js was not found on this PC.
  echo Install Node.js LTS from https://nodejs.org or run:
  echo   winget install OpenJS.NodeJS.LTS
  pause
  exit /b 1
)

echo Using Node.js: "%NODE_EXE%"
"%NODE_EXE%" scripts\check-firebase.js
set "EXIT_CODE=%ERRORLEVEL%"
echo.
if not "%EXIT_CODE%"=="0" (
  echo Firebase check returned exit code %EXIT_CODE%.
) else (
  echo You can now run .\start-wowcody.bat to restart WowCody with the updated .env.
)
pause
exit /b %EXIT_CODE%
