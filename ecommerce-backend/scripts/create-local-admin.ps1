$ErrorActionPreference = "Stop"
Set-Location (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$env:SHOP_TEST_ADMIN_EMAIL = Read-Host "Enter a separate local test admin email"
$secure = Read-Host "Enter a fresh password (15+ characters)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $env:SHOP_TEST_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    node .\scripts\create-store-admin.cjs
    if ($LASTEXITCODE -ne 0) { throw "Admin creation failed." }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    Remove-Item Env:SHOP_TEST_ADMIN_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:SHOP_TEST_ADMIN_EMAIL -ErrorAction SilentlyContinue
}
