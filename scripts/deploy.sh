#!/usr/bin/env bash
# RemoteHub 服务器部署/更新脚本(公网 IP+自签 TLS 形态,详见 docs/deploy.md)
# 用法:./scripts/deploy.sh [端口]
#   端口(可选):指定 HTTPS 端口(默认 8443)——写入/更新 .env 的 HTTPS_PORT,一步到位
#   示例:./scripts/deploy.sh          # 默认 8443
#         ./scripts/deploy.sh 9000     # 用 9000 端口部署
set -euo pipefail
cd "$(dirname "$0")/.."

CUSTOM_PORT="${1:-}"
if [ -n "$CUSTOM_PORT" ] && ! [[ "$CUSTOM_PORT" =~ ^[0-9]+$ ]] || [ -n "$CUSTOM_PORT" ] && [ "$CUSTOM_PORT" -lt 1 ] || [ -n "$CUSTOM_PORT" ] && [ "$CUSTOM_PORT" -gt 65535 ]; then
  echo "[deploy] 无效端口: $CUSTOM_PORT(须为 1-65535 数字)"; exit 1
fi

# ─── 1. TLS 证书:缺失则生成自签(10 年;有正式证书时直接放 certs/ 覆盖即可,脚本跳过生成) ───
mkdir -p certs
if [ ! -f certs/fullchain.pem ] || [ ! -f certs/privkey.pem ]; then
  echo "[deploy] 生成自签证书(certs/)"
  openssl req -x509 -newkey rsa:2048 -sha256 -days 3650 -nodes \
    -keyout certs/privkey.pem -out certs/fullchain.pem \
    -subj "/CN=remotehub" ${REMOTEHUB_IP:+-addext "subjectAltName=IP:$REMOTEHUB_IP"}
  chmod 600 certs/privkey.pem
  echo "[deploy] 提示:自签证书浏览器会告警,首次访问「高级→继续前往」;或导入 certs/fullchain.pem 到系统受信任根消除告警"
fi

# ─── 2. .env:缺失则自动生成(懒人模式);已有则校验示例值 ───
if [ ! -f .env ]; then
  echo "[deploy] 未检测到 .env —— 自动生成全部密钥(懒人模式)"
  JWT=$(openssl rand -hex 32)
  EK=$(openssl rand -base64 32)
  AP=$(openssl rand -hex 16)
  cat > .env << ENVEOF
DATABASE_URL="file:./dev.db"
JWT_SECRET=$JWT
ENCRYPTION_KEY=$EK
ADMIN_PASSWORD=$AP
ENVEOF
  chmod 600 .env
  echo "=========================================================="
  echo "[deploy] 初始 admin 密码(已写入 .env,请立即抄走):"
  echo "    admin / $AP"
  echo "    登录后请立即修改密码并建议开启两步验证"
  echo "=========================================================="
fi
if grep -q "^JWT_SECRET=change-me" .env; then echo "[deploy] 拒绝:JWT_SECRET 仍是示例值"; exit 1; fi
if grep -q "^ENCRYPTION_KEY=<" .env; then echo "[deploy] 拒绝:ENCRYPTION_KEY 未生成(openssl rand -base64 32)"; exit 1; fi

# ─── 2.5 端口:命令行指定时写入/更新 .env 的 HTTPS_PORT(优先级高于 .env 既有值) ───
if [ -n "$CUSTOM_PORT" ]; then
  if grep -q '^HTTPS_PORT=' .env; then
    sed -i "s/^HTTPS_PORT=.*/HTTPS_PORT=$CUSTOM_PORT/" .env
    echo "[deploy] 端口已更新: HTTPS_PORT=$CUSTOM_PORT"
  else
    printf 'HTTPS_PORT=%s\n' "$CUSTOM_PORT" >> .env
    echo "[deploy] 端口已写入: HTTPS_PORT=$CUSTOM_PORT"
  fi
fi

# 宿主映射端口(.env 的 HTTPS_PORT,默认 8443——偏僻端口,服务器 80/443 常被其他服务占用)
HP=$(grep -E '^HTTPS_PORT=' .env | head -1 | cut -d= -f2 | tr -d '[:space:]' || true)
HP=${HP:-8443}

# ─── 3. 起栈(重建镜像;nginx.conf/certs 变更随重建生效) ───
echo "[deploy] docker compose up -d --build"
docker compose up -d --build

# ─── 4. 探针(循环+退出条件,非死等) ───
echo -n "[deploy] 探测 https://127.0.0.1:${HP}/api/v1/health "
for i in $(seq 1 30); do
  if curl -sfk "https://127.0.0.1:${HP}/api/v1/health" > /dev/null 2>&1; then
    echo "OK"
    curl -sk "https://127.0.0.1:${HP}/api/v1/health" | head -c 200; echo
    echo "[deploy] 部署完成。浏览器访问 https://<服务器IP>:${HP}/ (首次自签告警→「高级→继续前往」)"
    exit 0
  fi
  echo -n "."
  sleep 2
done
echo " FAIL —— 查日志: docker compose logs backend frontend"
exit 1
