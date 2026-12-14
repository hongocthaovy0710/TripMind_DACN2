param(
    [int]$BackendPort = 8080,
    [int]$FrontendPort = 8081,
    [int]$StartupTimeoutSeconds = 120
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$backendDir = Join-Path $root 'backend'
$frontendDir = Join-Path $root 'frontend-user'
$backendEnv = Join-Path $backendDir '.env'
$runtimeEnv = Join-Path $backendDir '.env.runtime'
$logDir = Join-Path $env:TEMP 'TripMind-DEV-logs'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null

function Read-EnvMap([string]$Path) {
    $values = @{}
    foreach ($line in Get-Content -LiteralPath $Path) {
        if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
            $value = $matches[2].Trim().Trim('"').Trim("'")
            $values[$matches[1]] = $value
        }
    }
    return $values
}

function Assert-ConfiguredValue([hashtable]$Values, [string]$Key, [string]$FileName) {
    $value = $Values[$Key]
    if ([string]::IsNullOrWhiteSpace($value) -or $value -match '^(YOUR_|CHANGE_ME|<.*>)') {
        throw "$FileName chưa cấu hình $Key. Giá trị không được in ra màn hình."
    }
}

function Test-HttpEndpoint([string]$Uri) {
    $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
    if (-not $curl) { return $false }
    try {
        $status = & $curl.Source --silent --output NUL --write-out '%{http_code}' --max-time 4 $Uri 2>$null
        return ($LASTEXITCODE -eq 0 -and [int]$status -ge 200 -and [int]$status -lt 300)
    } catch {
        return $false
    }
}

function Wait-HttpEndpoint([string]$Uri, [int]$TimeoutSeconds) {
    $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
    do {
        if (Test-HttpEndpoint $Uri) { return $true }
        Start-Sleep -Seconds 2
    } while ([DateTime]::UtcNow -lt $deadline)
    return $false
}

if (-not (Test-Path -LiteralPath $backendEnv)) {
    throw 'Thiếu backend/.env. Hãy tạo file từ backend/.env.example và điền cấu hình ứng dụng local.'
}
if (-not (Test-Path -LiteralPath $runtimeEnv)) {
    throw 'Thiếu backend/.env.runtime. Tạo/cấu hình runtime login riêng trước khi chạy Backend.'
}

# Spring loads .env for common settings and .env.runtime for the runtime DB profile.
# Validate values in memory only; never echo a value from either file.
$common = Read-EnvMap $backendEnv
$runtime = Read-EnvMap $runtimeEnv
foreach ($key in @('JWT_SECRET', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD',
        'EMAIL_FROM', 'EMAIL_FROM_NAME', 'EMAIL_NOTIFICATIONS_ENABLED')) {
    Assert-ConfiguredValue $common $key 'backend/.env'
}
foreach ($key in @('TRIPMIND_RUNTIME_DB_URL', 'TRIPMIND_RUNTIME_DB_USERNAME', 'TRIPMIND_RUNTIME_DB_PASSWORD',
        'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'EMAIL_FROM', 'EMAIL_FROM_NAME',
        'EMAIL_NOTIFICATIONS_ENABLED')) {
    Assert-ConfiguredValue $runtime $key 'backend/.env.runtime'
}
if ($runtime.TRIPMIND_RUNTIME_DB_USERNAME -notmatch '^tripmind_user_runtime(\.|$)') {
    throw 'backend/.env.runtime phải dùng login tripmind_user_runtime; không khởi chạy bằng postgres hoặc Migration Owner.'
}
if ($runtime.EMAIL_NOTIFICATIONS_ENABLED -ne 'false') {
    throw 'EMAIL_NOTIFICATIONS_ENABLED phải giữ false trong giai đoạn kiểm tra.'
}
if ($runtime.SMTP_USERNAME -cne $runtime.EMAIL_FROM) {
    throw 'EMAIL_FROM phải trùng SMTP_USERNAME hoặc cần xác minh sender alias trước khi khởi động.'
}

if (-not (Test-Path -LiteralPath (Join-Path $frontendDir 'node_modules'))) {
    throw 'Chưa cài frontend dependencies. Chạy npm install trong frontend-user trước.'
}

