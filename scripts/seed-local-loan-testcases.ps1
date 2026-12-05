<#
Auto-populate 25 real D1-LOCAL fixture states for Owner/Admin/member testing.
NEVER sends QRIS payments, never issues real email, NEVER uses --remote.
Run: npm run seed:testcases
     or .\scripts\seed-local-loan-testcases.ps1 -ConfirmSeed
#>
param([switch]$ConfirmSeed)
$ErrorActionPreference = "Stop"
if (-not $ConfirmSeed) {
  throw "Dibatalkan. Jalankan dengan -ConfirmSeed. Seed ini hanya untuk D1 LOKAL."
}

$root = Split-Path -Parent $PSScriptRoot
$generator = Join-Path $PSScriptRoot "build-local-loan-testcases.cjs"
if (-not (Test-Path (Join-Path $root "wrangler.jsonc")) -or
    -not (Test-Path $generator)) {
  throw "Jalankan dari repository LembaraSmart yang lengkap."
}
$seedFile = Join-Path ([System.IO.Path]::GetTempPath()) ("ls-loan-scenarios-" + [guid]::NewGuid().ToString("N") + ".sql")
Push-Location $root
try {
  Write-Host "=== TESTCASES PEMINJAMAN LEMBARASMART / D1 LOKAL ===" -ForegroundColor Cyan
  Write-Host "Tidak mengakses D1 remote, tidak mengirim email, tidak membuat pembayaran sungguhan."
  Write-Host "Menjalankan migrasi di D1 lokal jika belum diterapkan..."
  & npx wrangler d1 migrations apply lembarasmart-db --local
  if ($LASTEXITCODE -ne 0) { throw "Migrasi lokal gagal. Tidak ada testcase yang ditambahkan." }

  $homePath = [Environment]::GetFolderPath("MyDocuments")
  if ([string]::IsNullOrWhiteSpace($homePath)) { $homePath = $env:USERPROFILE }
  $backupDir = Join-Path $homePath "LembaraSmart-D1-Backups"
  New-Item -Path $backupDir -ItemType Directory -Force | Out-Null
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $backup = Join-Path $backupDir ("before-seed-loan-testcases-" + $stamp + ".sql")
  Write-Host "Membuat backup database lokal: $backup"
  & npx wrangler d1 export lembarasmart-db --local --output $backup
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $backup) -or
      (Get-Item $backup).Length -lt 100) {
    throw "Backup lokal gagal atau kosong. Seed dibatalkan."
  }

  Write-Host "Membuat 25 contoh dengan password acak khusus akun tester..."
  & node $generator --output $seedFile
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $seedFile)) {
    throw "SQL testcase gagal dibuat."
  }

  Write-Host "Mengisi database D1 LOKAL, tanpa menghapus transaksi lama..."
  & npx wrangler d1 execute lembarasmart-db --local --file $seedFile
  if ($LASTEXITCODE -ne 0) {
    throw "Pengisian skenario gagal. Backup sebelum seed: $backup"
  }

  Write-Host ""
  Write-Host "Ringkasan status testcase:" -ForegroundColor Cyan
  & npx wrangler d1 execute lembarasmart-db --local --command "SELECT u.email,l.status,COUNT(*) AS banyak FROM local_loan_test_scenarios s JOIN loan_requests l ON l.id=s.loan_id JOIN users u ON u.id=l.user_id GROUP BY u.email,l.status ORDER BY u.email,l.status;"
  if ($LASTEXITCODE -ne 0) { throw "Skenario terisi, tetapi ringkasan tidak dapat dibaca." }
  Write-Host "Selesai. Login sebagai akun TEST A-F dengan password yang dicetak di atas."
  Write-Host "Cek di localhost:5173, /denda, Dashboard Admin, dan Grafik Owner."
  Write-Host "Backup D1 lokal: $backup"
  Write-Host "Seed ulang boleh dilakukan; kasus yang sudah ada tidak digandakan atau di-reset."
}
finally {
  if (Test-Path $seedFile) { Remove-Item -LiteralPath $seedFile -Force }
  Pop-Location
}
