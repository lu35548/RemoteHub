# 批次 A（后端核心）独立审查报告——2026-12-29

审查者：批次 A 独立审查 agent（重跑）
对象：`c83ee4a`（1.1 shared）/ `4d014c9`（1.3 encryptBuffer）/ `f080900`（1.2 migration）/ `0251135`（1.4-1.6 service+端点）/ `85436a0`（notes）/ `ed0b58a`（updateCredential 双保险）
分支：`feat/credential-vault`

## 结论

**needs-rework**——加密/审计程序化落行/migration/词表/权限路由质量过硬，但存在 1 个 blocker：**凭据资源归属校验全链缺失（IDOR）**，跨项目越权读写删揭示机密面；另有归档写禁制缺口、删除文件审计快照失真、下载审计断链三个 major。均修法便宜，修复后可合流。

## Findings

### [Blocker] B1 凭据资源归属校验全链缺失（IDOR 跨项目越权）

**Location**: `packages/backend/src/services/credentialService.ts:60-68,143-225,231-236,240-250,283-316,321-336,339-343`
**Dimension**: Security

所有按 credentialId/fileId 定位的资源从不校验「资源.projectId === URL :id」。中间件（projectRole.ts:27-31）用 **URL 的 :id 项目**查成员资格，service 用 **credentialId/fileId** 查资源——两者解耦：P1 项目 editor 持有 P2 项目凭据的 uuid 即可：

- `GET /api/v1/projects/P1/credentials/<P2凭据id>` → 读 P2 凭据详情
- `POST .../<P2凭据id>/reveal` → **揭示 P2 凭据机密明文**
- `POST .../<P2凭据id>/files` → 向 P2 凭据上传文件（写越权）
- `GET .../files/<P2文件id>` → **下载 P2 文件明文**
- PATCH/DELETE 同理（改/删 P2 凭据）

影响 7 个端点（列表除外——按 projectId 查询安全）。唯一防线是 uuid 不可猜（安全靠模糊）。集成测试零跨项目负例；「文件不属于该凭据路径 → 404」用例标题与实现不符——生产行为实为 200 成功下载（downloadCredentialFile 只按 fileId 查，无视 credentialId）。

对比先例：connection 域的 projectRoleMiddleware 走 connections 分支时**以资源 id 反查 projectId**（projectRole.ts:30-39）——本项目对「资源归属=权限锚点」有既定标准，凭据域解耦即为缺口。

**修法**（一次闭环）：
1. service 各函数补 projectId 参数（controller 传 `req.params.id`）；
2. get/update/delete/reveal/upload：查到 row 后 `if (row.projectId !== projectId) throw createAppError('CRED_002')`（404 化不泄漏存在性）；
3. download/delete file：join credential 查 projectId，不匹配 → CRED_003；
4. 集成测试补跨项目负例（P2 凭据 uuid 访问 → 404）。

### [Major] B2 归档项目凭据写禁制缺口（裁量⑥）

**Location**: `packages/backend/src/routes/credentialRoutes.ts`（九条路由零 gate 挂载）
**Dimension**: Architecture / Security

archivedWriteGate（批 13b）只挂 connectionRoutes 四写端点（connectionRoutes.ts:130/211/249/377），凭据写端点零挂载——归档项目凭据仍可 create/update/delete/upload/deleteFile 成功。域不变量「归档=只读」被凭据面绕过：同一归档项目连接写 409 CONN_007、凭据写 201——同项目两域行为分裂。spec/design/tasks 均未提凭据域归档门（A 自报挂 OQ 正确）。

**修法**（lead 倾向补 gate，我支持）：写凭据版 gate——params.credentialId 反查 credential.projectId → projectStatusOf → archived 409（错误码新 CRED_004 或复用 CONN_007 语义；create 场景从 body.projectId 取）。备选：service 层 create/update/upload/delete 校验 project.status。集成测试补归档负例。

### [Major] B3 deleteCredentialFile 审计 before/after files 摘要失真（测试盲区同根）

**Location**: `packages/backend/src/services/credentialService.ts:328`
**Dimension**: Testing / Architecture

`deleteCredentialFile` 重读凭据 `findUnique({ where: { id } })` **无 include files** → row.files undefined：
- before 快照 `filesOf(credential)`=[] + 被删文件 = 只剩被删文件（**缺其余现存文件**）；
- after 快照 `if (row.files)` 为假 → **无 files 键**。

