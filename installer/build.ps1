$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

if (Test-Path build) { Remove-Item build -Recurse -Force }
New-Item build -ItemType Directory | Out-Null
Copy-Item src, public -Destination build -Recurse
Copy-Item package.json, package-lock.json, LICENSE, installer\start.cmd -Destination build

$node = (Get-Command node).Source
Copy-Item $node build\node.exe
$nodeLicense = Join-Path (Split-Path $node) 'LICENSE'
if (Test-Path $nodeLicense) { Copy-Item $nodeLicense build\NODE-LICENSE.txt }

Push-Location build
npm ci --omit=dev
if ($LASTEXITCODE -ne 0) { throw 'npm ci deshtoi' }
Pop-Location

$iscc = Get-ChildItem "${env:ProgramFiles(x86)}\Inno Setup*\ISCC.exe", "$env:ProgramFiles\Inno Setup*\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup*\ISCC.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $iscc) { throw 'Inno Setup nuk u gjet' }
& $iscc.FullName installer\homecloud.iss
if ($LASTEXITCODE -ne 0) { throw 'Ndertimi deshtoi' }
Write-Host 'Gati: dist\HomeCloud-Setup.exe'