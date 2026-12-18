#!/usr/bin/env bash
set -euo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  echo "请使用 root 运行：sudo bash deploy/server-bootstrap.sh" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends ca-certificates curl nginx rsync

if ! command -v docker >/dev/null 2>&1; then
  apt-get install -y --no-install-recommends docker.io
fi

if ! docker compose version >/dev/null 2>&1; then
  apt-get install -y docker-compose-v2 \
    || apt-get install -y docker-compose-plugin \
    || apt-get install -y docker-compose
fi

systemctl enable --now docker nginx

install -m 0644 deploy/nginx-devcopilot.conf /etc/nginx/sites-available/devcopilot
ln -sfn /etc/nginx/sites-available/devcopilot /etc/nginx/sites-enabled/devcopilot
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH >/dev/null || true
  ufw allow 'Nginx HTTP' >/dev/null || true
fi

echo "服务器基础环境已准备完成。"