同款路径 uploadCredentialFile 正确（credential 带 filesInclude() 读）。单测「deleteCredentialFile：成功」断言 before 含被删文件恰好绿——因 mockCredentialRow 塞了 `files: []`，而生产 findUnique 无 include 的真实行**没有 files 键**：mock 形状失真掩盖生产 bug（mock-real-runtime-shape 教训翻版）。集成测试只断言 reason 含文件名，抓不到快照失真。

**修法**：删除前 `findUnique({ where: { id }, include: filesInclude() })`，after = toAuditSnapshotWithFiles(credential, filesOf(credential).filter(f => f.id !== fileId))；mock row 改为无 files 键（贴真实形状）。

### [Major] B4 下载审计凭据维度断链（裁量⑦）

**CREDENTIAL_FILE_DOWNLOAD**: `resourceId=fileId`（文件级粒度本身可辩护），但 detail `{ filename, size }` **无 credentialId** → 从审计行无法回溯所属凭据，凭据→下载历史断链。spec §10 表格 resource 列字面「credential / id」应为 credentialId。修法一行：detail 补 credentialId（controller 里 req.params.credentialId 现成）。

### [Minor] B5 403 不落行 vs 域语言张力

CONTEXT.md 审计域语言「含成功与失败（谁试图做什么）」vs 实现触发点=成功（403 viewer 揭示未遂不落行）。spec §10 字面（触发点=「揭示端点成功（每次一条）」）合规 + adminRoutes export 403 先例一致 → **可接受维持**。但揭示未遂正是安全价值最高的审计事件（侦察信号）——建议程序化补 failure 行（import 403 留痕先例同构）或挂 OQ 交用户拍板。

### [Minor] B6 getCredentialFileMaxMb NaN 穿透

`Math.min(Math.max(1, v), 100)` 对 NaN 恒 NaN → 上限失效（仅剩 140mb parser 物理封顶）。正常路径写不进坏值（set 端校验整数），属防御代码意图失效。修法：`Number.isFinite(v)` 守卫回默认 20。

### [Minor] B7 Express 5「参数段永不命中」系误诊（注释/断言固化伪结论）

我以最小 repro 实测 Express 5.2.1（本仓 lockfile）：`app.use('/api/v1/projects/:id/credentials/:credentialId/files', express.json({limit:'140mb'}))` **正常命中**，33MB body 三连 200；router 挂载 `/api/v1/projects/:id/credentials` 参数传递正常。server.ts:56-61 注释「参数段永不匹配，实测恒 413」是误诊（当时实测方法/环境缺陷未定位）；函数式挂载功能无害可保留，但伪结论已固化进注释 + 集成测试静态断言（354-359）+ 持久 memory（我已修正 memory）。修法：订正注释为「后挂无效→预挂必要」（真坑，body 流被全局 parser 消费）；静态断言可保留（锁当前形态）但前提应改。

### [Nit] 杂项

- uploadFile 手写 422 envelope（controller.ts:111）vs createAppError 统一归口，风格不一致（形状一致无行为差）。
- 集成测试 console.log(`MEM ...`) 调试残留（两处）。
- SYSTEM_CONFIG_CHANGE 落 resource='credential' + resourceId=key：与 adminDataService.writeSystemAudit resource='system' 先例不同构，但 spec §10 尾注未定 resource，'credential' 可辩护——记录在案即可。
- SENSITIVE_FIELDS 无 key/pem/content/connectionString/passphrase 单字段键：当前 writeCredentialAudit 调用链 detail 全元数据快照 + payload 整包键已覆盖，安全；纵深提示：未来往 detail 塞单字段机密不会被 redact。
- 揭示走 getCredential + revealCredential 两次串行 findUnique（非事务，毫秒级不一致窗口）——可接受。

## 七条裁量逐条裁决

