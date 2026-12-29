# Tasks: add-credential-vault

> 契约宪法 = `docs/specs/2026-12-28-credential-vault.md`（14 章 + AC1–AC16）；交互基准 = `prototypes/credential-ui.html`。
> 批次纪律：A/B 并行、文件所有权硬边界（A: `packages/backend/**` + `packages/shared/**` / B: `packages/frontend/**`）；禁 `pnpm install`、禁切分支；改 shared 必先 build；每批跑完**必须审查**（用户钦定）后才进下一批。

## 1. 批次 A：后端核心（implementer A）

- [x] 1.1 shared：词表/类型/校验 + build（commit c83ee4a，shared 76/76）
- [x] 1.2 schema migration：三表 + 反向 relation（commit f080900，migration 20261228091339 已应用 dev.db）
- [x] 1.3 encryptBuffer/decryptBuffer（commit 4d014c9，5/5）
- [x] 1.4 credentialService（commit 0251135，28/28）
- [x] 1.5 settings admin 端点
- [x] 1.6 文件管线三端点（集成 20/20；>141MB 真实 body 用例改为 25MB 真实 body + 静态断言组合，偏离声明见 A 报告裁量 5）
- [x] 1.7 后端全量 898/898 + tsc/lint 零错误 + shared 76/76

## 2. 审查关卡 A（用户钦定，A 完成后必审）

- [x] 2.1 初审 **needs-rework**（1 blocker IDOR：7 端点凭据资源不校验归属 projectId 跨项目可读写揭示 + 3 major + 3 minor；报告 docs/research/review-batch-a-2026-12-29.md）→ 修复 commit `8bd597e` → 复审 **pass**（7/7 fixed 零 new-issue；flaky 定性可信：两轮独立全量失败集漂移 + 单文件复验全绿；5.6/5.7 提前并入本轮完成；2 nit 留档随批 C）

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
- [x] 5.6 归档项目凭据写禁制（2026-12-29 裁决：补，服务层实现）：ensureProjectWritable 服务层 gate 五写函数挂载，409 CRED_004；reveal/下载/列表不禁——**提前并入审查 A 修复轮（commit 8bd597e）完成并通过复审**（admin 不豁免负例 + 归档读四端点 200 正控制）
- [x] 5.7 权限拒绝落审计（2026-12-29 裁决：补）：credentialDenyAudit middleware（finish 判 403 → failure 行 {attempted, role}）七挂二免——**提前并入审查 A 修复轮完成并通过复审**（vi.waitFor 恰一条 failure 断言）

## 6. 审查关卡 C + 终验

- [ ] 6.1 批次 C 审查（接线正确性/迁移安全），major 必修
- [ ] 6.2 AC1–AC16 逐条核对表 + 全仓 lint/test 绿 + CI 绿（PR 触发）
- [ ] 6.3 tasks.md 全勾 → PR 合流 → `openspec archive add-credential-vault`
