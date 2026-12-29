# credential-vault Specification

## Purpose
TBD - created by archiving change add-credential-vault. Update Purpose after archive.
## Requirements
### Requirement: 凭据实体与单父挂载

系统 SHALL 提供「凭据（Credential）」实体：`projectId` 必填、`connectionId` 可选（项目通用凭据 / 连接独有附加凭据两种挂法，单父，不做多对多）；六类类型模板 = 账号密码对 / API Key / 私钥 / 安全笔记 / 连接串 / 客户端包；机密字段整体为加密 payload，标签/类型/非敏感元数据明文可查询。

#### Scenario: 创建项目通用凭据

- **WHEN** 项目成员（editor+）在凭据 tab 创建仅挂项目的凭据
- **THEN** 凭据落在该项目下且不关联任何连接

#### Scenario: 挂靠变更实现共用提升

- **WHEN** editor 将某附加凭据的 `connectionId` 清空（通用 ↔ 附加变更，项目内）
- **THEN** 凭据保留于该项目成为通用凭据（`projectId` 本身不可改，跨项目移动 v1 不做）

### Requirement: 加密与揭示

系统 SHALL 以现有 AES-256-GCM 体系加密凭据机密 payload 与客户端包文件 BLOB（含 `encryptBuffer`/`decryptBuffer` 二进制变体，BLOB 形态 = v1 四段 base64 的 UTF-8 字节，KEY_OLD 同构降级）；揭示 SHALL 为**凭据级**（owner/editor+admin，viewer 不可见揭示入口），每次揭示弹框确认（含「将记录审计日志」提示）并落一条 `CREDENTIAL_REVEAL` 审计。

#### Scenario: viewer 元数据可见但不可揭示

- **WHEN** viewer 打开凭据 Modal
- **THEN** 元数据与文件列表可见，机密字段区无揭示按钮且显示权限提示

#### Scenario: 揭示落审计

- **WHEN** editor 确认揭示弹框
- **THEN** 该凭据全部机密字段一次显形，且审计日志新增一条 `CREDENTIAL_REVEAL`

### Requirement: 客户端包文件管线

系统 SHALL 提供客户端包凭据的多文件上传 / 下载 / 删除：文件入 SQLite BLOB（密文）；单文件上限读 `SystemSetting`（默认 20MB，硬顶 100MB，admin 亦不可越），上传超限返回 422 `VAL_001` 并引导填写下载链接字段；下载对**项目全成员（含 viewer）**开放且每次落 `CREDENTIAL_FILE_DOWNLOAD` 审计；上传端点在全局 body parser 之前预挂专属 parser。

#### Scenario: 超限拦截引导

- **WHEN** 上传超过上限的文件
- **THEN** 返回 422 `VAL_001`，前端 amber 提示并聚焦「下载链接（超限大安装包）」字段

#### Scenario: 全成员下载

- **WHEN** viewer 下载客户端包文件
- **THEN** 下载成功且审计新增 `CREDENTIAL_FILE_DOWNLOAD`

### Requirement: 删除语义

附加凭据 SHALL 随所属连接**级联删除**；项目删除 SHALL 级联其全部凭据（通用直接、附加经连接间接）；删除确认框 SHALL 列出将级联的凭据计数 N；级联不逐条落 `CREDENTIAL_DELETE`，数量并入 `CONNECTION_DELETE` / `PROJECT_DELETE` 的 `detail.credentialCount`。

#### Scenario: 删除连接级联附加凭据

- **WHEN** owner 删除挂有 2 条附加凭据的连接并确认
- **THEN** 2 条凭据删除，确认框曾显示「将同时删除 2 条附加凭据」，审计 detail 含 credentialCount=2

### Requirement: 审计动作词表

shared 词表 SHALL 新增 `CREDENTIAL_CREATE / CREDENTIAL_UPDATE / CREDENTIAL_DELETE / CREDENTIAL_REVEAL / CREDENTIAL_FILE_DOWNLOAD` 与 resource `'credential'`；前端 `AUDIT_ACTION_LABELS` / `AUDIT_RESOURCE_LABELS` SHALL 同步补键（全量对齐测试保持绿）。

#### Scenario: 词表对齐测试

- **WHEN** 运行前端 constants 对齐测试
- **THEN** 新增动作与 resource 的 label 键集与 shared 词表严格一致

### Requirement: 系统设置存储

系统 SHALL 提供 `SystemSetting` 表（key/value 最小形）与 admin 专属读写端点管理文件上限；默认 20MB，设置值超过硬顶 100MB 时返回 422 `VAL_001`。

#### Scenario: admin 调整上限

- **WHEN** admin 将上限设为 50MB
- **THEN** 后续上传校验按 50MB 执行；非 admin 访问该端点被拒

### Requirement: export / import / 备份接线

凭据与文件 SHALL 随现有导出/导入同通道流转（加密 payload 原样携带 + 同一 key 指纹校验，跨 key 导入 422 拒绝）；导入端按导入方当前上限逐文件校验，超限拒收该文件并在结果中警告（不整体失败）；备份恢复后凭据与文件 SHALL 完整（揭示值一致、文件哈希一致）。

#### Scenario: 跨 key 导入拒绝

- **WHEN** 用不匹配 ENCRYPTION_KEY 的导出文件导入
- **THEN** 422 拒绝（VAL_001，指纹不匹配）

#### Scenario: 备份恢复完整性

- **WHEN** 备份 → 清库 → 恢复
- **THEN** 凭据列表完整、揭示明文与恢复前一致、同凭据文件下载字节级一致（哈希对照）

### Requirement: 凭据管理 UI

项目 SHALL 升级为容器页（「连接」「凭据」双 tab，凭据 tab 宿主通用凭据列表 + 新建入口）；连接卡片 SHALL 在 tag 行之后渲染附加凭据 chips（1~3 全显，>3 折叠 +N），点击 chip 打开二级凭据 Modal（六类模板表单切换、揭示流、客户端包上传与超限 amber 引导、viewer 视角差异）；交互基准 = `prototypes/credential-ui.html`（已实机拍板），凭据类型枚举值以 spec 为准。

#### Scenario: 容器页凭据 tab

- **WHEN** 用户选中项目进入容器页
- **THEN** 可切换连接/凭据两 tab，凭据 tab 列出该项目通用凭据

#### Scenario: chip 折叠

- **WHEN** 连接挂有 5 条附加凭据
- **THEN** 卡片显示 3 个 chip 与「+2」折叠按钮，点击后展开

### Requirement: VPN 专有客户端类型

`VPN_TYPES` SHALL 新增 `CUSTOM`（专有客户端）；连接表单选 CUSTOM 时 SHALL 出现「请附加客户端包凭据」引导提示；`requiredVpnId` 依赖行为 SHALL 保持回归不变。

#### Scenario: CUSTOM 引导

- **WHEN** 连接表单 VPN 类型选「专有客户端」
- **THEN** 出现客户端包附加引导提示；既有 VpnDependency 测试全绿

