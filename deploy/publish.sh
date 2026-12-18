#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "用法：$0 <服务器IP> [SSH用户，默认 root]" >&2
  exit 1
fi

SERVER_IP="$1"
SSH_USER="${2:-root}"
REMOTE="${SSH_USER}@${SERVER_IP}"
APP_DIR="/opt/devcopilot"

ssh "$REMOTE" "mkdir -p '$APP_DIR'"
rsync -az --delete \
  --exclude '.git/' \
  --exclude '.next/' \
  --exclude 'node_modules/' \
  --exclude '.env' \
  --exclude '.env.*' \
  --exclude 'deploy/.runtime.env' \
  ./ "$REMOTE:$APP_DIR/"

ssh "$REMOTE" "chmod +x '$APP_DIR/deploy/server-release.sh' && '$APP_DIR/deploy/server-release.sh' '$APP_DIR'"

echo "发布完成：http://${SERVER_IP}/"
