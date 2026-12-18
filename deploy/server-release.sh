#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${1:-/opt/devcopilot}"
cd "$APP_DIR"

if [[ ! -f .env.production ]]; then
  echo "缺少 $APP_DIR/.env.production，请先写入模型密钥。" >&2
  exit 1
fi

docker build --target coding -t devcopilot-sandbox:local -f docker/sandbox.Dockerfile .

DOCKER_GID="$(stat -c '%g' /var/run/docker.sock)"
export DOCKER_GID
printf 'DOCKER_GID=%s\n' "$DOCKER_GID" > deploy/.runtime.env

if docker compose version >/dev/null 2>&1; then
  compose=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  compose=(docker-compose)
else
  echo "缺少 Docker Compose，请先运行 deploy/server-bootstrap.sh。" >&2
  exit 1
fi

"${compose[@]}" \
  --env-file deploy/.runtime.env \
  -f deploy/compose.production.yml \
  up -d --build --remove-orphans

"${compose[@]}" \
  --env-file deploy/.runtime.env \
  -f deploy/compose.production.yml \
  ps
