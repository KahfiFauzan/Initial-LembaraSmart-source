<#
Add demo books to the LOCAL Cloudflare D1 database only.
Requires migrations through 0020 to be applied. Existing users, loans,
book metadata, and real remote/production D1 are not deleted or changed.
This adds fictional test inventory; DO NOT run against a real library catalog.
#>
param([switch]$ConfirmSeed)
$ErrorActionPreference = "Stop"

if (-not $ConfirmSeed) {
  throw "Demo seed dibatalkan. Gunakan -ConfirmSeed hanya untuk pengujian database LOKAL."
}

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$sqlFile = Join-Path $PSScriptRoot "seed-local-demo-books.sql"
if (-not (Test-Path $sqlFile) -or -not (Test-Path (Join-Path $root "wrangler.jsonc"))) {
  throw "Pastikan menjalankan skrip dari repository LembaraSmart yang lengkap."
}

$backupDir = Join-Path $env:USERPROFILE "Documents\LembaraSmart-D1-Backups"
New-Item -Path $backupDir -ItemType Directory -Force | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupPath = Join-Path $backupDir ("before-seed-books-" + $stamp + ".sql")

Write-Host "Membuat cadangan D1 lokal sebelum menambah buku: $backupPath"
& npx wrangler d1 export lembarasmart-db --local --output $backupPath
if ($LASTEXITCODE -ne 0) { throw "Backup gagal. Seed tidak dijalankan." }
if (-not (Test-Path $backupPath) -or (Get-Item $backupPath).Length -lt 100) {
  throw "Backup belum valid. Seed dibatalkan."
}

Write-Host "Menambahkan 57 judul demo (9 contoh + 48 fiksi original), halaman, stok, dan harga TEST ke D1 lokal..."
& npx wrangler d1 execute lembarasmart-db --local --file $sqlFile
if ($LASTEXITCODE -ne 0) {
  throw "Seed gagal. Cadangan tersimpan di: $backupPath"
}

Write-Host "Jumlah judul, total stok tersedia, dan metadata halaman yang sudah terisi:"
& npx wrangler d1 execute lembarasmart-db --local --command "SELECT COUNT(*) AS total_titles, COALESCE(SUM(stock),0) AS available_copies, SUM(CASE WHEN page_count IS NOT NULL THEN 1 ELSE 0 END) AS titles_with_page_count FROM books WHERE archived_at IS NULL;"
if ($LASTEXITCODE -ne 0) { throw "Gagal menampilkan laporan; periksa database lokal." }

Write-Host "Selesai. Buku, kode eksemplar, dan stok TESTER bertambah; database produksi tidak tersentuh."
Write-Host "File backup: $backupPath"
