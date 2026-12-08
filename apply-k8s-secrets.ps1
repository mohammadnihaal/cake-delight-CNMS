# Apply local .env credentials to a manually managed cakedelight namespace.
# For Argo CD, provision these names through the cluster's external/sealed secret workflow instead.
$ErrorActionPreference = 'Stop'

$envPath = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path -LiteralPath $envPath)) {
  throw 'Root .env was not found. Configure it using README.md first.'
}

$values = @{}
foreach ($line in Get-Content -LiteralPath $envPath) {
  if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
    $values[$Matches[1]] = $Matches[2]
  }
}

$required = @(
  'JWT_SECRET', 'INTERNAL_SERVICE_TOKEN', 'ADMIN_EMAIL', 'ADMIN_PASSWORD',
  'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'
)
foreach ($name in $required) {
  if (-not $values[$name]) { throw "Missing $name in root .env." }
}
if ($values['RAZORPAY_KEY_ID'] -notmatch '^rzp_test_[A-Za-z0-9]+$') {
  throw 'RAZORPAY_KEY_ID must be a Razorpay test-mode key (rzp_test_...).'
}
if ($values['JWT_SECRET'] -notmatch '^[0-9a-fA-F]{64}$') {
  throw 'JWT_SECRET must be the 64-character secret generated for this project.'
}
if ($values['INTERNAL_SERVICE_TOKEN'] -notmatch '^[0-9a-fA-F]{64}$') {
  throw 'INTERNAL_SERVICE_TOKEN must be the separate 64-character project token.'
}
if ($values['ADMIN_PASSWORD'].Length -lt 8) {
  throw 'ADMIN_PASSWORD must be at least 8 characters.'
}

$context = kubectl config current-context
if ($LASTEXITCODE -ne 0) { throw 'Could not read the current kubectl context.' }
Write-Output ('Using kubectl context: ' + $context)

kubectl get deployment auth-service gateway payment-service -n cakedelight
if ($LASTEXITCODE -ne 0) {
  throw 'Cake Delight deployments were not found. Apply k8s/ first and run this script again.'
}

$secretSets = @(
  @{
    Name = 'cakedelight-auth-secret'
    Values = [ordered]@{
      JWT_SECRET = $values['JWT_SECRET']
      ADMIN_PASSWORD = $values['ADMIN_PASSWORD']
    }
  },
  @{
    Name = 'cakedelight-internal-secret'
    Values = [ordered]@{
      INTERNAL_SERVICE_TOKEN = $values['INTERNAL_SERVICE_TOKEN']
    }
  },
  @{
    Name = 'cakedelight-payment-secret'
    Values = [ordered]@{
      RAZORPAY_KEY_ID = $values['RAZORPAY_KEY_ID']
      RAZORPAY_KEY_SECRET = $values['RAZORPAY_KEY_SECRET']
    }
  }
)

$temporaryFiles = @()
try {
  foreach ($secretSet in $secretSets) {
    $tempPath = Join-Path ([IO.Path]::GetTempPath()) ('cake-delight-' + [guid]::NewGuid().ToString('N') + '.env')
    $temporaryFiles += $tempPath
    $lines = @(
      foreach ($name in $secretSet.Values.Keys) {
        $name + '=' + $secretSet.Values[$name]
      }
    )
    [IO.File]::WriteAllLines($tempPath, [string[]]$lines, (New-Object System.Text.UTF8Encoding -ArgumentList $false))
    kubectl create secret generic $secretSet.Name --namespace=cakedelight --from-env-file=$tempPath --dry-run=client -o yaml |
      kubectl apply -f -
    if ($LASTEXITCODE -ne 0) { throw ('Could not update ' + $secretSet.Name + '.') }
  }

  $configPatch = @{ data = @{ ADMIN_EMAIL = $values['ADMIN_EMAIL'] } } | ConvertTo-Json -Compress
  $patchPath = Join-Path ([IO.Path]::GetTempPath()) ('cake-delight-' + [guid]::NewGuid().ToString('N') + '.json')
  $temporaryFiles += $patchPath
  [IO.File]::WriteAllText($patchPath, $configPatch, (New-Object System.Text.UTF8Encoding -ArgumentList $false))
  kubectl patch configmap cakedelight-config -n cakedelight --type=merge --patch-file=$patchPath
  if ($LASTEXITCODE -ne 0) { throw 'Could not set ADMIN_EMAIL in cakedelight-config.' }

  kubectl rollout restart deployment/auth-service deployment/gateway deployment/payment-service deployment/order-service deployment/notification-service -n cakedelight
  if ($LASTEXITCODE -ne 0) { throw 'Secret values were applied, but deployment restart failed.' }
  Write-Output 'Secrets and admin email updated. Wait for the restarted pods to become Ready.'
  Write-Output 'Razorpay test credentials were not printed or written into tracked files.'
}
finally {
  foreach ($tempPath in $temporaryFiles) {
    if (Test-Path -LiteralPath $tempPath) { Remove-Item -LiteralPath $tempPath -Force }
  }
}
