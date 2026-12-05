<#
Menambah 6 lokasi rak fisik + penempatan beberapa eksemplar +
contoh Rak Digital (favorites) untuk tiga akun dummy di D1 LOKAL SAJA.
Tidak pernah menyentuh database remote. File backup dapat berisi hash akun:
simpan di komputer pribadi, jangan commit/unggah ke GitHub.
#>
param([switch]$ConfirmSeed)
$ErrorActionPreference = "Stop"

if (-not $ConfirmSeed) {
  throw "Seed dibatalkan. Jalankan dengan -ConfirmSeed untuk database LOCAL saja."
}
$root = Split-Path -Parent $PSScriptRoot
$sqlFile = Join-Path $PSScriptRoot "seed-local-demo-racks.sql"
if (-not (Test-Path $sqlFile) -or -not (Test-Path (Join-Path $root "wrangler.jsonc"))) {
  throw "Jalankan dari repository LembaraSmart yang lengkap."
}
Push-Location $root
try {
  $backupDir = Join-Path $env:USERPROFILE "Documents\LembaraSmart-D1-Backups"
  New-Item -Path $backupDir -ItemType Directory -Force | Out-Null
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $backup = Join-Path $backupDir ("before-seed-racks-" + $stamp + ".sql")

  Write-Host "Membuat cadangan D1 LOCAL (bukan remote): $backup"
  & npx wrangler d1 export lembarasmart-db --local --output $backup
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $backup) -or (Get-Item $backup).Length -lt 100) {
    throw "Backup gagal/tidak valid, seed dibatalkan."
  }

  Write-Host "Menambah rak fisik dan Rak Digital dummy. Data lama dipertahankan..."
  & npx wrangler d1 execute lembarasmart-db --local --file $sqlFile
  if ($LASTEXITCODE -ne 0) {
    throw "Seed gagal. Cadangan lokal tersimpan di $backup"
  }

  Write-Host "Rak fisik dan jumlah eksemplar ditempatkan:"
  & npx wrangler d1 execute lembarasmart-db --local --command "SELECT r.code,r.name,COUNT(c.id) AS contoh_eksemplar FROM library_racks r LEFT JOIN book_copies c ON c.rack_id=r.id WHERE r.archived_at IS NULL GROUP BY r.id ORDER BY r.code;"
  if ($LASTEXITCODE -ne 0) { throw "Gagal membaca jumlah rak." }
  Write-Host "Rak Digital (favorit) akun dummy:"
  & npx wrangler d1 execute lembarasmart-db --local --command "SELECT u.email,COUNT(f.book_id) AS buku_tersimpan FROM users u LEFT JOIN favorites f ON f.user_id=u.id WHERE u.email IN ('owner@example.com','admin@example.com','rexxazstore@example.com') GROUP BY u.id ORDER BY u.email;"
  if ($LASTEXITCODE -ne 0) { throw "Gagal membaca favorit dummy." }
  Write-Host "Seed rak lokal selesai. Aman diulang tanpa mengganti buku dan pinjaman lama."
  Write-Host "Backup: $backup"
}
finally {
  Pop-Location
}
