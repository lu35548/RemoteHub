# RemoteHub

[![CI](https://img.shields.io/github/actions/workflow/status/lu35548/RemoteHub/ci.yml?branch=main&label=CI&style=flat-square)](https://github.com/lu35548/RemoteHub/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white&style=flat-square)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white&style=flat-square)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black&style=flat-square)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white&style=flat-square)](https://expressjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white&style=flat-square)](https://www.prisma.io/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL-003B57?logo=sqlite&logoColor=white&style=flat-square)](https://www.sqlite.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white&style=flat-square)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white&style=flat-square)](https://tailwindcss.com/)
[![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=tanstack&logoColor=white&style=flat-square)](https://tanstack.com/query)
[![vitest](https://img.shields.io/badge/vitest-3-6E9F18?logo=vitest&logoColor=white&style=flat-square)](https://vitest.dev/)
[![pnpm](https://img.shields.io/badge/pnpm-10-F6921E?logo=pnpm&logoColor=white&style=flat-square)](https://pnpm.io/)
[![Docker Compose](https://img.shields.io/badge/Docker_Compose-2-2496ED?logo=docker&logoColor=white&style=flat-square)](https://docs.docker.com/compose/)

企业级远程协作与管理平台:集中管理远程连接凭据(10+ 协议)与客户项目,内置 RBAC 权限、操作审计、实时通知、两步验证与自动备份。

- 技术形态:pnpm monorepo(3 包)+ Docker Compose 部署
- 界面语言:中文;所有 API 响应、错误消息、UI 文案均为简体中文

## 功能特性

- **连接管理**:10+ 协议注册表(SSH/RDP/VNC/ToDesk/HTTPS 等),凭据 AES-256-GCM 加密存储,一键直连(launch 端点按协议分派:.rdp 文件下载 / 命令复制 / URL 打开),标签过滤、克隆、全字段导入导出
- **项目管理**:项目/成员/角色(RBAC:owner/admin/editor/viewer),归档、转让、批量操作,归档项目连接写禁制
- **安全**:登录限流、两步验证(TOTP+恢复码,admin 可代解绑)、改密撤全部会话、helmet 全套安全头、操作审计(MFA 全族 / clone 409 等拒绝留痕)
- **实时**:WebSocket 通知(可疑 IP 告警/备份完成/成员变更),断线自动重连
- **运维**:系统监控端点(磁盘/内存)、SQLite 每日自动备份(VACUUM INTO,独立卷,保留 30 份)、Swagger API 文档(仅非生产)
- **部署**:Docker Compose 双容器(nginx TLS 反代 + Express API),`./scripts/deploy.sh` 一键部署(自动生成密钥与自签证书)

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React 19 + Vite 6 + TypeScript 5.7 + Tailwind CSS 4 + React Router 7 + TanStack Query 5 |
| 后端 | Node 22 + Express 5 + TypeScript 5.7 + Prisma 6(SQLite + WAL)+ ws + otpauth(TOTP) |
| 共享 | @remotehub/shared:协议注册表、校验函数、API/WS 契约类型(下游消费 dist,改 src 后需 build) |
| 质量 | vitest(后端 838 / 前端 370 / shared 59 用例)+ eslint + tsc --noEmit 三门 |
| 部署 | Docker Compose + nginx(TLS)+ node-cron 定时任务(备份/清理,Asia/Shanghai) |

## 项目结构

```
RemoteHub/
├── packages/
│   ├── shared/                  # 契约与协议注册表(单一真相源,双端共用)
│   ├── backend/                 # Express API(端口 3001)
│   │   ├── prisma/              # schema + migrations + seed + dev.db
│   │   └── src/
│   │       ├── routes/          # 路由+swagger 注解
│   │       ├── controllers/     # 控制器
│   │       ├── services/        # 业务(twoFactor/backup/connection/project/audit...)
│   │       ├── middleware/      # auth/audit/rate-limit/archivedWriteGate...
│   │       └── test/integration/ # 集成测试(临时 SQLite 真库)
│   └── frontend/                # React SPA(vite dev 端口 3000,生产由 nginx 托管)
│       └── src/ (components/pages/api/hooks/lib)
├── docker/                      # Dockerfile ×2 + nginx.conf(80→301,443 TLS)
├── docs/
│   ├── deploy.md                # 生产部署指南(公网 IP+自签 TLS 形态)
│   ├── backup-restore-runbook.md # 备份恢复 runbook(替换库必清 -wal/-shm)
│   ├── agents/                  # AI 协作约定(issue-tracker/triage-labels/domain)
│   └── superpowers/specs/       # 阶段设计文档(v2-master 依赖链)
├── scripts/deploy.sh            # 一键部署/更新
├── docker-compose.yml           # 双容器编排(端口 HTTPS_PORT 默认 8443)
└── implementation-notes.md      # 施工日志(每批次 Design decisions/验收证据,接手先读)
```

## 环境要求

- Node.js ≥ 22、pnpm 10(`corepack enable` 即可)
- Docker + Compose 插件(仅生产部署需要)

## 快速开始(开发)

```bash
pnpm install

# 1. 配置后端环境变量
cp packages/backend/.env.example packages/backend/.env
#    dev 最小改动:DATABASE_URL 保持 file:./dev.db;JWT_SECRET 随便改长串;ADMIN_PASSWORD 自定

# 2. 建库(新机器;已有 dev.db 时幂等 no-op)
pnpm --filter @remotehub/backend exec prisma migrate deploy

# 3. 起双栈(backend 3001 + frontend 3000;backend 缺 admin 时自动 seed)
pnpm dev
```

打开 `http://localhost:3000`,用 `admin` + `.env` 里的 `ADMIN_PASSWORD` 登录。

> backend `.env` 必需变量见 `.env.example`(DATABASE_URL / JWT_SECRET / ENCRYPTION_KEY / ADMIN_PASSWORD,缺失启动即 fail-fast)。

## 常用命令

```bash
pnpm dev        # 双栈(修复点:backend dev 已带 --env-file=.env,tsx 不自动加载 .env)
pnpm build      # shared → backend → frontend 顺序构建
pnpm test       # 全部测试(vitest 三包)
pnpm lint       # 全部 eslint

# 单包操作
pnpm --filter @remotehub/backend test
pnpm --filter @remotehub/frontend exec tsc --noEmit   # 类型门
pnpm --filter @remotehub/backend db:migrate           # 迁移(开发期)
```

**改 `packages/shared/src` 后必须先 build**:下游(backend/frontend)消费 shared 的 `dist` 而非 `src`,不 build 会得到假红/假绿。

## 生产部署(一键)

服务器(Linux + Docker)上**两条命令**,密钥、证书、数据库全自动:

```bash
git clone https://github.com/lu35548/RemoteHub && cd RemoteHub
./scripts/deploy.sh          # 默认 8443
./scripts/deploy.sh 9000     # 或部署时直接指定端口
```

脚本会:自动生成 `.env` 全部密钥与自签 TLS 证书(10 年)→ 构建并启动双容器 → 健康探针通过才报完成。**终端会打印初始 admin 密码,请立即抄走**。

完成后浏览器访问 **`https://<服务器IP>:<端口>/`**(默认 8443),自签证书首次告警点「高级→继续前往」,用 `admin` + 打印的密码登录,**立即修改密码并建议开启两步验证**。

- **端口**默认 8443(服务器 80/443 常被占用),可命令行指定(`./scripts/deploy.sh 9000`)或 `.env` 的 `HTTPS_PORT` 改;防火墙/安全组放行对应端口
- **日常更新**:`git pull && ./scripts/deploy.sh`(nginx 对入口页 no-cache,发版即生效;backend 重启期间 API 中断数十秒)
- **备份**:每日 02:00 自动备份(独立卷,保留 30 份);灾难恢复见 `docs/backup-restore-runbook.md`

更多形态(自定义 `.env` 四个值、证书信任以消除告警、将来绑域名切 Let's Encrypt)见 **[docs/deploy.md](docs/deploy.md)**。

## 文档索引

| 文档 | 内容 |
|---|---|
| `docs/deploy.md` | 生产部署(公网 IP+自签 TLS,含 Let's Encrypt 切换路径) |
| `docs/backup-restore-runbook.md` | 备份/恢复操作(含 WAL 残留清理警示) |
| `packages/backend/.env.example` | 全部环境变量及注释 |
| `implementation-notes.md` | 历史批次施工日志与裁决记录 |
| `docs/superpowers/specs/v2-master.md` | 总体设计依赖链与关键决策 |
| `.claude/CLAUDE.md` / `docs/agents/` | AI 协作约定(语言规范/issue 流程/领域文档) |

## 开发约定(要点)

- 交流、代码注释、commit message、UI 文案一律**简体中文**(技术名词与标识符除外)
- 契约改动先动 `packages/shared/src`(单一真相源),双端跟随
- 质量门纪律:`test/lint/tsc` 三门全绿才算完成;backend 全量偶发 timeout 型假红,单跑+连两验绿判定 flaky(不视为回归)
- CI 在 GitHub Actions(main push + PR 触发):install 后显式 `prisma generate`,Node 22
