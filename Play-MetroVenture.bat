@echo off
title MetroVenture 3D - Offline
rem Double-click this file to play MetroVenture 3D with no internet, no server
rem and no install. It opens a single self-contained HTML file in your browser.
rem Your save is stored in this browser's localStorage, on this PC only.

set "GAME=%~dp0offline\MetroVenture-3D-offline.html"

if not exist "%GAME%" (
  echo Offline build not found - building it now...
  where node >nul 2>nul
  if errorlevel 1 (
    echo.
    echo Could not find Node.js to build the game.
    echo Install Node.js from https://nodejs.org, or use the prebuilt file at:
    echo   %GAME%
    pause
    exit /b 1
  )
  node "%~dp0tools\build-offline.mjs"
  if errorlevel 1 (
    echo Build failed.
    pause
    exit /b 1
  )
)

start "" "%GAME%"
exit /b 0
