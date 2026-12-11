# Kestrova Invoice Advance Desk — Windows Server installer
#
# Runs elevated on the ECS instance after the deployment zip has been
# extracted to $Root.  The .env file must already exist (it is delivered
# separately so secrets never travel inside the code bundle).
#
#   powershell -ExecutionPolicy Bypass -File C:\kestrova\deploy\install.ps1
#
[CmdletBinding()]
param(
    [string]$Root = "C:\kestrova",
    [string]$Python = "C:\Program Files\Python311\python.exe",
    [int]$UiPort = 8000
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$deployDir = Join-Path $Root "deploy"
$logPath = Join-Path $deployDir "install.log"

function Step([string]$text) {
    Write-Host ""
    Write-Host "==> $text" -ForegroundColor Cyan
}

try { Start-Transcript -Path $logPath -Append | Out-Null } catch { }

try {
    Step "Stop existing Kestrova tasks and processes"
    foreach ($name in @("KestrovaUI", "KestrovaBackend")) {
        $task = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
        if ($task) {
            Stop-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
            Unregister-ScheduledTask -TaskName $name -Confirm:$false
        }
    }
    Get-CimInstance Win32_Process -Filter "Name='python.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -and $_.CommandLine -like "*kestrova*" } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 1

    if (-not (Test-Path $Python)) {
        Step "Install Python 3.11"
        $installer = Join-Path $env:TEMP "python-3.11.9-amd64.exe"
        $urls = @(
            "https://mirrors.aliyun.com/python-release/windows/python-3.11.9-amd64.exe",
            "https://www.python.org/ftp/python/3.11.9/python-3.11.9-amd64.exe"
        )
        $downloaded = $false
        foreach ($url in $urls) {
            try {
                Invoke-WebRequest -Uri $url -OutFile $installer -UseBasicParsing -TimeoutSec 600
                $downloaded = $true
                break
            } catch {
                Write-Host "Download failed: $url"
            }
        }
        if (-not $downloaded) { throw "Could not download the Python 3.11 installer." }
        $proc = Start-Process -FilePath $installer `
            -ArgumentList "/quiet InstallAllUsers=1 PrependPath=1 Include_pip=1 Include_test=0" `
            -Wait -PassThru
        Write-Host "Python installer exit code: $($proc.ExitCode)"
        if (-not (Test-Path $Python)) { throw "Python was not installed at $Python." }
    }
    & $Python --version

    Step "Install Visual C++ runtime"
    $vcMarker = Join-Path $env:SystemRoot "System32\msvcp140.dll"
    if (-not (Test-Path $vcMarker)) {
        $vcInstaller = Join-Path $env:TEMP "vc_redist.x64.exe"
        $vcUrl = "https://aka.ms/vs/17/release/vc_redist.x64.exe"
        $vcDownloaded = $false
        try {
            if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
                & curl.exe -L --fail --retry 5 --retry-all-errors --connect-timeout 20 `
                    --max-time 900 -o $vcInstaller $vcUrl
                if ($LASTEXITCODE -eq 0) { $vcDownloaded = $true }
            }
            if (-not $vcDownloaded) {
                Invoke-WebRequest -Uri $vcUrl -OutFile $vcInstaller -UseBasicParsing -TimeoutSec 600
                $vcDownloaded = $true
            }
        } catch {
            Write-Host "VC++ download failed: $($_.Exception.Message)"
        }
        if (-not $vcDownloaded) { throw "Could not download the Visual C++ redistributable." }
        $vcProc = Start-Process -FilePath $vcInstaller `
            -ArgumentList "/install /quiet /norestart" -Wait -PassThru
        Write-Host "VC++ installer exit code: $($vcProc.ExitCode)"
        if ($vcProc.ExitCode -notin @(0, 3010)) {
            throw "VC++ installer failed with exit code $($vcProc.ExitCode)."
        }
    } else {
        Write-Host "VC++ runtime already present"
    }

    Step "Install Python dependencies"
    & $Python -m pip install --disable-pip-version-check --no-input --quiet `
        -r (Join-Path $Root "requirements.txt") `
        -i https://mirrors.aliyun.com/pypi/simple/ --trusted-host mirrors.aliyun.com
    if ($LASTEXITCODE -ne 0) { throw "pip install failed with exit code $LASTEXITCODE." }
    & $Python -c "import fastapi, uvicorn, jinja2, httpx, pymupdf; print('dependencies ok')"
    if ($LASTEXITCODE -ne 0) { throw "Dependency import check failed." }

    Step "Protect .env"
    $envPath = Join-Path $Root ".env"
    if (-not (Test-Path $envPath)) { throw ".env is missing at $envPath." }
    & icacls $envPath /inheritance:r /grant:r "SYSTEM:(F)" "BUILTIN\Administrators:(F)" | Out-Null

    Step "Open Windows Firewall port $UiPort"
    $ruleName = "Kestrova UI $UiPort"
    if (-not (Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue)) {
        New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP `
            -LocalPort $UiPort -Action Allow -Profile Any | Out-Null
    }

    Step "Write service wrappers"
    $uiCmd = @"
@echo off
cd /d "$Root"
:loop
"$Python" run.py >> "$Root\ui.log" 2>&1
timeout /t 5 /nobreak >nul
goto loop
"@
    $backendCmd = @"
@echo off
cd /d "$Root"
:loop
"$Python" run_backend.py >> "$Root\backend.log" 2>&1
timeout /t 5 /nobreak >nul
goto loop
"@
    [IO.File]::WriteAllText((Join-Path $deployDir "run-ui.cmd"), $uiCmd, [Text.Encoding]::ASCII)
    [IO.File]::WriteAllText((Join-Path $deployDir "run-backend.cmd"), $backendCmd, [Text.Encoding]::ASCII)

    Step "Register startup tasks"
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries `
        -DontStopIfGoingOnBatteries -StartWhenAvailable `
        -ExecutionTimeLimit (New-TimeSpan -Hours 0) `
        -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
    $principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $cmdExe = Join-Path $env:SystemRoot "System32\cmd.exe"

    $backendAction = New-ScheduledTaskAction -Execute $cmdExe `
        -Argument "/c `"$deployDir\run-backend.cmd`"" -WorkingDirectory $Root
    Register-ScheduledTask -TaskName "KestrovaBackend" -Action $backendAction `
        -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null

    $uiAction = New-ScheduledTaskAction -Execute $cmdExe `
        -Argument "/c `"$deployDir\run-ui.cmd`"" -WorkingDirectory $Root
    Register-ScheduledTask -TaskName "KestrovaUI" -Action $uiAction `
        -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null

    Start-ScheduledTask -TaskName "KestrovaBackend"
    Start-Sleep -Seconds 4
    Start-ScheduledTask -TaskName "KestrovaUI"

    Step "Wait for services"
    $backendOk = $false
    $uiOk = $false
    for ($i = 0; $i -lt 30; $i++) {
        if (-not $backendOk) {
            try {
                $r = Invoke-WebRequest -Uri "http://127.0.0.1:8001/api/v1/health" `
                    -UseBasicParsing -TimeoutSec 3
                if ($r.StatusCode -eq 200) {
                    $backendOk = $true
                    Write-Host "backend: 200"
                }
            } catch { }
        }
        if (-not $uiOk) {
            try {
                $r = Invoke-WebRequest -Uri "http://127.0.0.1:$UiPort/health" `
                    -UseBasicParsing -TimeoutSec 3
                if ($r.StatusCode -eq 200) {
                    $uiOk = $true
                    Write-Host "ui: 200"
                }
            } catch { }
        }
        if ($backendOk -and $uiOk) { break }
        Start-Sleep -Seconds 2
    }
    if (-not $backendOk) { throw "Backend did not become healthy on 127.0.0.1:8001." }
    if (-not $uiOk) { throw "UI did not become healthy on 127.0.0.1:$UiPort." }

    Step "Deployment complete"
    Write-Host "UI:      http://127.0.0.1:$UiPort  (public: http://<ecs-public-ip>:$UiPort)"
    Write-Host "Backend: http://127.0.0.1:8001 (local only)"
    Write-Host "Logs:    $Root\ui.log, $Root\backend.log, $logPath"
}
finally {
    try { Stop-Transcript | Out-Null } catch { }
}
