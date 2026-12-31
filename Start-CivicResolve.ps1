# Local workstation only. Credentials and the existing Python installation stay outside the handoff.
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'THE ERRORS\01_Source_Code'
$runtime = Join-Path $PSScriptRoot 'backend'
$nginx = Join-Path $source 'Other_Files\nginx'
$frontend = Join-Path $source 'Frontend'
$python = Join-Path $runtime '.venv\Scripts\python.exe'
$api = Join-Path $source 'Backend'
$ports = netstat -ano | Select-String 'LISTENING'
if (!($ports -match ':8000\s')) {
    $env:GRIEVANCE_AI_HISTORICAL_DEV_MODE = '1'
    Start-Process $python -WorkingDirectory $runtime -ArgumentList ('-m uvicorn main:app --app-dir "' + $api + '" --host 127.0.0.1 --port 8000') -WindowStyle Hidden
}
if (!($ports -match ':80\s')) {
    Push-Location $nginx
    try {
        nginx.exe -c nginx.conf -t
        if ($LASTEXITCODE -ne 0) { throw 'Invalid Nginx configuration' }
        Start-Process nginx.exe -WorkingDirectory $nginx -ArgumentList '-c nginx.conf' -WindowStyle Hidden
    } finally { Pop-Location }
}
if (!($ports -match ':5173\s')) {
    $env:VITE_API_BASE_URL = 'http://localhost'
    Start-Process npm.cmd -WorkingDirectory $frontend -ArgumentList 'run dev -- --host localhost --port 5173 --strictPort' -WindowStyle Hidden
}
foreach ($url in 'http://127.0.0.1:8000/health','http://localhost/health','http://localhost:5173/') {
    for ($i=0;$i -lt 12;$i++) {
        try {
            $response = Invoke-WebRequest -UseBasicParsing $url -TimeoutSec 3
            if ($url.EndsWith('/health') -and ($response.Content | ConvertFrom-Json).database -ne 'connected') { throw 'Database unavailable' }
            Write-Output "$url $($response.StatusCode)"
            break
        } catch { if ($i -eq 11) { throw }; Start-Sleep -Seconds 1 }
    }
}
