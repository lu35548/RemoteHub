# Design: add-credential-vault

## Context

需求与决策基线已定稿：spec `docs/specs/2026-12-28-credential-vault.md`（宪法，14 章 + AC16）+ ADR `docs/adr/0001-credential-single-parent-cascade-blob.md` + 地图 #84 Notes。本 design 只记录实现层裁量，不重开已定决策。

## Goals / Non-Goals

- Goals：按 spec 三批次落地（A 后端核心 / B 前端 / C 接线收口），AC1–AC16 全绿
- Non-Goals：个人凭据空间、存量密码迁移、Connection 扩协议、KEY 轮换工具、tasks 之外的抽象

## Decisions

- **BLOB 存储形态**（锁死，AC8 依赖）：`encryptBuffer`/`decryptBuffer` 输出 = v1 四段 base64 字符串的 UTF-8 字节（带 `v1:` ASCII 前缀）入 Bytes 列；解析路径与文本版同构（`split(':')` + KEY_OLD 降级）。现有 `decrypt()` 以 `final('utf8')` 收尾，二进制直接复用会字节损坏——Buffer 变体是批次 A 硬前置（schema migration 之后、文件管线之前）
- **label 查重**：应用层软警告，不做 DB 唯一（SQLite NULL 不参与 `@@unique`，通用凭据恒失效；部分唯一索引不值当）
- **级联审计**：DB cascade 无应用侧逐条时机——级联数量并入 `CONNECTION_DELETE` / `PROJECT_DELETE` 的 `detail.credentialCount`（N = 项目下全部凭据数，含间接级联），不逐条落 `CREDENTIAL_DELETE`；与 #97 确认框计数同一数据源
- **错误码**：越硬顶（设置端点）与上传超限均 422 归口 `VAL_001`（现有通用输入验证码，details 携带可区分文案）
- **通知/WS**：凭据操作一律不发（揭示敏感不广播；不属 NOTIFICATION_TYPES「离线可达关键事件」定位）
- **文件上传 body limit**：大文件端点须在全局 body parser **之前**预挂专属 `express.raw`/`express.json` parser（先例：express 路由级大 limit 后挂无效，`req._body` 短路）——上传路由注册顺序是评审必查项
- **并行契约**：A/B 以 spec §3/§5/§10 字段名为契约锚点，shared 包改动归批次 A（audit 词表 + VPN_TYPES + 模板类型/校验），前端 label 映射归批次 B（依赖 A 的 shared 先落地）

## Risks / Trade-offs

- BLOB base64 化 ~33% 膨胀 → 可接受（内网工具，100MB 硬顶封住绝对值）
- A/B 并行共享工作树 → 文件所有权硬边界（A: backend+shared / B: frontend），禁 `pnpm install`、禁切分支，commit 边界 = 所有权
- 上传端点绕全局 parser 失败 → >limit 真实 body 测试锁死顺序（假绿检测）

## Migration Plan

单 migration 新增三表 + Project/Connection 反向 relation（`ADD COLUMN` 均可空/带默认，存量数据零影响）；无数据回填；回滚 = migration down 或删表。

## Open Questions

- 无（实现期新发现按「现状先例或最简原则」处理并在 PR 描述留痕）
