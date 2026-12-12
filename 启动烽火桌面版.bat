@echo off
cd /d "%~dp0"
if exist "src\desktop\Fenghuo.exe" (
  start "" "src\desktop\Fenghuo.exe"
) else (
  echo src\desktop\Fenghuo.exe not found
)
