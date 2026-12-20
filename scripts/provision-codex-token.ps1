$ErrorActionPreference = 'Stop'
$privateDirectory = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'DatnyaCRM'
$credentialFile = Join-Path $privateDirectory 'codex-connection.dpapi'
if (-not (Test-Path -LiteralPath $credentialFile)) {
    New-Item -ItemType Directory -Path $privateDirectory -Force | Out-Null
    $randomBytes = [byte[]]::new(32)
    $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($randomBytes) } finally { $generator.Dispose() }
    $token = ([BitConverter]::ToString($randomBytes)).Replace('-', '').ToLowerInvariant()
    $secure = ConvertTo-SecureString -String $token -AsPlainText -Force
    $encrypted = ConvertFrom-SecureString -SecureString $secure
    [IO.File]::WriteAllText($credentialFile, $encrypted)
} else {
    $secure = ConvertTo-SecureString -String ([IO.File]::ReadAllText($credentialFile))
    $token = [System.Net.NetworkCredential]::new('', $secure).Password
}
# Output the irreversible digest for the administrator. Never print the token.
$hasher = [System.Security.Cryptography.SHA256]::Create()
try { ([BitConverter]::ToString($hasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($token)))).Replace('-', '').ToLowerInvariant() }
finally { $hasher.Dispose(); $token = $null }
