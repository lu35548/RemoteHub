# Change: 新增凭据保管库（credential-vault）——独立凭据实体 + 客户端包文件能力

## Why

产品当前只能存「远程连接」的密码；运维还需要保管与连接无必然绑定的机密——数据库账号、API Key、私钥、安全笔记，以及客户专有 VPN 的客户端包（安装文件 + 专用账号 + 文档）。需求 spec 已走完 wayfinder 全流程（地图 #84，独立审查清零 + 用户验收）：`docs/specs/2026-12-28-credential-vault.md`。

## What Changes

- 新实体 **凭据（Credential）**：单父挂载（`projectId` 必填 + `connectionId` 可选 = 项目通用凭据 / 连接独有附加凭据），六类类型模板（账号密码对 / API Key / 私钥 / 安全笔记 / 连接串 / 客户端包）
- 客户端包文件入库（SQLite BLOB，AES-GCM 密文，单文件上限管理员可配 20MB 默认 / 100MB 硬顶，`SystemSetting` 新表）
- 揭示权限沿用远程密码先例（owner/editor+admin，凭据级揭示 + 弹框确认 + 每次审计）；文件下载**全成员含 viewer**（用户改判）+ 逐次审计
- 附加凭据随连接级联删除；删除确认框列级联计数（与 #97 同源扩展）
- 审计五动作：`CREDENTIAL_CREATE/UPDATE/DELETE/REVEAL/FILE_DOWNLOAD`；**凭据操作不发通知、不广播 WS**（显式决策）
- UI：项目容器页双 tab（A1）、连接卡片 chips 行 + 二级凭据 Modal（A2 + 三取舍定版，原型 `prototypes/credential-ui.html` 为交互基准）
- export/import 同通道携带凭据与文件（key 指纹校验、导入端逐文件上限校验）；备份零新机制 + 完整性验收
- VPN 类型注册表新增 `CUSTOM`（专有客户端）+ 表单引导附加客户端包

## Impact

- Affected specs: `specs/credential-vault/spec.md`（新增 capability）
- Affected code: `packages/shared/src`（审计词表/VPN_TYPES/模板类型与校验）、`packages/backend`（schema migration、encryption Buffer 变体、credentialService、settings/文件端点、export/import 接线）、`packages/frontend`（容器页、chip 行、凭据 Modal、审计 label 映射）
- 非目标（Out of scope）：个人凭据空间、存量 `Connection.encryptedPass` 迁移、给 Connection 扩数据库协议、KEY 轮换工具化（独立票）
