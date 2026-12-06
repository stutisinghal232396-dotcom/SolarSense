# SolarLens AI — One-Click Windows Launcher
# Starts FastAPI backend (port 8000) and Vite React frontend (port 5173)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

$PythonExe = Join-Path $Root "backend\.venv\Scripts\python.exe"
$ModelPath = Join-Path $Root "backend\models\solarlens_mobilenetv3_v1.pt"

if (-not (Test-Path $PythonExe)) {
    Write-Host "Creating Python virtual environment and installing backend dependencies..." -ForegroundColor Cyan
    python -m venv (Join-Path $Root "backend\.venv")
    & $PythonExe -m pip install --upgrade pip
    & $PythonExe -m pip install -r (Join-Path $Root "backend\requirements.txt")
}

if (-not (Test-Path $ModelPath)) {
    Write-Host "Trained model checkpoint not found. Running MobileNetV3 training..." -ForegroundColor Yellow
    & $PythonExe (Join-Path $Root "backend\ml\train.py") --epochs 10
}

Write-Host "Starting SolarLens AI Backend (http://127.0.0.1:8000)..." -ForegroundColor Green
$BackendJob = Start-Process -FilePath $PythonExe -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" -WorkingDirectory (Join-Path $Root "backend") -PassThru

Write-Host "Starting SolarLens AI Frontend (http://localhost:5173)..." -ForegroundColor Green
$FrontendJob = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev", "--", "--port", "5173" -WorkingDirectory (Join-Path $Root "frontend") -PassThru

Write-Host ""
Write-Host "SolarLens AI is running:" -ForegroundColor Cyan
Write-Host "  Dashboard UI : http://localhost:5173"
Write-Host "  Backend API  : http://127.0.0.1:8000/docs"
Write-Host "Press Ctrl+C or close the terminal windows to stop."

try {
    Wait-Process -Id $BackendJob.Id
} finally {
    if (-not $FrontendJob.HasExited) { Stop-Process -Id $FrontendJob.Id -Force }
    if (-not $BackendJob.HasExited) { Stop-Process -Id $BackendJob.Id -Force }
}
