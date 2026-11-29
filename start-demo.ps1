<#
.SYNOPSIS
    Inicializador rápido do CarbonFlow para demonstração local (Windows PowerShell).
.EXAMPLE
    .\start-demo.ps1
        Inicia o Front-end Principal (porta 5173) e a Landing Page de Pitch (porta 3000) em Modo Demo (sem banco).
.EXAMPLE
    .\start-demo.ps1 -FullStack
        Sobe PostgreSQL via Docker, aplica migrations, inicia a API .NET 9 (porta 5250) e abre os Front-ends.
#>
param(
    [switch]$FullStack
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

Write-Host ""
Write-Host "====================================================" -ForegroundColor Green
Write-Host "  CarbonFlow — Inicializador Local de Demonstracao  " -ForegroundColor Green
Write-Host "====================================================" -ForegroundColor Green
Write-Host ""

function Ensure-NodeModules([string]$dirPath, [string]$label) {
    if (-not (Test-Path (Join-Path $dirPath "node_modules"))) {
        Write-Host "[+] Instalando dependencias de $label..." -ForegroundColor Cyan
        Push-Location $dirPath
        npm install
        Pop-Location
    }
}

$frontendDir = Join-Path $root "frontend"
$pitchDir = Join-Path $root "front-end-pitch"
$backendDir = Join-Path $root "backend"

Ensure-NodeModules $frontendDir "frontend (Aplicacao Principal)"
Ensure-NodeModules $pitchDir "front-end-pitch (Landing Page)"

if ($FullStack) {
    Write-Host "[+] Modo FullStack selecionado (PostgreSQL + API .NET 9 + Front-ends)" -ForegroundColor Yellow

    if (Get-Command docker -ErrorAction SilentlyContinue) {
        Write-Host "[+] Subindo PostgreSQL 16 via Docker Compose..." -ForegroundColor Cyan
        Push-Location $root
        docker compose up -d
        Pop-Location
        Start-Sleep -Seconds 3
    } else {
        Write-Host "[!] Docker nao encontrado. Assumindo PostgreSQL local rodando em localhost:5432." -ForegroundColor Yellow
    }

    $connStr = "Host=localhost;Port=5432;Database=carbon_flow;Username=postgres;Password=postgres"

    if (Get-Command dotnet-ef -ErrorAction SilentlyContinue) {
        Write-Host "[+] Aplicando migrations EF Core no banco carbon_flow..." -ForegroundColor Cyan
        Push-Location $backendDir
        dotnet ef database update --project src/CarbonEngine.Infrastructure --startup-project src/CarbonEngine.Api --connection $connStr
        Pop-Location
    } else {
        Write-Host "[i] Ferramenta 'dotnet-ef' nao instalada globalmente. Se o banco for novo, rode: dotnet tool install --global dotnet-ef" -ForegroundColor DarkYellow
    }

    Write-Host "[+] Iniciando API .NET 9 em http://localhost:5250 ..." -ForegroundColor Cyan
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$backendDir'; `$env:ConnectionStrings__POSTGRES_CONNECTION='$connStr'; dotnet run --project src/CarbonEngine.Api"
} else {
    Write-Host "[i] Modo Demo Rapido (sem banco). Para subir tambem a API .NET 9 + Postgres, use: .\start-demo.ps1 -FullStack" -ForegroundColor DarkCyan
}

Write-Host "[+] Iniciando Aplicacao Principal em http://localhost:5173 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$frontendDir'; npm run dev"

Write-Host "[+] Iniciando Landing Page de Pitch em http://localhost:3000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$pitchDir'; npm run dev"

Write-Host ""
Write-Host "Servicos iniciados:" -ForegroundColor Green
Write-Host "  • Aplicacao Principal : http://localhost:5173"
Write-Host "  • Landing Page Pitch  : http://localhost:3000"
if ($FullStack) {
    Write-Host "  • API .NET 9 / Swagger: http://localhost:5250/swagger"
    Write-Host "  • Lote XML de Teste   : demo_data\Lote_Ouro_Demo_Hackathon.zip"
}
Write-Host ""
