#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FULL_STACK=false

if [[ "${1:-}" == "--full" || "${1:-}" == "-f" ]]; then
  FULL_STACK=true
fi

echo ""
echo "===================================================="
echo "  CarbonFlow — Inicializador Local de Demonstracao  "
echo "===================================================="
echo ""

ensure_deps() {
  local dir="$1"
  local label="$2"
  if [ ! -d "$dir/node_modules" ]; then
    echo "[+] Instalando dependencias de $label..."
    (cd "$dir" && npm install)
  fi
}

ensure_deps "$ROOT_DIR/frontend" "frontend (Aplicacao Principal)"
ensure_deps "$ROOT_DIR/front-end-pitch" "front-end-pitch (Landing Page)"

PIDS=()
cleanup() {
  echo ""
  echo "Encerrando servicos..."
  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT INT TERM

if [ "$FULL_STACK" = true ]; then
  echo "[+] Modo FullStack selecionado (PostgreSQL + API .NET 9 + Front-ends)"
  if command -v docker >/dev/null 2>&1; then
    echo "[+] Subindo PostgreSQL 16 via Docker Compose..."
    (cd "$ROOT_DIR" && docker compose up -d)
    sleep 3
  else
    echo "[!] Docker nao encontrado. Assumindo PostgreSQL local rodando em localhost:5432."
  fi

  CONN_STR="Host=localhost;Port=5432;Database=carbon_flow;Username=postgres;Password=postgres"

  if command -v dotnet-ef >/dev/null 2>&1; then
    echo "[+] Aplicando migrations EF Core no banco carbon_flow..."
    (cd "$ROOT_DIR/backend" && dotnet ef database update --project src/CarbonEngine.Infrastructure --startup-project src/CarbonEngine.Api --connection "$CONN_STR")
  fi

  echo "[+] Iniciando API .NET 9 em http://localhost:5250 ..."
  (cd "$ROOT_DIR/backend" && ConnectionStrings__POSTGRES_CONNECTION="$CONN_STR" dotnet run --project src/CarbonEngine.Api) &
  PIDS+=($!)
else
  echo "[i] Modo Demo Rapido (sem banco). Para subir tambem a API .NET 9 + Postgres, use: ./start-demo.sh --full"
fi

echo "[+] Iniciando Aplicacao Principal em http://localhost:5173 ..."
(cd "$ROOT_DIR/frontend" && npm run dev) &
PIDS+=($!)

echo "[+] Iniciando Landing Page de Pitch em http://localhost:3000 ..."
(cd "$ROOT_DIR/front-end-pitch" && npm run dev) &
PIDS+=($!)

echo ""
echo "Servicos iniciados (pressione Ctrl+C para encerrar):"
echo "  • Aplicacao Principal : http://localhost:5173"
echo "  • Landing Page Pitch  : http://localhost:3000"
if [ "$FULL_STACK" = true ]; then
  echo "  • API .NET 9 / Swagger: http://localhost:5250/swagger"
  echo "  • Lote XML de Teste   : demo_data/Lote_Ouro_Demo_Hackathon.zip"
fi
echo ""

wait
