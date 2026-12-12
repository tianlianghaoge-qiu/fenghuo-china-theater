param(
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$repo = Split-Path -Parent $PSScriptRoot
$desktop = Join-Path $repo "src\desktop"
$dist = Join-Path $repo "dist"
$stage = Join-Path $dist "fenghuo-portable"
$zip = Join-Path $dist "烽火桌面版.zip"

if (-not $SkipBuild) {
    & (Join-Path $desktop "build.ps1")
    if ($LASTEXITCODE -ne 0) { throw "Desktop build failed" }
}

if (-not (Test-Path (Join-Path $desktop "Fenghuo.exe"))) {
    throw "Fenghuo.exe not found. Run build first."
}

New-Item -ItemType Directory -Force -Path $dist | Out-Null
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path $stage | Out-Null

$files = @(
    "Fenghuo.exe",
    "烽火.exe",
    "Microsoft.Web.WebView2.Core.dll",
    "Microsoft.Web.WebView2.WinForms.dll",
    "WebView2Loader.dll",
    "README.md"
)
foreach ($file in $files) {
    Copy-Item (Join-Path $desktop $file) $stage -Force
}
Copy-Item (Join-Path $desktop "game") $stage -Recurse -Force

if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $stage "*") -DestinationPath $zip -CompressionLevel Optimal
Remove-Item -Recurse -Force $stage
Write-Host "[Fenghuo] Portable package: $zip"
