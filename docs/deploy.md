# RemoteHub 部署指南(公网 IP + 自签 TLS 形态)

> 适用:服务器公网 IP 直连,无域名。有域名后切换 Let's Encrypt 见 §7,nginx/compose 无需改结构。
> 全部操作在服务器上以 root(或 docker 组用户)执行;仓库根 = `~/RemoteHub` 之类任意目录。

## 1. 服务器准备

```bash
# Linux + Docker Engine + Compose 插件(任一发行版;Debian/Ubuntu 例)
curl -fsSL https://get.docker.com | sh
git --version   # 无则 apt install git
# 防火墙放行 8443(或你在 .env 自定义的 HTTPS_PORT;云服务器还需控制台安全组放行)
```

## 2. 获取代码(懒人档:不用配 .env)

```bash
git clone https://github.com/lu35548/RemoteHub && cd RemoteHub
```

**懒人档(推荐)**:什么都不配,直接跑 §3 的 `./scripts/deploy.sh`——脚本检测到无 `.env` 会自动生成全部密钥(JWT_SECRET/ENCRYPTION_KEY 随机,初始 admin 密码随机生成**打印在终端,请立即抄走**),`.env` 权限 600。

**自定义档(可选)**:想自己定初始密码/端口时,参考 `packages/backend/.env.example` 在仓库根建 `.env`,四个关键值:

| 变量 | 说明 |
|---|---|
| `JWT_SECRET` | ≥32 字符随机串(如 `openssl rand -hex 24`) |
| `ENCRYPTION_KEY` | `openssl rand -base64 32` —— **一次性设定后永不可换**:连接密码密文与 key 同生命周期,换 key 全部密码不可解,备份恢复也要求同 key |
| `ADMIN_PASSWORD` | 初始 admin 密码,首登后立即改 |
| `HTTPS_PORT` | 可选,默认 8443(端口冲突时改) |

其余限流/过期参数默认值即合理;`NODE_ENV` 不用填——compose 已显式定死 `production`。

**端口**:默认映射 `8443`(`.env` 加一行 `HTTPS_PORT=xxx` 可改,应对端口冲突;80/443 常被服务器上其他服务占用,故默认偏僻)。仅此一个对外端口,HTTP 形态不存在(refresh cookie `secure:true`,见 §8)。

## 3. 起栈(一条命令,端口可选)

```bash
./scripts/deploy.sh          # 默认 8443
./scripts/deploy.sh 9000     # 部署时直接指定端口(写入/更新 .env 的 HTTPS_PORT)
```

脚本自动:①`.env` 缺失时生成全部密钥并打印初始 admin 密码 → ②certs/ 缺证书时生成自签(10 年,`REMOTEHUB_IP=x.x.x.x ./scripts/deploy.sh` 可把 IP 写进 SAN)→ ③已有 .env 则校验拒绝示例值 → ④**命令行给了端口则写入/更新 .env 的 HTTPS_PORT**(覆盖既有值)→ ⑤`docker compose up -d --build` → ⑥循环探针 `https://127.0.0.1:<端口>/api/v1/health` 直至就绪。

浏览器访问 **`https://<服务器IP>:<端口>/`**(默认 8443),自签告警点「高级→继续前往」即可(或导入 `certs/fullchain.pem` 到系统/浏览器受信任根,告警消除——企业内网分发场景推荐)。

## 4. 首次登录后

admin 登录 → 右上角用户菜单 → 账号管理 → 修改密码(改后全 session 被踢,请重新登录);建议立即开启两步验证(个人中心 → 两步验证 → 开启,扫描绑定验证器 App,保存好恢复码)。

## 5. 日常更新(发版)

```bash
cd ~/RemoteHub && git pull && ./scripts/deploy.sh
git pull → 重建镜像 → 发版即生效(nginx 对 index.html no-cache,前端资源 immutable 长缓存,
用户无感升级;backend 重启期间 API 短暂中断数十秒)
```

## 6. 备份与恢复

- 自动备份:每日 02:00(容器时区 Asia/Shanghai),`backup-data` 独立卷,保留 30 份
- 手动备份/下载:管理后台 → 备份管理(或 `POST /api/v1/admin/backups`)
- **灾难恢复走 runbook:`docs/backup-restore-runbook.md`**(替换库文件必清 `-wal/-shm` 残留,
  命令内 rm -f 不可省;恢复后校验 7 张业务表)

## 7. 将来切域名 + Let's Encrypt(可选路径)

1. 域名 A 记录指向服务器 IP;certbot HTTP-01 验证需 80 端口——临时在 compose 给 frontend 加一行 `- "80:80"` 映射(验证完可撤;或用 DNS-01 验证免端口)
2. certbot 拿证书:
   ```bash
   docker run --rm -p 80:80 -v "$PWD/certs:/etc/letsencrypt" certbot/certbot certonly --standalone -d <域名>
   cp certs/live/<域名>/fullchain.pem certs/live/<域名>/privkey.pem certs/
   ```
   (路径按 certbot 实际输出调整;续期 cron 同款命令)
3. `.env` 的 `CORS_ORIGIN` 不需要动(同源反代架构 CORS 不可见);仅 `FRONTEND_URL` 若需要绝对链接时填 `https://<域名>`
4. nginx/compose 零改动(证书文件路径不变),`docker compose restart frontend` 生效

## 8. 已知边界与安全说明

- **自签证书告警的本质**:证书链无受信 CA 背书,浏览器逐站告警;传输加密本身完整有效(TLS 1.2+),防公网被动嗅探/篡改。IP 直连场景无 SNI 问题。
- **refresh cookie `secure:true` 是硬编码**(authController.ts):HTTP 形态下浏览器直接丢弃 cookie(refresh 流程断),**本项目不存在可用的纯 HTTP 形态**——这不是缺陷而是与「必须 HTTPS」自洽的设计。
- WS 在 https 页面下自动走 `wss://`(前端按页面协议推断,零配置)。
- helmet 全套安全头(CSP/HSTS 等)随 API/登录流下发;nginx 层刻意不重复加(重复头 Chrome 整头丢弃,注释在 nginx.conf)。
- 限流按公网口径已配(login 5/min/IP 等);NAT 同出口多用户场景配额摊薄属预期(批 12 实录在案)。
- 服务器 IP 变更:仅影响浏览器访问地址与自签 SAN(可选 REMOTEHUB_IP 重生成证书),数据在卷中不受影响。
