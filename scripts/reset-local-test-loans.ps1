<#
Reset ONLY local test circulation records. DO NOT use on a production D1.
Never removes books, physical copy identifiers, racks, registered users, or secrets.
Creates an exported SQL backup BEFORE making any changes.
#>
param(
  [switch]$ConfirmReset
)
$ErrorActionPreference = "Stop"
if (-not $ConfirmReset) {
  throw "Reset dibatalkan. Jalankan dengan -ConfirmReset setelah memahami bahwa SEMUA transaksi pinjam, denda, notifikasi pinjam, dan laporan hilang/rusak LOKAL akan dihapus."
}
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
if (-not (Test-Path (Join-Path $root "wrangler.jsonc"))) {
  throw "File wrangler.jsonc tidak ditemukan. Buka direktori LembaraSmart yang benar."
}
$backupDir = Join-Path $env:USERPROFILE "Documents\LembaraSmart-D1-Backups"
New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupPath = Join-Path $backupDir ("before-reset-loans-" + $stamp + ".sql")
Write-Host "Backup database D1 LOCAL ke: $backupPath"
& npx wrangler d1 export lembarasmart-db --local --output $backupPath
if ($LASTEXITCODE -ne 0) { throw "BACKUP GAGAL. Tidak ada transaksi yang dihapus." }
if (-not (Test-Path $backupPath) -or (Get-Item $backupPath).Length -lt 100) {
  throw "Backup kosong/tidak terbentuk. RESET DIBATALKAN."
}
# The script intentionally does not delete physical books, member accounts,
# QRIS, or physical-book inventory. Old retired/replaced copies stay auditable.
$sql = @'
DELETE FROM fine_payment_claims;
DELETE FROM book_damage_cases;
DELETE FROM book_loss_cases;
DELETE FROM loan_reminders;
DELETE FROM user_notifications WHERE loan_id IS NOT NULL;
DELETE FROM loan_requests;
UPDATE books SET stock = (
  SELECT COUNT(*) FROM book_copies c
  WHERE c.book_id = books.id AND c.retired_at IS NULL
);
DELETE FROM sqlite_sequence WHERE name IN (
  'loan_requests','fine_payment_claims','book_damage_cases','book_loss_cases'
);
'@
$tempSql = Join-Path $env:TEMP ("lembarasmart-loans-reset-" + $stamp + ".sql")
try {
  [System.IO.File]::WriteAllText($tempSql, $sql, [System.Text.UTF8Encoding]::new($false))
  Write-Host "Menghapus transaksi dan denda dari LOCAL D1 saja (bukan remote)..."
  & npx wrangler d1 execute lembarasmart-db --local --file $tempSql
  if ($LASTEXITCODE -ne 0) {
    throw "RESET gagal. Backup sudah ada di $backupPath. Periksa hasil D1 sebelum mencoba lagi."
  }
  Write-Host "Jumlah transaksi setelah reset:"
  & npx wrangler d1 execute lembarasmart-db --local --command "SELECT COUNT(*) AS loans_remaining FROM loan_requests;"
  if ($LASTEXITCODE -ne 0) { throw "Gagal memeriksa data pasca-reset." }
  Write-Host "Selesai. Akun, buku, ISBN, cover, rak, kode fisik, dan QRIS tetap ada."
  Write-Host "Backup tersimpan di: $backupPath"
} finally {
  Remove-Item $tempSql -Force -ErrorAction SilentlyContinue
}
