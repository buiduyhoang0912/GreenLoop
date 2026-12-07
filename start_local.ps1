$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting GreenLoop AI Service (8001), Backend (8000), and Frontend (5173)..." -ForegroundColor Green

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\ai_service'; & '$root\backend\.venv\Scripts\uvicorn.exe' app.main:app --host 127.0.0.1 --port 8001 --reload"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; & '$root\backend\.venv\Scripts\uvicorn.exe' app.main:app --host 127.0.0.1 --port 8000 --reload"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm run dev"

Write-Host "All 3 services launched! Open http://localhost:5173" -ForegroundColor Cyan
