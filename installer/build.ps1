$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

if (Test-Path build) { Remove-Item build -Recurse -Force }
New-Item build -ItemType Directory | Out-Null
Copy-Item src, public -Destination build -Recurse
Copy-Item package.json, package-lock.json, LICENSE -Destination build

$node = (Get-Command node).Source
Copy-Item $node build\node.exe
$nodeLicense = Join-Path (Split-Path $node) 'LICENSE'
if (Test-Path $nodeLicense) { Copy-Item $nodeLicense build\NODE-LICENSE.txt }

$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /target:winexe /win32icon:installer\logo.ico /out:build\HomeCloud.exe /r:System.Windows.Forms.dll /r:System.Drawing.dll installer\tray.cs
if ($LASTEXITCODE -ne 0) { throw 'Tray app build failed' }

Push-Location build
npm ci --omit=dev
if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
Pop-Location

$iscc = Get-ChildItem "${env:ProgramFiles(x86)}\Inno Setup*\ISCC.exe", "$env:ProgramFiles\Inno Setup*\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup*\ISCC.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $iscc) { throw 'Inno Setup was not found' }
& $iscc.FullName installer\homecloud.iss
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
Write-Host 'Done: dist\HomeCloud-Setup.exe'