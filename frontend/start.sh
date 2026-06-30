#!/bin/bash
# Démarre l'interface web TechCorp sur la VM INFRA
# Usage : ./start.sh          (premier plan)
#         ./start.sh --bg     (arrière-plan)

set -e
cd "$(dirname "$0")"

export OLLAMA_URL="${OLLAMA_URL:-http://localhost:11434}"
export PORT="${PORT:-8080}"

if [[ "$1" == "--bg" ]]; then
  nohup python3 serve.py > /tmp/techcorp-frontend.log 2>&1 &
  echo "Frontend démarré en arrière-plan sur le port ${PORT}"
  echo "Logs : tail -f /tmp/techcorp-frontend.log"
  echo "URL  : http://$(hostname -I | awk '{print $1}'):${PORT}"
else
  echo "Ollama : ${OLLAMA_URL}"
  echo "Port   : ${PORT}"
  python3 serve.py
fi
