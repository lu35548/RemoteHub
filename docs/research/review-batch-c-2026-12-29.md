# 批次 C（接线收口）独立审查报告 — 2026-12-29

审查对象：implementer C 的五 commit `d353181`（5.1 export/import）/ `89367a5`（5.2 #97 计数）/ `e114d7c`（5.3 VPN CUSTOM）/ `58b7646`（5.4 AC11 备份恢复）/ `e527d6c`（notes）。
审查轴：所有权 / spec §9 逐条 / AC11 有效性 / 5.2 计数链路 / 七条裁量 / proxy 复跑回归 / 腐蚀扫查 / 跨栈契约。

## 结论：pass

接线收口质量高：spec §9 两条定稿（Q1 软拒收 / Q2 零新机制）忠实落地，五 commit 零越权、零腐蚀残留、proxy 复跑 923+407 全绿 EXIT 亲取。唯一技术 finding 是导入端文件上限信任自报 size 的 minor 强化建议，不阻 merge。裁量 ⑤ 与 spec §11 正文存在字面落差，需 lead 签收。

## Findings

### [minor] 导入逐文件上限校验信任导出文件自报 size，不核 blob 实际解码字节数

**Location**: `packages/backend/src/services/adminDataService.ts:231-239`（`Number(f.size) > maxMb * 1024 * 1024`）
**Dimension**: Security
**Severity**: Low

**Evidence**: 上限校验只用导出文件元数据 `f.size`；`f.blob` 在事务内 `Buffer.from(blob,'base64')` 后直接入库，解码实际字节数从未与 size 对照。损坏或恶意构造的导出文件可报小 size 携带大 blob 绕过「导入方上限」语义。

**Impact**: 有限——导入是 admin 专属操作；blob 体积受上传/导入端点专属 parser（≈140mb）硬顶；blob 内容是 v1 密文无注入面。实际后果是「超上限大文件经导入旁路入库」，与上传端 422 拦截语义不对称。

**Recommended Fix**（可选，不阻 merge）: 事务内解码后加一行守卫 `if (decoded.length > maxMb * 1024 * 1024) → 拒收该文件 + warnings`，与事务前预检同文案；或立项 backlog。另注：size 字段语义是「加密前明文字节数」，blob 是密文 base64，两者本就不同值——精确对照需 decryptBuffer 后计长，成本换收益自裁。

### [minor-observation] 5.2 确认框计数读 react-query 缓存，缓存过期时可能过时

**Location**: `packages/frontend/src/App.tsx:407`（`credentialsForConnection(id).length`）
前端在确认框打开时刻读本地缓存列表过滤；后端 `countCredentialsByConnection` 是删除时刻 DB 真值。多端并发加凭据时前端 N 可能小于实际。spec AC4 口径「确认框计数 N 与实际一致」在正常单端操作下成立，属本地统计固有属性。观察记录，不要求改。

### [裁量签收项] spec §11 正文 vs AC16 落差（非代码缺陷）

spec §11 正文「并提供跳转新建附加凭据的入口」；AC16 验收口径仅「选 CUSTOM 出现客户端包引导提示」。C 裁量 ⑤ 降级为静态提示行+文字指引（「保存后在项目凭据页新建」），AC16 字面达成。技术上「新建态连接无 id 无法附加凭据」的理由成立（C notes 自述）。**需 lead 签收**该正文降级，并建议在 spec §11 补一行偏离备注或开 backlog 票。

## 七条裁量逐条裁决

