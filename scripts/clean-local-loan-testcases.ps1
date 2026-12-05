<#
Hapus HANYA testcase pinjaman [TEST] di D1 LOKAL.
Perintah: npm run seed:testcases:clean
Script membuat backup lokal dan memeriksa apakah TEST akun sudah ikut
dipakai untuk data nyata. Jika iya, hapus dibatalkan sebelum perubahan.
Tidak pernah mengakses database remote.
#>
param([switch]$ConfirmCleanup)
$ErrorActionPreference = "Stop"
if (-not $ConfirmCleanup) {
  throw "Hapus testcase dibatalkan. Jalankan dengan -ConfirmCleanup (database D1 LOKAL saja)."
}
$root = Split-Path -Parent $PSScriptRoot
$builder = Join-Path $PSScriptRoot "build-local-loan-testcases-cleanup.cjs"
if (-not (Test-Path $builder) -or -not (Test-Path (Join-Path $root "wrangler.jsonc"))) {
  throw "Jalankan dari repository LembaraSmart yang lengkap."
}
$sqlFile = Join-Path ([System.IO.Path]::GetTempPath()) ("ls-testcases-clean-" + [guid]::NewGuid().ToString("N") + ".sql")
Push-Location $root
try {
  Write-Host "=== HAPUS TESTCASE [TEST] D1 LOKAL ===" -ForegroundColor Cyan
  Write-Host "Menghapus HANYA dummy loans, books, dan 7 akun @demo.invalid."
  Write-Host "Data akun Owner asli, rak fisik, dan pinjaman nyata tetap disimpan."
  Write-Host "Tidak menggunakan --remote atau mengubah database produksi."
  $homePath = [Environment]::GetFolderPath("MyDocuments")
  if ([string]::IsNullOrWhiteSpace($homePath)) { $homePath = $env:USERPROFILE }
  $backupDir = Join-Path $homePath "LembaraSmart-D1-Backups"
  New-Item -Path $backupDir -ItemType Directory -Force | Out-Null
  $backup = Join-Path $backupDir ("before-clean-testcases-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".sql")
  Write-Host "Membuat cadangan D1 lokal: $backup"
  & npx wrangler d1 export lembarasmart-db --local --output $backup
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $backup) -or
      (Get-Item $backup).Length -lt 100) {
    throw "Backup D1 lokal gagal. Cleanup dibatalkan."
  }
  & node $builder --output $sqlFile
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $sqlFile)) {
    throw "File SQL penghapusan tidak berhasil dibuat."
  }
  Write-Host "Membersihkan 25 fixture dan riwayat simulasi pada D1 LOKAL..."
  & npx wrangler d1 execute lembarasmart-db --local --file $sqlFile
  if ($LASTEXITCODE -ne 0) {
    throw "Cleanup dibatalkan/gagal. Jika ada record nyata terkait akun TEST," +
      " pengaman SQL akan menolak penghapusan. Backup lokal tersimpan: $backup"
  }
  Write-Host "Cleanup selesai. Hanya database D1 lokal yang berubah." -ForegroundColor Green
  Write-Host "Backup: $backup"
  Write-Host "Refresh localhost:5173. Akun Owner asli dan koleksi asli tetap ada."
}
finally {
  if (Test-Path $sqlFile) { Remove-Item -LiteralPath $sqlFile -Force }
  Pop-Location
}
