# 凭据存储泛化 Spec（credential vault）

**版本**: v1.0-draft
**日期**: 2026-12-28
**状态**: 待用户验收（验收后可立项；本文档不建 tasks.md，立项与拆票是用户后续动作）
**决策基线**: [wayfinder 地图 #84](https://github.com/lu35548/RemoteHub/issues/84) Notes（grilling 四轮 + 定稿轮七决策，全部已定，本文档直接继承不重开）· [ADR 0001](../../docs/adr/0001-credential-single-parent-cascade-blob.md)（单父挂载/级联删除/BLOB 入库）· [#86 定稿评审](https://github.com/lu35548/RemoteHub/issues/86)（六个次级决策，答案已在 #84 定稿轮锁定）
**交互基准**: `prototypes/credential-ui.html`（分支 `prototype/credential-ui`，UI 已实机拍板：#85 三取舍）
**术语来源**: [CONTEXT.md 凭据体系节](../../CONTEXT.md)——凭据 / 通用凭据 / 附加凭据 / 揭示 / 客户端包，本文档不造新词
**现状锚点**: 文中 file:line 均为 2026-12-28 工作树真实形状

---

## 1. 概述与目标

### 1.1 产品定位

RemoteHub 现状只管「远程连接」一种机密（`Connection.encryptedPass`）。客户运维团队的实际机密面更宽：客户专有 VPN 的安装包 + 专用账号密码 + 文档、数据库连接串、第三方 API Key、运维私钥、临时安全笔记。本次泛化引入独立实体**凭据（Credential）**，作为项目的机密保管扩展——权限模型、揭示口径、审计体系、加密通道全部沿用现有先例，不发明新机制。

### 1.2 一个实体两种挂法

- **通用凭据**：`projectId` 必填 + `connectionId` 为空，项目成员按角色可见。
- **附加凭据**：`projectId` 必填 + `connectionId` 挂唯一一条连接，随该连接级联删除。

需多连接共用 → 提升为项目通用凭据（编辑改挂靠即完成提升），不做多对多。

### 1.3 非目标（Out of scope，#84 已否决，不得重开）

1. **个人凭据空间**（不挂项目仅自己可见）——权限模型新维度，Q8 否决；一切凭据必挂项目。
2. **存量 `Connection.encryptedPass` 迁移进凭据体系**——连接密码语义不同，原样保留不迁移。
3. **给 Connection 扩数据库协议**（mysql/postgres 等协议值）——数据库机密走「连接串」凭据或附加凭据表达，Connection 实体不动。

另：ENCRYPTION_KEY 轮换为独立常规票不进主线（定稿 Q7）——主线只承诺现有 KEY_OLD 双 key 兼容机制（`encryption.ts:22-25` 降级读）不被破坏。

---

## 2. 术语（沿 CONTEXT.md，零新增）

| 术语 | 定义 | Avoid |
|---|---|---|
| **凭据（Credential）** | 独立于远程连接的机密条目实体，单父挂载：必挂项目，可选附加到唯一一条连接 | 把连接密码当凭据（`Connection.encryptedPass` 语义不变） |
| **通用凭据** | 只挂项目的凭据，项目成员按角色可见 | 公共凭据（无全局作用域） |
| **附加凭据** | 挂在唯一一条连接下的独有凭据，随该连接删除而级联删除 | 共享附加（多连接共用 → 提升为通用凭据） |
| **揭示** | 查看凭据机密明文的动作——权限同远程密码口径（viewer 不可见明文），每次揭示落审计 | 查看（无敏感语义暗示） |
| **客户端包** | 六类凭据模板之一：多文件 + 说明 + 可选账号密码；头号用例是客户专有 VPN | 附件（不做任意类型的通用附件机制） |

---

## 3. 数据模型

对照 `packages/backend/prisma/schema.prisma` 现状风格（uuid 主键 / `@map` snake_case / `@@index` 显式声明 / FK 显式 `onDelete`）：

### 3.1 Credential

```prisma
model Credential {
  id           String   @id @default(uuid())
  projectId    String   @map("project_id")          // 必填：单父挂载（ADR 0001）
  connectionId String?  @map("connection_id")       // 可选：空 = 通用凭据
  type         String                                // 值域 CREDENTIAL_TYPES（§3.4 六类）
  label        String                                // 名称（明文，列表可见可查询）
  username     String?                               // 明文元数据（沿 Connection.username 先例：账号名非机密）
  notes        String?                               // 明文说明（客户端包 = 安装/使用说明；各类型通用可选）
  downloadUrl  String?  @map("download_url")         // 超限大文件下载链接（UI 仅客户端包模板渲染，数据列通用）
  payload      String                                // AES-256-GCM v1 密文：per-type 机密字段整包 JSON（§4）
  createdBy    String   @map("created_by")
  updatedBy    String   @map("updated_by")
  createdAt    DateTime @default(now()) @map("created_at")
  updatedAt    DateTime @updatedAt @map("updated_at")

  project    Project          @relation(fields: [projectId], references: [id], onDelete: Cascade)
  connection Connection?      @relation(fields: [connectionId], references: [id], onDelete: Cascade)
  files      CredentialFile[]

  @@index([projectId])
  @@index([connectionId])
  @@index([projectId, type])
  @@map("credentials")
}
```

- `Project` / `Connection` 模型各补反向 relation（`credentials Credential[]`），对齐现有 `Project.connections` 写法。
- 索引依据「可查询字段勿藏 JSON 列」约定：`projectId`（容器页凭据 tab 过滤）、`connectionId`（连接卡片 chip 取附加凭据）、`[projectId, type]`（按类型过滤）均需 where 查询，故全部独立列 + `@@index`。

### 3.2 CredentialFile（客户端包的多文件承载）

```prisma
model CredentialFile {
  id           String   @id @default(uuid())
  credentialId String   @map("credential_id")
  filename     String                                // 明文（文件名非机密，下载/列表需要）
  size         Int                                   // 明文字节数（加密前；上限校验与展示用）
  blob         Bytes                                 // AES-256-GCM v1 密文（二进制变体，§4.3）
  createdAt    DateTime @default(now()) @map("created_at")

  credential Credential @relation(fields: [credentialId], references: [id], onDelete: Cascade)

  @@index([credentialId])
  @@map("credential_files")
}
```

独立表而非 Credential 内嵌数组列的理由：客户端包 = **多文件**（Q6/Q10/Q11），SQLite 列无数组类型；FK `onDelete: Cascade` 使文件随凭据删除自动级联（删除语义 §8 零额外代码）。

### 3.3 SystemSetting（定稿 Q4：key/value 最小形）

```prisma
model SystemSetting {
  key       String   @id                              // 如 'credential_file_max_mb'
  value     String                                    // 字符串存储，消费方自行转型
  updatedBy String?  @map("updated_by")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("system_settings")
}
```

首键 `credential_file_max_mb`（int，单位 MB）：缺行时默认 **20**，允许范围 **1–100**；**硬顶 100MB admin 也不可越**——设置端点拒绝 >100，上传端点按 `min(配置值, 100)` 双重校验（防御性，防未来出现绕过设置端的写入口）。两处越顶/超限均 422 归口 `VAL_001`（错误码裁量见 §7.1）。settings 存储按最小形做，未来设置变多再泛化（#84 Not yet specified 已锁）。admin 专属读写端点按 key 硬编码文件上限一项，**不做通用 KV CRUD**。

### 3.4 六类模板与 payload 字段定义（Q6+Q10+Q11）

`CREDENTIAL_TYPES = ['PASSWORD_PAIR', 'API_KEY', 'PRIVATE_KEY', 'SECURE_NOTE', 'CONNECTION_STRING', 'CLIENT_PACKAGE']`（shared enums，label/icon 对齐原型 `prototypes/credential-ui.html:549-556`）。

`payload` 为 per-type 机密字段**整包 JSON** 加密后的密文字符串。shared 定义类型判别联合（如 `CredentialPayload`），各类型字段：

| type | 明文列承载 | payload 机密字段（加密整包） |
|---|---|---|
| `PASSWORD_PAIR`（账号密码对） | `username`（可选） | `{ password }` |
| `API_KEY`（API Key·令牌） | `username`（可选，账号/归属标识） | `{ key }` |
| `PRIVATE_KEY`（私钥 PEM） | `label`（密钥名） | `{ pem, passphrase? }` |
| `SECURE_NOTE`（安全笔记） | `label`（笔记标题） | `{ content }` |
| `CONNECTION_STRING`（连接串） | `label`（实例名） | `{ connectionString }`（整串加密，展示同走揭示审计） |
| `CLIENT_PACKAGE`（客户端包） | `username`（可选）/ `notes`（安装/使用说明）/ `downloadUrl` | `{ password? }`（可选专用账号密码）；文件走 CredentialFile |

- 切分口径：**账号名/名称/说明/链接 = 元数据（明文列，viewer 可见可查询）；口令/密钥体/私钥/笔记内容/连接串 = 机密（payload 加密）**。沿 `Connection.username` 明文 + `encryptedPass` 加密的现状先例。
- 切换模板清空已填值（原型行为：不保留旧类型已填值）。
- 凭据类型**枚举值以本 spec 为准**（`PASSWORD_PAIR` / `API_KEY` / `PRIVATE_KEY` / `SECURE_NOTE` / `CONNECTION_STRING` / `CLIENT_PACKAGE`），不照抄原型 HTML 内部 key（原型 `SAFE_NOTE` / `PASSWORD` / `CONN_STRING` 等是演示命名）。
- 明确不做（#84 Not yet specified，勿在新票重开）：OTP/TOTP 种子只存不算（凑合安全笔记）；机密键值集（.env 块）等真实需求出现再毕业。

### 3.5 label 重名（起草裁量）

不做 DB 级唯一约束，应用层同挂靠（`projectId + connectionId` 相同）下重名给非阻断警告。理由：SQLite 中 NULL 不参与唯一冲突——`@@unique([projectId, connectionId, label])` 对通用凭据（`connectionId = NULL`）恒失效，需部分唯一索引兜底，复杂度不值；对齐「最简」。对比：`Connection` 的 `@@unique([projectId, name])`（schema.prisma:142）可保留不动。

---

## 4. 加密边界

### 4.1 通道复用

payload 与文件 BLOB 均 **AES-256-GCM v1 格式**（`v1:iv:ct:tag` base64，`packages/backend/src/utils/encryption.ts:27-33`），同一 `ENCRYPTION_KEY`，`KEY_OLD` 降级读兼容原样生效（`encryption.ts:35-58`）。主线不破坏该机制（定稿 Q7）。

### 4.2 payload（文本）

直接复用现有 `encrypt()` / `decrypt()`——payload 是 JSON 字符串，与 `encryptedPass` 同族。

### 4.3 文件 BLOB（二进制，起草发现的实现前置）

现有 `decrypt()` 以 `decipher.final('utf8')` 收尾（`encryption.ts:48`），**只适合文本**；二进制文件直接复用会字节损坏。须在 `utils/encryption.ts` 新增二进制变体 `encryptBuffer()` / `decryptBuffer()`：同 ALGORITHM / IV_LENGTH / 同一 `getKey()` + `getOldKey()` 降级路径，输入输出为 Buffer，`final()` 不带 utf8 编码。

**BLOB 存储形态锁定：v1 四段 base64 字符串的 UTF-8 字节**（带 `v1:` ASCII 前缀，即 `Buffer.from(四段串, 'utf8')` 入 Bytes 列）——最简实现；AC8 的「blob 含 `v1:` 格式密文」可直接做字节级断言；解析路径（`split(':')` + KEY_OLD 降级重试）与文本版同构。代价：base64 化致 BLOB 约 33% 膨胀，可接受（内网工具，文件 100MB 硬顶已封住膨胀绝对值上限）。

时序：硬前置——schema migration 之后、文件管线之前（§13 批次 A）。

### 4.4 key 指纹参与校验

导出文件携带 `getKeyFingerprint()`（SHA-256 前 8 hex，作用于 base64 解码后 32 字节，`encryption.ts:12-20`）；导入端不匹配即 422 VAL_001 拒绝——凭据数据走**同一道门**（§9），跨 KEY 明文中转范围外（现状口径不变）。

### 4.5 明文/密文清单（对照「可查询字段勿藏 JSON 列」约定）

| 明文列（可查询/列表可见，含 viewer） | 密文（揭示门槛后可见） |
|---|---|
| `Credential.type` / `label` / `username` / `notes` / `downloadUrl` / 挂靠 / 时间戳 / createdBy·updatedBy | `Credential.payload`（全部机密字段整包） |
| `CredentialFile.filename` / `size` | `CredentialFile.blob`（文件全量密文，下载时服务端解密输出） |

审计 `detail` 一侧同口径：**机密值 / payload 内容 / BLOB 内容永不入审计**（§10）。

---

## 5. 权限矩阵

`admin` = 全局 admin 直通（对齐现有 projectRole 语义：`connectionService.ts:219-227` admin 全权、owner/editor 次之、viewer 最小）。**揭示口径 = Q7 沿用现状先例**（远程密码：`includeEncryptedPass = owner || editor`）；**文件下载 = 定稿 Q6 用户改判：文件 ≠ 机密值，全成员含 viewer**，但每次下载落审计。

| 操作 | viewer | editor | owner | admin（非成员直通） | 审计 |
|---|---|---|---|---|---|
| 列表 / 元数据可见（含 chip、Modal 元数据区） | ✓ | ✓ | ✓ | ✓ | — |
| **揭示明文**（弹框确认含审计提示，§6.3） | ✗（不渲染揭示入口） | ✓ | ✓ | ✓ | `CREDENTIAL_REVEAL` |
| **文件下载**（客户端包） | ✓ | ✓ | ✓ | ✓ | `CREDENTIAL_FILE_DOWNLOAD` |
| 新建 / 编辑 / 删除凭据（含挂靠变更、文件增删） | ✗ | ✓ | ✓ | ✓ | `CREDENTIAL_*` 对应动作 |

- 路由门沿现有 `projectRole()` 中间件模式：列表/下载挂 `viewer`，写操作挂 `editor`，揭示挂 `editor`（admin 直通）。
- 编辑可变更挂靠（通用 ↔ 附加，项目内；`projectId` 本身不可改，跨项目移动 v1 不做）——此即 Q4「需多连接共用 → 提升为通用凭据」的实现通道。

---

## 6. UI 信息架构

### 6.1 项目容器页（A1 拍板）

项目从过滤器升级为**容器页**：选中项目后主区 = 项目工作台，含「连接」「凭据」两 tab。凭据列表宿主 = 项目容器页凭据 tab（**通用凭据**列表 + 「新建凭据」入口）。依据：静态审计 #88（项目现仅过滤器、凭据零挂点）+ 实机走查 #89 确认。

### 6.2 连接卡片 chip 行（A2 + 三取舍定版）

- 位置：**tag 行之后**（`ConnectionCard.tsx:304-312` tags 渲染块的下一个区块）——三取舍之一，实机拍板。
- 内容：该连接的**附加凭据** chip，1~3 个全显（类型图标 + label），超出折叠 `+N`。
- 点击 chip → 打开**二级凭据 Modal**（查看/揭示/编辑）。不内联展开（卡片 320×376px 密度临界，#88 投影结论）。
- chip/折叠 UI 须实机前台验证操作习惯与视觉密度，必要时单独优化适配（A2 附加条件）。

### 6.3 凭据 Modal（二级）

交互基准 = `prototypes/credential-ui.html`（已实机拍板，实现照抄交互不照抄样式）：

- **六类模板表单**：类型切换重排表单字段（§3.4 字段定义），切换不保留旧类型已填值。
- **揭示流**（三取舍之二、之三）：揭示按钮（权限内可见）→ **确认弹框**，文案含「揭示操作将记录审计日志」提示 → 确认后**凭据级一次揭示全部机密字段** + 落**一条** `CREDENTIAL_REVEAL` 审计；已揭示态显示「本次操作已记录审计日志（操作者 · 时间 · 凭据）」。
- **客户端包文件区**：文件列表（文件名 + 大小 + 下载按钮）+ 上传 dropzone；超限拦截 = **amber 引导**而非死报错——拦截提示 + 聚焦「下载链接（超限大安装包）」字段引导填写官方下载地址（原型 `credential-ui.html:912-914` 已拍板该交互）。原型假上传换真上传的实施要点见 §7。
- **viewer 视角差异**：元数据区 + 文件列表（含下载按钮）可见；机密字段区不渲染揭示按钮，显示 viewer-lock 提示「仅可见元数据，揭示明文需 editor 及以上权限」（原型 `credential-ui.html:879`）。

---

## 7. 文件管线

### 7.1 上传

- 大小上限读 `SystemSetting['credential_file_max_mb']`（缺行默认 20MB），**硬顶 100MB admin 也不可越**（§3.3 双重校验）。
- 前端预检（选择文件即拦截，amber 引导 downloadUrl 字段）+ **后端强制**（422 `VAL_001`，防绕过前端）。
- BLOB 以 AES-256-GCM 密文入库（`encryptBuffer`，§4.3）；`filename` / `size`（加密前字节数）明文列。
- 一凭据多文件；上传/删除文件属凭据编辑，落 `CREDENTIAL_UPDATE`（detail 含文件名变更摘要，不含内容）。
- 上传走 multipart 或 base64 JSON 由实施批次按现有上传类端点先例裁量；超限判定以**加密前明文字节数**为准。
- **错误码裁量：超限/越顶 422 归口 `VAL_001`**（details[].message 携带「超过单文件上限 X MB」具体文案）。理由：现状 VAL 系列仅 `VAL_001` 一个通用输入验证码（appError.ts:53），密码超长（connectionService.ts:159）与导入全部校验失败（adminDataService）同归口此码，凭据超限属同一性质；新设专属码须扩 `ERROR_CODES`/`ERROR_MESSAGES` 两处词表与前端映射，收益仅为分类标签，而 details 已携带可区分文案——零新增码最简。

### 7.2 下载

- `GET` 端点：全成员（`projectRole('viewer')`，含 viewer——定稿 Q6），服务端 `decryptBuffer` 后以原 `filename` 作 `Content-Disposition` 输出明文流。
- 每次成功下载落 `CREDENTIAL_FILE_DOWNLOAD` 审计（§10）。
- 被导入端拒收的文件（§9）该凭据文件列表中不存在，无可下载项——前端在 warnings 里已被告知（§9.3）。

### 7.3 删除

- 文件随凭据级联删除（FK cascade，零额外代码）；编辑表单内单文件移除 = 凭据更新。
- 备份恢复场景见 §9.4。

---

## 8. 删除语义（ADR 0001 级联，SetNull 已否决勿重开）

| 触发 | 行为 | 确认框 / 审计 |
|---|---|---|
| 删除连接 | 其**附加凭据**全部级联删除（连文件）——「独有附加」语义随主消亡；DB FK `onDelete: Cascade` 兜底 | 确认框警告「将同时删除 N 条附加凭据」+ 同列 VPN 依赖计数；`CONNECTION_DELETE.detail.credentialCount = N` |
| 删除项目 | 全部级联：通用凭据直接级联，附加凭据经所属连接间接级联 | `PROJECT_DELETE.detail.credentialCount = N`（**N = 项目下全部凭据数，含经连接间接级联的附加凭据**）；沿用现有 project cascade 模式 |
| 手动删除凭据 | 凭据 + 文件级联 | 确认框 + `CREDENTIAL_DELETE` |

### 8.1 #97 现状修复衔接

#97（W13：删除确认框未列级联计数）先修**现状**部分——连接删除确认框列出 VPN 依赖计数；凭据 spec 实现时按**同模式**扩展「附加凭据 N 条」计数行。计数为 0 不显示该行（#97 验收口径）。两票落地顺序不限：#97 先落则凭据批次复用其计数查询模式；凭据先落则确认框同时带两类计数。

级联删除**不逐条落 `CREDENTIAL_DELETE`**（DB 层 cascade 应用侧无逐条时机），级联数量并入触发动作的 `detail.credentialCount`——审计可追溯性靠计数 + 备份兜底（ADR 0001 Consequences）。

---

## 9. export / import / 备份接线（定稿 Q1/Q2）

### 9.1 导出（同通道）

`exportData()`（`adminDataService.ts:20-72`）扩展 `credentials` 数组：全部字段 + `payload` **密文原样携带**（不重加密，同 `encryptedPass` 口径 `adminDataService.ts:56`）+ `files: [{ filename, size, blob(base64 密文) }]`。`ExportData.version` 维持 1（新增数组为可选字段，旧导出文件导入兼容：无 credentials = 零凭据）。

### 9.2 导入端校验链

1. **指纹门**（现状不变）：`encryptionKeyFingerprint` 不匹配 → 422 VAL_001 整体拒绝（凭据与文件同门，§4.4）。
2. **逐文件上限校验**：按**导入方当前** `credential_file_max_mb` 逐文件校验——超限**拒收该文件**（凭据本体仍导入，文件列表缺该文件），收集警告，**不整体失败**（定稿 Q1 原文口径）。
3. 其余沿用现有引用完整性校验模式（`projectId` / `connectionId` 引用文件中必须存在，VAL_001 快速失败零写入）。

### 9.3 警告回传

`ImportResult`（shared 类型）扩展 `warnings: string[]`，如「凭据「ACME VPN 客户端」的文件 full-installer-4k.zip (60.2 MB) 超过本实例上限 20MB，已拒收」。导入结果 UI 逐条展示 warnings。

### 9.4 备份（定稿 Q2：零新机制）

BLOB 已入库 → 随 SQLite 单文件备份自动覆盖，**不新增任何备份机制**。验收项（进 §12 AC）：备份 → 清库 → 恢复后，凭据列表完整、揭示明文一致、文件下载字节级一致。

---

## 10. 审计动作表（定稿 Q3：`资源_动作` 平铺风格，粒度凭据级）

词表接线：`AUDIT_ACTIONS`（`packages/shared/src/enums.ts:21-36`）追加五值；`AUDIT_RESOURCES`（enums.ts:39）追加 `'credential'`。`detail` 沿现有 JSON 约定 `{ before?, after?, reason? }`（schema.prisma:155）。

| action | resource | 触发点 | detail payload（机密永不入 detail） |
|---|---|---|---|
| `CREDENTIAL_CREATE` | credential / id | 新建凭据事务成功 | `{ type, label, projectId, connectionId? }` |
| `CREDENTIAL_UPDATE` | credential / id | 编辑成功（含挂靠变更、文件增删——文件变更摘要带文件名） | `{ before: { label?, type?, connectionId?, files? }, after: { … } }` |
| `CREDENTIAL_DELETE` | credential / id | 手动删除凭据成功 | `{ type, label, projectId, connectionId? }`（级联删除不落本行，见 §8） |
| `CREDENTIAL_REVEAL` | credential / id | 揭示端点成功（每次一条，凭据级） | `{ type, label, projectId, connectionId? }` |
| `CREDENTIAL_FILE_DOWNLOAD` | credential / id | 文件下载成功（每次一条） | `{ filename, size }` |

settings 变更**复用现有 `SYSTEM_CONFIG_CHANGE`**（enums.ts:34，不新增第六个凭据 action）：`{ key: 'credential_file_max_mb', before, after }`。

词表同步义务：新增 5 个 `CREDENTIAL_*` 与 resource `'credential'` 须同步补前端 `AUDIT_ACTION_LABELS`（constants.ts:97）与 `AUDIT_RESOURCE_LABELS`（constants.ts:135，加 `'credential': '凭据'`），否则 `constants.test.ts:8-18` 的全量对齐测试（label 键集须与 shared 词表严格一致）打红——两处 label 文件归属批次 B（前端）。

### 10.1 通知与 WS 广播：凭据操作一律不发（显式决策）

凭据全部操作（创建/编辑/删除/揭示/文件下载/上限变更）**不接通知管道、不广播 WS**——与现状先例的有意偏离，理由：

1. **揭示是敏感操作，不该广播**——「谁揭示了什么」进审计表按权限查询即可，实时推给项目全员反而放大敏感面。
2. 凭据变更不属 `NOTIFICATION_TYPES` 的「离线可达关键事件」定位（enums.ts:66-68 注释口径）。
3. 现状先例是 Connection 变更经 `emitToProjectMembers` 发 `CONNECTION_UPDATED`（connectionService.ts:202-205），凭据面**明确不沿用**该模式。

---

## 11. VPN CUSTOM 衔接（定稿 Q5）

- **词表**：`VPN_TYPES`（`packages/shared/src/enums.ts:11`，现 `['SSL_VPN', 'IPSEC', 'WIREGUARD', 'OPENVPN', 'OTHER']`）追加 `'CUSTOM'`（label：专有客户端）。注：VPN 类型值域在 shared `enums.ts`；`protocolRegistry.ts` 的 `PROTOCOL_REGISTRY` 键集是连接协议（VPN 已在其中），本项**不动** protocolRegistry。
- **表单提示**：连接表单选 `vpnType = 'CUSTOM'` 时提示「客户专有客户端：建议在该连接附加一条客户端包凭据（客户端安装包 + 专用账号密码 + 文档）」，并提供跳转新建附加凭据的入口（表单内引导，不强制）。
  > **实施偏离备注**（2026-12-29 审查 C 签收）：「跳转新建入口」未实现，降级为静态提示行 + 文字指引——理由：新建态连接无 id，附加凭据需跨 Modal 回调链，超最小改动；AC16 验收字面（「出现引导提示」）已达成。若未来需要一键引导，开独立增强票。
- **`requiredVpnId` 语义不动**（VpnDependency SetNull 现状保持，schema.prisma:137）。

---

## 12. 验收标准（AC）

权限矩阵逐格：

- **AC1** viewer：凭据列表/元数据 200；揭示端点 403；Modal 无揭示入口、机密区 viewer-lock 提示；文件下载 200 且落 `CREDENTIAL_FILE_DOWNLOAD`。
- **AC2** editor：揭示 200 + 落一行 `CREDENTIAL_REVEAL`；新建/编辑/删除 200；每次揭示恰好一条审计行（凭据级粒度）。
- **AC3** 全局 admin（非项目成员）：全操作直通，对齐 projectRole 现状语义。

级联与确认框：

- **AC4** 删除连接：其附加凭据与文件消失、通用凭据保留；确认框警告行计数 N 与实际一致，N=0 不显示；`CONNECTION_DELETE.detail.credentialCount` 正确。
- **AC5** 删除项目：通用 + 附加（经连接间接）全部级联，`PROJECT_DELETE.detail.credentialCount` 正确。

加密与导入导出：

- **AC6** 跨 KEY 导入（含凭据数据）→ 422 VAL_001，零写入。
- **AC7** 导入含超限文件：凭据本体导入成功 + `warnings` 非空且文案含被拒文件名与上限值 + 该文件不可下载（列表无此项）；未超限文件正常导入可下载。
- **AC8** DB 直查：`credentials.payload` 与 `credential_files.blob` 均非明文（含 `v1:` 格式密文 / 非 PEM 特征字节），明文列口径与 §4.5 清单一致。

文件上限与硬顶：

- **AC9** admin PUT 上限 > 100 → 422；设置 30 后上传 25MB → 201；恢复默认 20 后上传 25MB → 422 且前端 amber 引导 downloadUrl 字段。
- **AC10** 文件上限变更落 `SYSTEM_CONFIG_CHANGE` 审计，detail 含 before/after。

备份恢复完整性：

- **AC11** 备份 → 清库 → 恢复：凭据列表完整；揭示明文与恢复前一致；同凭据文件下载字节级一致（测试以哈希对照）。

UI 与交互（实机）：

- **AC12** 揭示确认弹框含「将记录审计日志」提示；确认后一次揭示全部机密字段 + 一条审计。
- **AC13** chip 行位于 tag 行之后；1~3 个全显，>3 折叠 `+N`；点击 chip 打开二级 Modal。
- **AC14** 项目容器页双 tab：凭据 tab 列通用凭据 + 新建入口；连接卡片 chip 仅列该连接附加凭据。
- **AC15** 客户端包 Modal：上传超限 amber 拦截并引导下载链接字段（原型交互基准）。

VPN CUSTOM：

- **AC16** `VPN_TYPES` 含 `CUSTOM`；连接表单选 CUSTOM 出现客户端包引导提示；`requiredVpnId` 行为回归不变（现有 VpnDependency 测试全绿）。

---

## 13. 实施切分建议（粗划，供立项参考；不建 tasks.md）

| 批次 | 内容 | 依赖 |
|---|---|---|
| **A 后端核心** | schema migration（Credential / CredentialFile / SystemSetting + Project/Connection 反向 relation）→ `encryptBuffer`/`decryptBuffer`（§4.3 硬前置）→ credentialService（权限门 + 审计接线）→ settings admin 端点 → 文件管线三端点 | — |
| **B 前端** | 项目容器页双 tab → chip 行 → 凭据 Modal（六类模板 / 揭示流 / 真上传与超限引导 / viewer 视角） | 契约锚点 = 本 spec §3/§5/§10 已锁形状，**可与 A 并行**（按「契约锚点从实现形状推导」惯例，以本文档字段名为准） |
| **C 接线收口** | export/import 凭据接线 + #97 删除确认框凭据计数扩展 + VPN CUSTOM + 备份恢复验收（AC11） | 依赖 A；UI 展示部分依赖 B |

切分原则：A/B 以 spec 契约为界并行，C 依赖两者收口；批次内文件所有权按现行并行工程纪律（commit 边界 = 文件所有权）。

---

## 14. 开放问题

无。起草中遇到的所有未定点均已按现状先例或最简原则裁量落定（见 §3.5 label 软约束、§4.3 二进制加密变体、§5 挂靠变更通道、§8 级联审计口径、§10 settings 复用 SYSTEM_CONFIG_CHANGE），无剩余需用户拍板的空白。
