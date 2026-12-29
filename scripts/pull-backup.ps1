# Copies the test server's daily database backups to this computer, so losing the server
# does not lose the data. Usage: pull-backup.ps1 -Server root@host [-Folder path] [-KeepDays 14]
param(
  [Parameter(Mandatory)][string]$Server,
  [string]$Folder = "$env:USERPROFILE\.vateapp\yedek",
  [int]$KeepDays = 14
)
$ErrorActionPreference = 'Stop'
$remote = '/var/backups/vateapp'
$log = Join-Path $Folder 'son-durum.txt'
New-Item -ItemType Directory -Force $Folder | Out-Null
try {
  $names = @(ssh -o BatchMode=yes -o ConnectTimeout=20 $Server "ls $remote" |
    Where-Object { $_ -match '^\d{4}-\d{2}-\d{2}\.sql\.gz$' })
  if ($LASTEXITCODE -ne 0 -or -not $names) { throw 'Sunucudaki yedekler okunamadi.' }
  foreach ($name in $names) {
    $target = Join-Path $Folder $name
    if (Test-Path $target) { continue }
    scp -q -o BatchMode=yes "${Server}:$remote/$name" "$target.tmp"
    if ($LASTEXITCODE -ne 0) { throw "$name kopyalanamadi." }
    # Reading to the end proves that the archive is complete.
    $file = [IO.File]::OpenRead("$target.tmp")
    try {
      $gzip = New-Object IO.Compression.GZipStream($file, [IO.Compression.CompressionMode]::Decompress)
      $text = (New-Object IO.StreamReader($gzip)).ReadToEnd()
    } finally { $file.Dispose() }
    if ($text -notmatch 'PostgreSQL database dump complete') { throw "$name eksik." }
    Move-Item -Force "$target.tmp" $target
  }
  # Never empties the folder, even when the server has stopped making backups.
  Get-ChildItem $Folder -Filter '????-??-??.sql.gz' | Sort-Object Name -Descending |
    Select-Object -Skip $KeepDays | Remove-Item -Confirm:$false
  "$(Get-Date -Format s) tamam, son yedek: $($names[-1])" | Out-File $log -Encoding utf8
} catch {
  "$(Get-Date -Format s) HATA: $($_.Exception.Message)" | Out-File $log -Encoding utf8
  exit 1
}
