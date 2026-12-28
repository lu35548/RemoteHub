# Tasks: add-credential-vault

> 契约宪法 = `docs/specs/2026-12-28-credential-vault.md`（14 章 + AC1–AC16）；交互基准 = `prototypes/credential-ui.html`。
> 批次纪律：A/B 并行、文件所有权硬边界（A: `packages/backend/**` + `packages/shared/**` / B: `packages/frontend/**`）；禁 `pnpm install`、禁切分支；改 shared 必先 build；每批跑完**必须审查**（用户钦定）后才进下一批。

## 1. 批次 A：后端核心（implementer A）

- [ ] 1.1 shared：`AUDIT_ACTIONS` 增 5 个 `CREDENTIAL_*`、resource 词表、`VPN_TYPES` 增 `CUSTOM`、六类凭据模板类型/校验函数（含 label/长度/类型枚举）；build shared
- [ ] 1.2 schema migration：`Credential` / `CredentialFile` / `SystemSetting` 三表 + Project/Connection 反向 relation（credential 级联 FK）；`prisma migrate` + `generate`
- [ ] 1.3 `encryptBuffer`/`decryptBuffer`（§4.3 形态锁死）+ 单测：二进制往返、KEY_OLD 降级、损坏密文报错
- [ ] 1.4 `credentialService`：CRUD + 权限门（列表/下载 viewer+、写 editor+、揭示 editor+、admin 直通）+ 揭示（凭据级）+ label 同挂靠软查重 + 审计接线 + 单测
- [ ] 1.5 settings admin 端点：GET/PUT 文件上限（默认 20MB、硬顶 100MB、越顶 422 VAL_001、非 admin 403）+ 测试
- [ ] 1.6 文件管线三端点：上传（专属 parser 前挂于全局 body parser 之前；上限校验 VAL_001；BLOB 密文落库）/下载（全成员 + FILE_DOWNLOAD 审计）/删除（editor+）；集成测试含 >limit 真实 body 用例
- [ ] 1.7 后端全量测试绿 + lint 绿；报告 AC 后端覆盖对照

## 2. 审查关卡 A（用户钦定，A 完成后必审）

- [ ] 2.1 多维度审查（正确性/安全/测试覆盖），findings 分级，major 必修后复验

## 3. 批次 B：前端（implementer B，与 A 并行）

- [x] 3.1 项目容器页：选中项目 → 主区双 tab（连接 N / 凭据 M），凭据 tab 列表 + 新建入口
- [x] 3.2 连接卡片 chip 行：tag 行后、1~3 全显 + `+N` 折叠、点击开二级 Modal
- [x] 3.3 凭据 Modal：六类模板表单切换（切换不留旧值）、查看/编辑、揭示流（弹框确认含审计提示 → 凭据级一次揭示 + toast）、viewer 视角（无揭示入口 + lock 提示）
- [x] 3.4 客户端包文件区：真上传（进度/失败反馈）、超限 amber 拦截聚焦下载链接字段、文件列表下载
- [x] 3.5 审计 label 映射同步：`AUDIT_ACTION_LABELS` / `AUDIT_RESOURCE_LABELS` 补 `CREDENTIAL_*` / `'credential'`（对齐测试 38 键动态对齐绿）
- [x] 3.6 组件测试 + 前端全量测试绿 + lint 绿（405/405，tsc/lint 零错误）

## 4. 审查关卡 B（用户钦定，B 完成后必审）

- [x] 4.1 初审 **needs-rework**（2 blocker：7 端点 URL/上传格式契约全量错位——全绿 mock 恰盖住错位层；编辑态类型切换脏数据通道；1 major + 6 minor）→ 修复 commit `544daad` → 复审 **pass**（8/8 fixed，proxy 复跑验证，3 条非阻断观察留档）

## 5. 批次 C：接线收口（依赖 A、B）

- [ ] 5.1 export/import 凭据接线：导出携带凭据与文件（密文原样 + 指纹）；导入端逐文件上限校验（超限拒收该文件 + 警告不整体失败）+ 集成测试（含跨 key 422）
- [ ] 5.2 #97 删除确认框凭据计数扩展（与 CONNECTION_DELETE 的 credentialCount 同源）
- [ ] 5.3 VPN CUSTOM：连接表单选 CUSTOM 出客户端包引导提示（requiredVpnId 回归：现有 VpnDependency 测试全绿）
- [ ] 5.4 备份恢复验收：AC11 备份→清库→恢复，凭据列表/揭示值/文件哈希三点对照
- [ ] 5.5 真机上传链路走查（审查 B 残余风险）：FileReader→base64→140mb parser 全链真机过一遍——大文件上传成功 + 超限 422 amber 双路（前端无此集成测试，实机兜底）

## 6. 审查关卡 C + 终验

- [ ] 6.1 批次 C 审查（接线正确性/迁移安全），major 必修
- [ ] 6.2 AC1–AC16 逐条核对表 + 全仓 lint/test 绿 + CI 绿（PR 触发）
- [ ] 6.3 tasks.md 全勾 → PR 合流 → `openspec archive add-credential-vault`
