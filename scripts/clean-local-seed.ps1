<#
Preview local catalog seed: npm run seed:clean
Backup and delete eligible local seed: npm run seed:clean -- -ConfirmCleanup
Never deletes users, loan records, fines, or real/remote D1 data.
#>
param([switch]$ConfirmCleanup)
$ErrorActionPreference="Stop"
$root=Split-Path -Parent $PSScriptRoot
$builder=Join-Path $PSScriptRoot "build-local-seed-cleanup.cjs"
if(-not (Test-Path $builder) -or -not (Test-Path (Join-Path $root "wrangler.jsonc"))) {
  throw "Repository LembaraSmart tidak lengkap."
}
$tmp=Join-Path ([System.IO.Path]::GetTempPath()) ("ls-seed-clean-"+[guid]::NewGuid().ToString("N")+".sql")
Push-Location $root
try {
  Write-Host "=== PREVIEW SEED D1 LOKAL ===" -ForegroundColor Cyan
  & node $builder --mode preview --output $tmp
  if($LASTEXITCODE -ne 0 -or -not (Test-Path $tmp)) {throw "Gagal menyiapkan preview."}
  & npx wrangler d1 execute lembarasmart-db --local --file $tmp
  if($LASTEXITCODE -ne 0) {throw "D1 lokal tidak terbaca; tidak ada data dihapus."}
  Remove-Item -LiteralPath $tmp -Force
  if(-not $ConfirmCleanup) {
    Write-Host "Belum ada data dihapus. Untuk hapus aman: npm run seed:clean -- -ConfirmCleanup"
    return
  }
  $homeDocs=[Environment]::GetFolderPath("MyDocuments")
  if([string]::IsNullOrWhiteSpace($homeDocs)){$homeDocs=$env:USERPROFILE}
  $backupDir=Join-Path $homeDocs "LembaraSmart-D1-Backups"
  New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
  $backup=Join-Path $backupDir ("before-clean-seed-"+(Get-Date -Format "yyyyMMdd-HHmmss")+".sql")
  Write-Host "Backup D1 lokal: $backup"
  & npx wrangler d1 export lembarasmart-db --local --output $backup
  if($LASTEXITCODE -ne 0 -or -not (Test-Path $backup) -or (Get-Item $backup).Length -lt 100) {
    throw "Backup gagal atau kosong. Penghapusan dibatalkan."
  }
  & node $builder --mode clean --output $tmp
  if($LASTEXITCODE -ne 0 -or -not (Test-Path $tmp)) {throw "SQL cleanup gagal dibuat."}
  Write-Host "Hanya seed yang belum pernah dipakai dan belum diubah yang dihapus..."
  & npx wrangler d1 execute lembarasmart-db --local --file $tmp
  if($LASTEXITCODE -ne 0) {throw "Cleanup gagal; cadangan tersedia: $backup"}
  Write-Host "Selesai. Akun, riwayat pinjaman, QRIS, denda, dan buku yang dipakai tetap aman." -ForegroundColor Green
  Write-Host "Backup: $backup"
  Write-Host "Skenario peminjaman [TEST] dibersihkan terpisah: npm run seed:testcases:clean"
}
finally {
  if(Test-Path $tmp){Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue}
  Pop-Location
}