| # | 裁量 | 裁决 | 依据 |
|---|---|---|---|
| ① | fileLimitMb 预检不接 settings | **合理且实为被迫** | GET settings 挂 admin 门（adminRoutes.ts:101），非 admin 读不到上限值，前端无从预检；422 兜底 + amber 引导闭环成立（CredentialModal.tsx:123,193-194，AC9/AC15 路径不破）。UX 成本：非 admin 超限上传须传完 base64 body 才收 422。后续若放宽 GET 到登录用户，前端即可接线（backlog 候选） |
| ② | ImportResult 加 credentials 计数 | **合理** | 对齐既有 projects/connections/members 计数形状，成本 3 行；审计 counts 同步补键（adminDataController.ts:53），集成测试锁 credentials=2 |
| ③ | 文件导入 deleteMany+create 快照重建 | **合理** | 原子性：deleteMany/create 均在 `prisma.$transaction` 内，任一失败整体回滚，既有文件集不受损（部分失败丢文件不成立）；幂等性：先清后建，重导文件集恒等，超限过滤在事务前完成；createdAt 可选字段缺省回落导入时刻，旧数据兼容 |
| ④ | 5.2 审计计数走 envelope | **真实** | audit.ts:192 `detail.after = redactDetail(envelope.data)`，deleteConnection 返回 `{id, credentialCount}` 自动入 detail.after（clonedFrom 先例同通道）；计数在 delete **之前**取（cascade 后数不到，正确）；集成测试断言 detail.after.credentialCount=2 实证 |
| ⑤ | 5.3 CUSTOM 静态提示行 | **可接受，需签收** | AC16 字面达成；「跳转入口」因新建态无 id 不可行，理由成立；见上「裁量签收项」 |
| ⑥ | 5.4 恢复对照独立客户端直查 | **合理，未绕过被测路径** | AC11 验的是数据完整性非服务恢复；基线经真实 API（reveal/download）记录，恢复后 DB+decrypt/decryptBuffer 对照等价；揭示/下载端点语义由 vault 套件另行覆盖。VACUUM INTO 字节级快照下「密文字面恒等」隐含成立，测试另加明文 canary 双锁 |
| ⑦ | 重 IO 用例显式 timeout | **合理** | 默认 5s 对 2MB blob JSON 往返/导入事务不够（notes 实录 274s 判死），30–120s 显式声明是集成测试标准做法 |

## proxy 复跑数字（EXIT 亲取，rtk proxy 直跑）

- backend: `pnpm exec vitest run` → **62 files / 923 passed (923)，BACKEND_EXIT=0**（log: %TEMP%/c-review-backend.log）
- frontend: → **34 files / 407 passed (407)，FRONTEND_EXIT=0**（log: %TEMP%/c-review-frontend.log）
- 已知 flaky 基线（WS/schema/vault 大 body 连锁超时）本轮**零失败**，无需单跑定性；前端含 B 修复 544daad 全部用例（M7 chip 顺序/双 tab 等），回归面完整——C 未触碰 credentialQueries.ts / CredentialModal.tsx

## 腐蚀扫查结论

12 个改动文件全量过目（adminDataService 全文 + 3 个测试套件全文 + 其余 diff 逐行 + implementation-notes 尾部抽查）：中文标识符零乱码、无拼音化、无伪标签、无尾部烂尾。C 自报 4 起腐蚀事故（伪类型 ExportMemberRoleFix / 锚点替换真代码 / 重复警示行 / 死代码）均有当场回查记录且本轮未现残留——notes 记录与实况吻合。

## 正面确认清单

1. 所有权干净：五 commit 仅触碰 backend(5)/frontend(5)/shared(1)/implementation-notes.md，无 openspec/docs-research/原型目录越界
2. §9.1 密文原样：payload 密文直传（adminDataService.ts:82）、blob=「v1 四段串字节」再 base64（:87），零重加密；导出审计只记 counts，密文不入审计行（集成测试锁定）
3. §9.2 上限校验复用 `getCredentialFileMaxMb`（credentialService.ts:269，含 NaN 守卫）非自造；软拒收放事务前与 assertImportable 硬校验分层清晰；warnings 四要素（label/文件名/大小/上限值）与 §9.3 文案口径一致
4. 旧导出文件无 credentials 键兼容（=零凭据）有专测；AC6 跨 KEY 422 零写入有 count 基线断言且指纹门在事务前
5. AC7 全链：超限文件拒收（列表断言仅剩未超限件）+ sha256 字节级对照 + API 可下载可揭示三重收口；造超限文件绕上传 422 直插 DB 的手法正确（测导入语义非上传语义）
6. 5.2 三段对齐：service 返回值→envelope→前端确认框 N=0 隐藏行；前端 `credentialsForConnection`（App.tsx:178）与后端 `countCredentialsByConnection`（credentialService.ts:387）同口径（connectionId 等值过滤）；v1 文案零改动不破既有用例
7. 5.4 AC11 全链真走：BACKUP_DIR import 期前置→API 造数记基线→backupService.createBackup（零生产代码改动）→业务清库归零断言→断开 server+test 双连接→删主库+-wal/-shm/-journal→copyFileSync 顶回→独立 PrismaBetterSQLite3 三点对照（行集+FK 宿主/decrypt 明文 canary/sha256+Buffer.equals 双锁）
8. AC16 组件测试出现/消失双向断言；App.test mock factory 同步扩展（state.credentials，防「No export defined」代际坑）
9. 跨栈契约完好：CUSTOM 消费批次 A shared 枚举（dist 已核）；确认框消费 B 既有 credentialsForConnection 数据源；事件流/credentialsPath 未被触碰
