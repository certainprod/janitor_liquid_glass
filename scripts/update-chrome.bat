@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update-chrome.ps1" %*
pause
