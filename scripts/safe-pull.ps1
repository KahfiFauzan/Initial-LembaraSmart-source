# Update GitHub main without touching local .env / .dev.vars credentials.
# Windows PowerShell / PowerShell 7. Does NOT push or commit any files.
# Fetch + fast-forward merge is the safe equivalent of "git pull --ff-only".
$ErrorActionPreference = "Stop"

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

function Test-PrivateConfigPath {
  param([string]$Path)
  $filename = [System.IO.Path]::GetFileName($Path)
  if ($filename -in @(".env.example", ".dev.vars.example")) { return $false }
  return (
    $filename -eq ".env" -or $filename.StartsWith(".env.") -or
    $filename -eq ".dev.vars" -or $filename.StartsWith(".dev.vars.")
  )
}

$branch = (& git -C $repo branch --show-current | Out-String).Trim()
if ($LASTEXITCODE -ne 0) { throw "Folder ini bukan Git repository yang valid." }
if ($branch -ne "main") {
  throw "Saat ini branch '$branch'. Pindah ke branch main dahulu; file lokal tidak diubah."
}

$privateFiles = @(Get-ChildItem -LiteralPath $repo -Force -File |
  Where-Object { Test-PrivateConfigPath $_.Name })

$docs = [Environment]::GetFolderPath("MyDocuments")
if ([string]::IsNullOrWhiteSpace($docs)) { $docs = $env:USERPROFILE }
$backupDir = Join-Path $docs ("LembaraSmart-Env-Backups\" + (Get-Date -Format "yyyyMMdd-HHmmss"))
$hashes = @{}
if ($privateFiles.Count -gt 0) {
  New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
  foreach ($file in $privateFiles) {
    $hashes[$file.Name] = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
    Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $backupDir $file.Name)
  }
  Write-Host "Cadangan lokal dibuat (di luar Git repository): $backupDir"
} else {
  Write-Host "File .env / .dev.vars belum dibuat. Template dummy tetap ada di GitHub."
}

Write-Host "Memeriksa branch remote tanpa mengubah file lokal..."
& git -C $repo fetch origin main
if ($LASTEXITCODE -ne 0) { throw "git fetch gagal. Semua konfigurasi lokal tetap disimpan." }

$remoteFiles = @(& git -C $repo ls-tree -r --name-only FETCH_HEAD)
if ($LASTEXITCODE -ne 0) { throw "Tidak dapat memeriksa file dalam branch remote." }
$dangerous = @($remoteFiles | Where-Object { Test-PrivateConfigPath $_ })
if ($dangerous.Count -gt 0) {
  throw ("Pull dibatalkan. Remote melacak file rahasia: " + ($dangerous -join ", "))
}

Write-Host "Mengambil update GitHub dengan fast-forward (tanpa reset --hard)..."
& git -C $repo merge --ff-only FETCH_HEAD
if ($LASTEXITCODE -ne 0) {
  throw "Git menolak fast-forward. File .env / .dev.vars tidak dihapus. Jalankan git status untuk memeriksa konflik."
}

foreach ($name in $hashes.Keys) {
  $location = Join-Path $repo $name
  $original = Join-Path $backupDir $name
  $changed = -not (Test-Path -LiteralPath $location)
  if (-not $changed) {
    $changed = ((Get-FileHash -LiteralPath $location -Algorithm SHA256).Hash -ne $hashes[$name])
  }
  if ($changed) {
    Copy-Item -LiteralPath $original -Destination $location -Force
    throw "$name berubah secara tak terduga, sehingga dipulihkan dari backup. Periksa git status."
  }
}

Write-Host "Selesai: kode telah diperbarui, seluruh .env / .dev.vars lokal tetap identik."
Write-Host "Dummy templates aman: .env.example dan .dev.vars.example."