| # | 裁量 | 裁决 | 理由 |
|---|---|---|---|
| ① | 审计程序化落行不走 auditMiddleware | **合理** | 揭示响应含机密、FILE_DOWNLOAD 是 Buffer 流、UPDATE detail 形状精确——三理由全部实锤；形状与 writeSystemAudit 先例逐字段同构（redactDetail/maskIp/ua 截断/失败不传播）；403 不落行=知情代价（→B5） |
| ② | 上传 base64 JSON + 专属 140mb parser 预挂 | **合理** | admin/import 先例同构；140mb=133MB 膨胀+壳余量已核；真坑（后挂无效）应用正确 |
| ③ | Express 5 函数式挂载 + 非静态断言锁死 | **功能无害，前提误诊** | 「参数段永不命中」实测证伪（见 B7）；函数式挂载可保留，注释须订正 |
| ④ | decryptBuffer 入口 isBuffer 归一 | **合理** | Prisma Bytes=Uint8Array 是真实运行时形状，零拷贝归一 + buffer 单测覆盖 |
| ⑤ | 25MB 真实 body 替换 >141MB | **合理** | 25MB 用例锁预挂顺序有效（parser 未预挂必 413≠201 红）；>140mb 413 路径由全局 error handler 兜底无专项用例——可接受 |
| ⑥ | 归档项目凭据写禁制缺口 | **需改（major）** | 见 B2；支持 lead 倾向补凭据版 gate |
| ⑦ | 下载审计 resourceId=fileId | **需改（一行）** | 粒度可辩护，detail 必须补 credentialId（见 B4） |

## proxy 复跑数字（亲取 EXIT 码）

- **backend 全量**：899 用例（A 报 898 + ed0b58a +1 对上），**6 红 EXIT=1**——全部 timeout/资源型（schema.test 3 个 timeout 247s/230s/55s + vault 集成 3 连锁「Listen called more than once」）；**单文件复验 vault 20/20 EXIT=0、schema 10/10 EXIT=0** → 全部并发资源型 flaky，非回归。全量耗时 1840s 系本机审查期负载放大。
- **shared 全量**：76/76 EXIT=0（validators.test 54 用例）。
- 腐蚀扫查：十个新改文件尾抽查 + 占位 token/中文标识符 grep 零命中。

## 正面确认清单

- 所有权审计：六 commit 仅 `packages/shared/**` + `packages/backend/**` + `implementation-notes.md`，零越界（frontend 零触碰）
- 加密：encryptBuffer/decryptBuffer 与文本版四段形态/KEY_OLD 降级逐行同构；buffer 单测含「文本 decrypt() 能解 blob」互解验证 + 损坏/版本/零长度用例
- migration SQL 与 schema.prisma 与 spec §3 逐项一致（三表/FK cascade/三索引），纯新增零存量影响；Project/Connection 反向 relation 在位（schema.prisma:97/144）
- 权限矩阵 §5 路由逐格对齐（列表/详情/下载 viewer+、写/揭示 editor+、admin 直通、非成员 403）
- 机密不入审计链路成立：detail 全元数据快照 + redactDetail(payload 键) 兜底 + 集成断言 not.toContain('sk-VERY-SECRET-KEY')
- label 软查重 §3.5（trim + excludeId + NULL 语义正确）、级联计数函数、settings 1-100 双重校验、swagger Credentials 9 ops、appError CRED_002/003、prismaMock 三 model 接线
- ed0b58a 双保险逻辑闭环（rejects + update 未触达 + 同型放行三断言）
- 前端 credentialQueries.ts（544daad）已对齐批次 A 端点契约（嵌套路径/无 /download 后缀），批次 C 联调劈叉风险消
- 腐蚀扫查零命中（token 形态/文件尾/中文标识符）

## 已做的记忆修正（审查者职责内）

持久 memory `express5-app-use-param-path-noop` 核心断言被实测证伪——已改写为「已证伪反转」版（三连 200 实测配方 + 真坑/伪坑区分），MEMORY.md 索引同步。仓库代码未动（只审不改）。

---

# 复审节（2026-12-29，commit 8bd597e）

## 结论：**pass**——七条 findings 全部 fixed，flaky 定性可信，无 new-issue（两条 nit 备注不阻塞）

## 逐条裁决

