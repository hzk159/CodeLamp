# Run from PowerShell on Windows x64. This only builds local files.
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $version = (Get-Content -LiteralPath 'package.json' -Raw -Encoding UTF8 | ConvertFrom-Json).version
    if ($version -notmatch '^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$') { throw 'Check version in package.json' }
    $out = Join-Path $PSScriptRoot "dist\v$version"
    $app = Join-Path $out 'CodeLamp-Win64'
    $zip = Join-Path $out "CodeLamp-Win64-v$version.zip"
    if (Test-Path -LiteralPath $out) { throw "Already exists: $out. Move it aside or use a new version." }
    npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw 'Tests failed' }
    $runtime = node -p "require('node:path').dirname(require('electron'))"
    if ($LASTEXITCODE -ne 0) { throw 'Run npm.cmd install first.' }
    node build.js $runtime $app
    if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
    Copy-Item -LiteralPath 'README.md' -Destination $app
    tar.exe -a -cf $zip -C $out CodeLamp-Win64
    if ($LASTEXITCODE -ne 0) { throw 'ZIP creation failed' }
    Get-FileHash -LiteralPath $zip -Algorithm SHA256 | Format-List Path,Hash
} finally {
    Pop-Location
}