$backendHealth = "http://127.0.0.1:$BackendPort/actuator/health"
if (Test-HttpEndpoint $backendHealth) {
    $listener = Get-NetTCPConnection -State Listen -LocalPort $BackendPort -ErrorAction SilentlyContinue | Select-Object -First 1
    $process = if ($listener) { Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)" }
    $profileConfirmed = $false
    if ($process -and $process.CommandLine) {
        $profileConfirmed = $process.CommandLine -match '(?i)(spring\.profiles\.active[=\s]+supabase-runtime|spring-boot\.run\.profiles=.?supabase-runtime)'
    }
    if (-not $profileConfirmed) {
        throw "Backend đang trả health nhưng không xác nhận được profile supabase-runtime. Hãy dừng backend cũ rồi chạy lại script này."
    }
    Write-Host "Backend runtime đã chạy: $backendHealth"
} else {
    # Prevent inherited shell overrides from silently selecting the old postgres datasource
    # or replacing the SMTP values validated above. Other API settings remain untouched.
    $env:SPRING_PROFILES_ACTIVE = 'supabase-runtime'
    foreach ($key in @('TRIPMIND_RUNTIME_DB_URL', 'TRIPMIND_RUNTIME_DB_USERNAME', 'TRIPMIND_RUNTIME_DB_PASSWORD',
            'DB_URL', 'DB_USERNAME', 'DB_PASSWORD', 'SPRING_DATASOURCE_URL', 'SPRING_DATASOURCE_USERNAME',
            'SPRING_DATASOURCE_PASSWORD', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD',
            'EMAIL_FROM', 'EMAIL_FROM_NAME', 'EMAIL_NOTIFICATIONS_ENABLED')) {
        Remove-Item -LiteralPath "Env:$key" -ErrorAction SilentlyContinue
    }
    $maven = Get-Command mvn.cmd -ErrorAction SilentlyContinue
    if ($maven) {
        $mavenCommand = 'mvn.cmd "-Dspring-boot.run.profiles=supabase-runtime" spring-boot:run'
    } elseif (Test-Path -LiteralPath (Join-Path $backendDir 'mvnw.cmd')) {
        $mavenCommand = '.\mvnw.cmd "-Dspring-boot.run.profiles=supabase-runtime" spring-boot:run'
    } else {
        throw 'Không tìm thấy Maven hoặc backend/mvnw.cmd.'
    }
    $backendOut = Join-Path $logDir 'backend.stdout.log'
    $backendErr = Join-Path $logDir 'backend.stderr.log'
    Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', $mavenCommand) -WorkingDirectory $backendDir `
        -RedirectStandardOutput $backendOut -RedirectStandardError $backendErr -WindowStyle Hidden | Out-Null
    Write-Host 'Đang chờ Backend runtime kết nối database và qua health check...'
    if (-not (Wait-HttpEndpoint $backendHealth $StartupTimeoutSeconds)) {
        throw "Backend chưa healthy sau $StartupTimeoutSeconds giây. Xem log tại: $logDir"
    }
    Write-Host "Backend sẵn sàng: $backendHealth"
}

$frontendUrl = "http://127.0.0.1:$FrontendPort/"
if (Test-HttpEndpoint $frontendUrl) {
    Write-Host "Frontend đã chạy: $frontendUrl"
} else {
    $frontendOut = Join-Path $logDir 'frontend.stdout.log'
    $frontendErr = Join-Path $logDir 'frontend.stderr.log'
    Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', "npm.cmd run web -- --port $FrontendPort") `
        -WorkingDirectory $frontendDir -RedirectStandardOutput $frontendOut -RedirectStandardError $frontendErr `
        -WindowStyle Hidden | Out-Null
    Write-Host 'Đang chờ Expo Web khởi động...'
    if (-not (Wait-HttpEndpoint $frontendUrl $StartupTimeoutSeconds)) {
        throw "Frontend chưa trả HTTP thành công sau $StartupTimeoutSeconds giây. Xem log tại: $logDir"
    }
    Write-Host "Frontend sẵn sàng: $frontendUrl"
}

Write-Host ''
Write-Host 'TripMind DEV đã sẵn sàng. Mở URL frontend ở trên.'
Write-Host 'Backend dùng profile supabase-runtime; script không chạy Flyway/migration và không in secret.'
Write-Host "Log: $logDir"
