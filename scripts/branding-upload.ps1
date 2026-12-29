param(
  [Parameter(Mandatory=$true)]
  [ValidateSet('manual','brochure','cv','firma','logo')]
  [string] $FileKey,
  [Parameter(Mandatory=$true)] [string] $FilePath,
  [Parameter(Mandatory=$true)] [string] $DisplayName
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
try {
  $credentialFile = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'DatnyaCRM/codex-connection.dpapi'
  $secure = ConvertTo-SecureString -String ([IO.File]::ReadAllText($credentialFile))
  $token = [System.Net.NetworkCredential]::new('', $secure).Password
  if ($token -notmatch '^[a-f0-9]{64}$') { throw 'Credencial privada inválida.' }

  $settings = @{}
  $envPath = Join-Path (Split-Path -Parent $PSScriptRoot) '.env.local'
  foreach($line in Get-Content -LiteralPath $envPath) {
    if ($line -match '^\s*(VITE_SUPABASE_URL|VITE_SUPABASE_PUBLISHABLE_KEY)\s*=\s*(.+)$') {
      $settings[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
    }
  }
  $base=$settings['VITE_SUPABASE_URL']
  $publishable=$settings['VITE_SUPABASE_PUBLISHABLE_KEY']
  if($base -ne 'https://pmwslhdbfoobnlufxhfj.supabase.co' -or !$publishable) { throw 'Proyecto del CRM incorrecto.' }
  $resolved=(Resolve-Path -LiteralPath $FilePath).Path
  $mime=if($FileKey -in @('manual','brochure','cv')){'application/pdf'}else{'image/png'}
  $bytes=[IO.File]::ReadAllBytes($resolved)
  if($bytes.Length -gt 8388608) { throw 'El archivo supera 8 MB.' }
  $expectedHash=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
  $headers=@{apikey=$publishable}
  if($publishable -match '^eyJ'){$headers.Authorization='Bearer '+$publishable}
  $body=@{p_token=$token;p_file_key=$FileKey;p_filename=$DisplayName;p_mime_type=$mime;p_data=[Convert]::ToBase64String($bytes)} | ConvertTo-Json -Compress
  $result=Invoke-RestMethod -Uri "$base/rest/v1/rpc/codex_put_branding_file" -Method Post -Headers $headers -Body ([Text.Encoding]::UTF8.GetBytes($body)) -ContentType 'application/json; charset=utf-8' -TimeoutSec 90
  if($result.sha256 -ne $expectedHash -or $result.size_bytes -ne $bytes.Length) { throw 'No se pudo verificar la integridad del archivo.' }
  $result | ConvertTo-Json -Depth 4 -Compress
} catch {
  $description='No se pudo subir el archivo.'
  if($_.ErrorDetails.Message){
    try{$failure=$_.ErrorDetails.Message|ConvertFrom-Json;if($failure.message){$description=[string]$failure.message}}catch{}
  } elseif($_.Exception.Message -in @('Credencial privada inválida.','Proyecto del CRM incorrecto.','El archivo supera 8 MB.','No se pudo verificar la integridad del archivo.')){$description=$_.Exception.Message}
  @{error=$description}|ConvertTo-Json -Compress
  exit 1
} finally {$token=$null;$body=$null;$bytes=$null}
