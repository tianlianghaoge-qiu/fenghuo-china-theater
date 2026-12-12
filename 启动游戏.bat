@echo off
cd /d "%~dp0"
if exist "src\desktop\Fenghuo.exe" (
  start "" "src\desktop\Fenghuo.exe"
) else (
  start "" "src\web\index.html"
)
