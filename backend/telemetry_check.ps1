# telemetry_check.ps1 — start uvicorn, POST /api/sensors, GET /api/sensors/latest, stop uvicorn
Set-Location "c:\Users\gous6\Desktop\major final sofware\backend"
$uvicorn = "c:\Users\gous6\Desktop\major final sofware\backend\.venv\Scripts\uvicorn.exe"
$proc = Start-Process -FilePath $uvicorn `
    -ArgumentList "app.main:app","--port","8000" `
    -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 5
try {
    $payload = '{"classroom":"Smart Classroom","row1":{"pir":1,"fan":1,"light":1},"row2":{"pir":0},"row3":{"pir":0},"temperature":26.8,"humidity":58.2,"ldr":2310}'
    $postRes = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/sensors" -Method POST -Body $payload -ContentType "application/json" -UseBasicParsing
    Write-Host "POST /api/sensors HTTP $($postRes.StatusCode)"
    Write-Host $postRes.Content

    $getRes = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/sensors/latest" -UseBasicParsing
    Write-Host "GET /api/sensors/latest HTTP $($getRes.StatusCode)"
    Write-Host $getRes.Content
} catch {
    Write-Host "ERROR: $($_.Exception.Message)"
} finally {
    if ($proc) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
    Write-Host "Server stopped"
}