| # | finding | 裁决 | 证据 |
|---|---|---|---|
| 1 | B1 IDOR | **fixed** | service 七函数归属校验（credential 侧 row.projectId!==projectId → CRED_002；file 侧 join credential 三态同码 CRED_003——不存在/不属于该凭据路径/跨项目）+ controller 七 handler 传 req.params.id + 顺带修复「同项目跨凭据下载恒 200」（集成负例 credA 文件经 credB 路径 404 + 正常路径 200 双断言）。集成负例真覆盖七端点（详情/揭示/PATCH/DELETE/上传/下载/删文件全 404），canary 有效：P2-FILE-CANARY not.toContain 断言 + CRED_002/CRED_003 同码不泄露存在性 |
| 2 | B2 归档 gate | **fixed** | ensureProjectWritable 服务层（credentialService.ts:429-433）五写函数挂载（create/update/delete/upload/deleteFile），409 CRED_004 域化文案（appError「项目已归档，凭据不可变更」），判定 === 'archived' 与 archivedWriteGate 严格同构、项目缺失放行；集成负例含 **admin 不豁免**（adminApi.create → 409）+ 归档读四端点 200 正控制（列表/详情/揭示/下载，含 ARCHIVED-CANARY 揭示与文件字节等价）。先 404 归属后 409 状态顺序正确（无权者不泄露归档态） |
| 3 | B3 审计快照 | **fixed** | deleteCredentialFile 重读带 filesInclude()，before=剩余+被删（删除前全量）、after=按 id 过滤真实剩余；单测断言 toEqual([{keep},{gone}])/([{keep}]) 锁死语义；mockCredentialRow 改无 files 键真实形状（需 files 用例显式扩展） |
| 4 | B4 下载审计断链 | **fixed** | detail 补 credentialId，集成断言 expect(detail.credentialId).toBe(credId) |
| 5 | B5 权限拒绝落审计 | **fixed** | credentialDenyAudit 新中间件（auth→denyAudit→projectRole 顺序），res 'finish' 判 403 后**自查 member**（实现属实——不依赖 projectRole 内部状态），detail {attempted, role} 无机密；七条路由挂载（upload/deleteFile 复用 CREDENTIAL_UPDATE 与成功行同 action）、列表/详情确不挂；无双计（403 时 controller 不执行，成功行只来自程序化路径；404/409 不触发）；集成断言真实：vi.waitFor 恰一条 failure 行 + attempted='reveal' + role='viewer' + userId truthy + sk-B5-DENY-CANARY not.toContain；create 无凭据 id 时 resourceId 兜底 projectId 合理 |
| 6 | B6/B7 | **fixed** | Number.isFinite 守卫 + NaN 负例单测（value:'abc' → 20）；server.ts 注释伪结论清除（「旧注释已实测证伪」+真坑表述准确），静态断言本体保留（锁当前形态，无害）且注释同步订正 |
| 7 | flaky 定性 | **可信** | 我两轮独立全量：第一轮 899 用例 6 红（schema 3 timeout + vault 3 连锁）、第二轮 911 用例 5 红（WS 断言红 + vault 3 连锁 + schema 1 timeout），**失败集合跨轮漂移**（schema 红的用例换了、WS 红上轮绿本轮红）；三文件单跑复验全 EXIT=0（vault 25 / schema 10 / ws.pipeline 16）。fixer 撞的 WS 红（广播路由 SYSTEM_ALERT）被我第二轮独立复现且单跑转绿——「WS 资源型 flaky」结论成立；其 stash 往返操作无落盘证据可核，但结论被独立复现支撑 |
| 8 | 所有权 | **合规** | 8 文件全 `packages/backend/**`（含新 middleware/credentialDenyAudit.ts），零越界；notes（fixer [2026-12-29] 段）留工作树未 add——符合「commit 仅 backend」边界，lead 收口处置正确 |

## 复跑数字（亲取 EXIT）

- backend 全量 ×2 轮：911 用例 5 红 EXIT=1（WS 1 + vault 3 连锁 + schema 1 timeout）——失败集合漂移 + timeout/竞态/连锁型；单文件复验 vault 25/25、schema 10/10、ws 16/16 全 EXIT=0 → 非回归
- 单测 39 用例（commit message 口径 36，实际 39 全绿）；tsc EXIT=0、eslint EXIT=0（本轮补跑，上轮审查未跑的两门）
- 腐蚀扫查：fixer 自报 8 起事故的八个文件 grep 零残留 + 尾部抽查干净

## nit 备注（不阻塞，可随批 C 或忽略）

- credentialDenyAudit 的 member 查询（findUnique）失败时外层空 catch 静默——writeCredentialAudit 内部失败有 logger.error，但 member 查询本身失败无日志（少一条诊断线索；行不落是正确失败语义）
- 禁用用户 403（AUTH_005）同落 denyAudit 行——注释自报的设计，安全语义合理，记录在案
