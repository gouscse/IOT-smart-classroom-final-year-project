# settings_check.ps1 — start uvicorn, hit /api/settings, test PUT, stop uvicorn
Set-Location "c:\Users\gous6\Desktop\major final sofware\backend"
$uvicorn = "c:\Users\gous6\Desktop\major final sofware\backend\.venv\Scripts\uvicorn.exe"
$proc = Start-Process -FilePath $uvicorn `
    -ArgumentList "app.main:app","--port","8000" `
    -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 5
try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/settings" -UseBasicParsing
    Write-Host "GET /api/settings HTTP $($r.StatusCode)"
    Write-Host $r.Content

    $body = '{"motion_timeout_s": 45, "tariff": 8.5}'
    $r2 = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/settings" -Method PUT -Body $body -ContentType "application/json" -UseBasicParsing
    Write-Host "PUT /api/settings HTTP $($r2.StatusCode)"
    Write-Host $r2.Content
} catch {
    Write-Host "ERROR: $($_.Exception.Message)"
} finally {
    if ($proc) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
    Write-Host "Server stopped"
}

