@echo off
rem Runs npm in the HoldemWeb repo root using portable Node.js in ..\node-22 (or npm on PATH).
setlocal
set "ROOT=%~dp0"
set "NODE_DIR="
if exist "%ROOT%..\..\node-22\npm.cmd" (
  set "NODE_DIR=%ROOT%..\..\node-22"
)
if defined NODE_DIR (
  set "PATH=%NODE_DIR%;%PATH%"
)
pushd "%ROOT%.."
call npm %*
set "RC=%errorlevel%"
popd
exit /b %RC%
