$ErrorActionPreference = "Stop"
$backend = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$root = Split-Path $backend -Parent
if ((Split-Path $root -Leaf) -ne "ShopEase" -or (Split-Path $backend -Leaf) -ne "ecommerce-backend") {
    throw "Use only the original ShopEase."
}
Set-Location $backend
if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) {
    throw "Port 3000 is already in use. Stop the old backend with Ctrl+C before continuing."
}
$bind = Get-NetTCPConnection -LocalPort 27018 -State Listen -ErrorAction SilentlyContinue
if (-not $bind) {
    $command = Get-Command mongod.exe -ErrorAction SilentlyContinue
    $mongod = if ($command) { $command.Source } else {
        Get-ChildItem -Path "$env:ProgramFiles\MongoDB\Server" -Filter "mongod.exe" -Recurse -File -ErrorAction SilentlyContinue |
            Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
    }
    if (-not $mongod) { throw "mongod.exe not found. Install MongoDB Community Server or add it to PATH." }
    $dataPath = Join-Path $env:LOCALAPPDATA "ShopEase\commerce-test-db"
    $log = Join-Path $env:LOCALAPPDATA "ShopEase\commerce-test-mongodb.log"
    New-Item -ItemType Directory -Path $dataPath -Force | Out-Null
    $argsList = '--bind_ip 127.0.0.1 --port 27018 --replSet shopeaseLocal --dbpath "' + $dataPath + '" --logpath "' + $log + '" --logappend'
    $mongoProcess = Start-Process -FilePath $mongod -ArgumentList $argsList -WindowStyle Hidden -PassThru
    for ($i = 0; $i -lt 30; $i++) {
        if (Get-NetTCPConnection -LocalPort 27018 -State Listen -ErrorAction SilentlyContinue) { break }
        if ($mongoProcess.HasExited) { throw "MongoDB could not start. Check $log" }
        Start-Sleep -Seconds 1
    }
}
node .\scripts\init-store-test.cjs
if ($LASTEXITCODE -ne 0) { throw "Isolated database initialization failed. No Atlas access." }
if (-not $env:GOOGLE_CLIENT_ID) {
    $env:GOOGLE_CLIENT_ID = Read-Host "Enter the same public Google OAuth Client ID"
}
node .\scripts\start-store-test.cjs
