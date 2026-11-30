# health_check.ps1 — start uvicorn, hit /api/health, stop uvicorn
Set-Location "c:\Users\gous6\Desktop\major final sofware\backend"
$uvicorn = "c:\Users\gous6\Desktop\major final sofware\backend\.venv\Scripts\uvicorn.exe"
$proc = Start-Process -FilePath $uvicorn `
    -ArgumentList "app.main:app","--port","8000" `
    -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 5
try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/health" -UseBasicParsing
    Write-Host "HTTP $($r.StatusCode)"
    Write-Host $r.Content
} catch {
    Write-Host "ERROR: $($_.Exception.Message)"
} finally {
    if ($proc) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
    Write-Host "Server stopped"
}
