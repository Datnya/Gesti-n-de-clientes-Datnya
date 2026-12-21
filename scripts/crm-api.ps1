param(
  [Parameter(Mandatory=$true)]
  [ValidateSet('ping','find_prospects','list_appointments','save_prospect','schedule','get_draft','save_draft')]
  [string] $Action,
  [string] $PayloadJson
)
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
try {
  $credentialFile = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'DatnyaCRM/codex-connection.dpapi'
  if (!(Test-Path -LiteralPath $credentialFile)) { throw 'La conexión privada todavía no está configurada.' }
  $secure = ConvertTo-SecureString -String ([IO.File]::ReadAllText($credentialFile))
  $token = [System.Net.NetworkCredential]::new('', $secure).Password
  if ($token -notmatch '^[a-f0-9]{64}$') { throw 'Credencial privada inválida.' }

  # Read only the existing publishable key and project URL. They are not admin credentials.
  $settings = @{}
  $envPath = Join-Path (Split-Path -Parent $PSScriptRoot) '.env.local'
  foreach($line in Get-Content -LiteralPath $envPath) {
    if ($line -match '^\s*(VITE_SUPABASE_URL|VITE_SUPABASE_PUBLISHABLE_KEY)\s*=\s*(.+)$') {
      $settings[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
    }
  }
  $base = $settings['VITE_SUPABASE_URL']
  $publishable = $settings['VITE_SUPABASE_PUBLISHABLE_KEY']
  if ($base -ne 'https://pmwslhdbfoobnlufxhfj.supabase.co' -or !$publishable) { throw 'El proyecto de la plataforma no coincide con el proyecto configurado.' }
  if (!$PayloadJson) { $PayloadJson = [Console]::In.ReadToEnd() }
  if (!$PayloadJson.Trim()) { $PayloadJson = '{}' }
  $payload = $PayloadJson | ConvertFrom-Json -AsHashtable
  if ($Action -in @('save_prospect','schedule') -and !$payload.ContainsKey('request_id')) {
    $payload['request_id'] = [guid]::NewGuid().ToString()
  }
  $body = @{p_token=$token;p_action=$Action;p_payload=$payload} | ConvertTo-Json -Depth 12 -Compress
  $headers = @{apikey=$publishable}
  if ($publishable -match '^eyJ') { $headers['Authorization'] = 'Bearer ' + $publishable }
  $result = Invoke-RestMethod -Uri "$base/rest/v1/rpc/codex_crm" -Method Post -Headers $headers -Body ([Text.Encoding]::UTF8.GetBytes($body)) -ContentType 'application/json; charset=utf-8' -TimeoutSec 30
  ConvertTo-Json -InputObject $result -Depth 12 -Compress
} catch {
  # Avoid dumping request headers, body, or credentials.
  $safeMessage = 'No se pudo conectar al CRM.'
  if ($_.ErrorDetails.Message) {
    try {
      $detail = $_.ErrorDetails.Message | ConvertFrom-Json
      if ($detail.message) { $safeMessage = [string]$detail.message }
    } catch {}
  } elseif ($_.Exception.Message -in @('La conexión privada todavía no está configurada.','Credencial privada inválida.','El proyecto de la plataforma no coincide con el proyecto configurado.')) {
    $safeMessage = $_.Exception.Message
  }
  ConvertTo-Json -InputObject @{error=$safeMessage} -Compress
  exit 1
}
finally { $token = $null; $body = $null }
