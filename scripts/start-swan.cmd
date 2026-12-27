@echo off
rem Author: Claude Opus 5.6
rem Date: 27-Dec-2026
rem PURPOSE: Double-click start for MrGoose from this folder, using the chats, settings and Arena sign-in of the usual
rem          MrGoose folder beside it (..\MrGoose, or MRGOOSE_MAIN when set). Which layout opens is the choice in Settings.
rem          Only one MrGoose runs on the same data at a time: with the other one open, this one closes again.
rem SRP/DRY check: Pass - only paths. Starting is npm start; the data paths are the ones runtime-paths.js reads.
setlocal
title MrGoose, Swan Singer layout (keep open)
if not defined MRGOOSE_MAIN set "MRGOOSE_MAIN=%~dp0..\..\MrGoose"
for %%I in ("%MRGOOSE_MAIN%") do set "MRGOOSE_MAIN=%%~fI"
if not exist "%MRGOOSE_MAIN%\data\" (
  echo The usual MrGoose folder was not found at %MRGOOSE_MAIN%.
  pause
  exit /b 1
)
set "MRGOOSE_DATA_DIR=%MRGOOSE_MAIN%\data"
set "MRGOOSE_DB_PATH=%MRGOOSE_MAIN%\backend\bin\Debug\net10.0\mrgoose.db"
cd /d "%~dp0.."
call npm start
if errorlevel 1 pause
