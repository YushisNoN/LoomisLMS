param(
    [ValidateRange(1, 65535)][int]$Port = 8088,
    [switch]$Offline
)

$ErrorActionPreference = 'Stop'

function New-DemoSecret([int]$Length, [switch]$UrlSafe) {
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $bytes = New-Object byte[] $Length
        $random.GetBytes($bytes)
        $value = [Convert]::ToBase64String($bytes)
        if ($UrlSafe) { return $value.TrimEnd('=').Replace('+', '-').Replace('/', '_') }
        return $value
    } finally {
        $random.Dispose()
    }
}

Push-Location -LiteralPath $PSScriptRoot
try {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Install Docker Desktop before launching the demo.' }
    $containerOs = docker info --format '{{.OSType}}'
    if ($LASTEXITCODE -ne 0 -or $containerOs -ne 'linux') {
        throw 'Start Docker Desktop with Linux containers and run this script again.'
    }

    if (-not (Test-Path -LiteralPath '.env.demo')) {
        @(
            "LOOMIS_DB_PASSWORD=$(New-DemoSecret 32 -UrlSafe)"
            "LOOMIS_DEMO_JWT_SECRET=$(New-DemoSecret 64)"
            "LOOMIS_DEMO_S3_SECRET=$(New-DemoSecret 32 -UrlSafe)"
            "LOOMIS_DEMO_EJUDGE_DB_PASSWORD=$(New-DemoSecret 32 -UrlSafe)"
            "LOOMIS_DEMO_MARIADB_ROOT_PASSWORD=$(New-DemoSecret 32 -UrlSafe)"
            "LOOMIS_DEMO_EJUDGE_TOKEN=$(New-DemoSecret 32 -UrlSafe)"
            "LOOMIS_DEMO_EJUDGE_KEY_SECRET=$(New-DemoSecret 32 -UrlSafe)"
        ) | Set-Content -LiteralPath '.env.demo' -Encoding ascii
    }
    foreach ($role in @('TEACHER', 'STUDENT')) {
        $name = "LOOMIS_DEMO_${role}_PASSWORD"
        if (-not (Select-String -LiteralPath '.env.demo' -Pattern "^$name=" -Quiet)) {
            "$name=$(New-DemoSecret 18 -UrlSafe)" | Add-Content -LiteralPath '.env.demo' -Encoding ascii
        }
    }

    $previousPort = $env:LOOMIS_PORT
    $env:LOOMIS_PORT = "$Port"
    try {
        $buildOptions = if ($Offline) { @('--no-build', '--pull', 'never') } else { @('--build') }
        docker compose --env-file .env.demo up --wait --wait-timeout 300 @buildOptions
        if ($LASTEXITCODE -ne 0) {
            docker compose --env-file .env.demo ps -a
            throw 'Demo startup failed. See the service status above and the Compose logs.'
        }
    } finally {
        $env:LOOMIS_PORT = $previousPort
    }
    Write-Host "LoomisLMS: http://localhost:$Port"
    Write-Host 'Demo accounts: teacher@loomis.test and student@loomis.test. Passwords are in .env.demo.'
} finally {
    Pop-Location
}
