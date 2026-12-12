$ErrorActionPreference = "Stop"

$desktop = Split-Path -Parent $MyInvocation.MyCommand.Path
$srcRoot = Split-Path -Parent $desktop
$webRoot = Join-Path $srcRoot "web"
$game = Join-Path $desktop "game"
$vendor = Join-Path $desktop "vendor\webview2"

if (-not (Test-Path $webRoot)) { throw "Web source not found: $webRoot" }
if (-not (Test-Path $vendor)) { throw "WebView2 vendor files not found: $vendor" }

Write-Host "[Fenghuo] Syncing web application..."
if (Test-Path $game) { Remove-Item -Recurse -Force $game }
New-Item -ItemType Directory -Force -Path $game | Out-Null

$files = @("index.html", "china.html", "favicon.svg")
foreach ($file in $files) {
    Copy-Item (Join-Path $webRoot $file) $game -Force
}
Copy-Item (Join-Path $webRoot "css") $game -Recurse -Force
Copy-Item (Join-Path $webRoot "js") $game -Recurse -Force
Copy-Item (Join-Path $webRoot "assets") $game -Recurse -Force

Write-Host "[Fenghuo] Copying WebView2 runtime..."
Copy-Item (Join-Path $vendor "*.dll") $desktop -Force

$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { throw "csc.exe not found" }

Write-Host "[Fenghuo] Compiling desktop shell..."
$out = Join-Path $desktop "烽火.exe"
$icon = Join-Path $desktop "app.ico"
$manifest = Join-Path $desktop "app.manifest"
$coreDll = Join-Path $vendor "Microsoft.Web.WebView2.Core.dll"
$winFormsDll = Join-Path $vendor "Microsoft.Web.WebView2.WinForms.dll"
$program = Join-Path $desktop "Program.cs"

& $csc /nologo /target:winexe /platform:x64 "/out:$out" "/win32icon:$icon" "/win32manifest:$manifest" `
    /r:System.dll /r:System.Core.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll `
    "/r:$coreDll" "/r:$winFormsDll" $program
if ($LASTEXITCODE -ne 0) { throw "Compile failed: $LASTEXITCODE" }

Copy-Item $out (Join-Path $desktop "Fenghuo.exe") -Force
Write-Host "[Fenghuo] Build complete: $out"
