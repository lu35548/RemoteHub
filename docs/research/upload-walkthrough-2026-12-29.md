# 5.5 真机上传链路走查报告（2026-12-29）

> 环境：本机 dev 栈（backend 3001 / vite 3000，tsx watch --env-file 冷启动）+ Chrome 真机浏览器（chrome-devtools MCP）。
> 数据：ZZT- 前缀隔离（项目 ZZT-上传走查 / 连接 ZZT-conn-01 / 凭据 ZZT-cred-01·file·02·03·04 / 用户 ZZT_viewer），走查后全删，API 复验零残留。
> 截图存证：`docs/research/assets/ac12-reveal.png`、`ac15-amber-overlimit.png`、`viewer-lock-no-reveal.png`、`viewport-1024-modal.png`。

## 结论一览

| 项 | 裁决 | 证据 |
|---|---|---|
| 大文件上传成功路 | **PASS** | 15MB（15,728,640 B）UI 上传 → `客户端文件（1）` + toast「上传成功…已入库」→ 下载 Blob sha256 与本地文件逐字节一致 |
| 超限 422 amber 路（AC15） | **PASS（带文案瑕疵）** | 21MB → 后端 422（network reqid 实证，文件未入库）→ amber 块出现 + 焦点落「下载链接」字段；但 amber 文案仅「输入验证失败」，上限值在 details 未透出（见发现 F1/F2） |
| AC12 揭示流 | **PASS** | confirm 文案「揭示操作将记录审计日志（操作者 · 时间 · 凭据）」→ 确认 → 明文全显 + toast「已揭示明文」+「已揭示 · 本次操作已记录审计日志」提示行；审计落 CREDENTIAL_REVEAL 行 |
| AC13 chip 顺序/折叠 | **PASS** | `compareDocumentPosition` 实证 tag 行在前 chip 行在后；4 附加凭据 → 3 全显 + 「+1」（aria-label「展开其余 1 条附加凭据」）→ 展开 4 全显 → 「收起」回 3 |
| AC14 双 tab | **PASS** | 连接/凭据 tab 双向切换，aria-selected 正确翻转，panel-credentials/panel-connections 各自渲染 |
| viewer 视角 | **PASS** | chip 可见（折叠态 3）；揭示按钮不存在；lock 提示「viewer 角色仅可见元数据…揭示明文需 editor 及以上权限」逐字命中；文件下载可用且字节级一致 |
| 审计落行 | **PASS** | CREDENTIAL_REVEAL（admin）/ CREDENTIAL_FILE_DOWNLOAD（admin+viewer 各一条）/ 上传落 CREDENTIAL_UPDATE（before.files:[] → after.files:[15MB 文件]，上传无独立 action，设计如此） |
| 1024 视口 | **PASS** | hamburger 断点切换正常，凭据 Modal（fixed 定位）文件行/揭示按钮布局不炸 |

## 两条上传路详情

### 成功路（15MB）

- 造文件：node crypto.randomFillSync 伪随机 15MB，`sha256=7590090b…41f7f1e`（本地预记）。
- UI 路径：连接卡片凭据 chip → CredentialModal 查看态 → 「编辑」→ 文件区「点击或拖拽文件到此处上传」→ MCP upload_file 注入。
- 结果：进度走动（XHR onprogress 通道），`客户端文件（1）` 列表出现 `zzt-upload-15mb.bin 15.0 MB` + 下载/移除按钮，toast「上传成功…已入库」。
- 下载对照：拦截 `URL.createObjectURL` 直读 Blob，15,728,640 字节，sha256 与上传前文件**完全一致**（字节级）。
- 网络实证：POST `/projects/:id/credentials/:cid/files` → 201。

### 超限路（21MB，AC15）

- 造文件：伪随机 21MB（22020096 B > 默认 20MB 上限）。App.tsx 调用 CredentialModal **未传 fileLimitMb** → 前端本地预检跳过，走后端 422 路（与任务要求一致）。
- 结果：POST → **422**（VAL_001），文件未入库（客户端文件计数保持 1）。
- amber 拦截：`role=alert` 块出现，`bg-amber-500/10 border border-amber-500/30` amber 边框确认；下载链接字段 helper 文案切换为「上方文件超限，建议填写官方下载地址」。
- 焦点引导：`document.activeElement.id === 'cred-dl'` 实证焦点落到「下载链接（超限大安装包）」字段。

## AC12–AC15 实机抽验

- **AC12**：查看态静态提示行「揭示操作将记录审计日志」可见（spec §11 偏离签收的降级形态）→ 点「揭示」→ confirm 弹框标题「揭示明文」、文案「明文将显示在屏幕上。揭示操作将记录审计日志（操作者 · 时间 · 凭据）。」→「确认揭示」→ 登录密码明文一次全显（mask 消失）+ toast「已揭示明文 / 本次揭示已记录审计日志」+ 机密行内「已揭示 · 本次操作已记录审计日志（操作者 · 时间 · 凭据）」。审计页 API 确认落 CREDENTIAL_REVEAL（admin / ZZT-cred-file / success）。
- **AC13**：chip 行位于 tag 行之后（`#ZZT-测试tag` 行与 chip 行 `compareDocumentPosition` 判定 FOLLOWING）；4 条附加凭据折叠为 3 chip + 「+1」按钮，展开后 4 全显并可「收起」。
- **AC14**：项目容器页双 tab（连接 1 / 凭据 5）切换正常，aria-selected 翻转正确，凭据 tab 渲染通用凭据列表（ZZT-cred-file），连接 tab 渲染卡片 chips。
- **AC15**：即超限路，见上。

## 意外发现（不修，单列）

- **F1｜amber 文案未透出上限值（产品瑕疵）**：后端 422 VAL_001 的 `error.message` 是通用标题「输入验证失败」，上限文案「超过单文件上限 20 MB」在 `error.details[0].message`（credentialService.ts:318 构造、appError.ts:110 通用映射）。前端 CredentialModal.tsx:471 只渲染 `overLimit.message`（= error.message），details 未消费 → amber 只显示「输入验证失败」，用户不知道超限与上限值。对照：本地预检分支文案是完整的（「…超过单文件上限 {fileLimitMb} MB，无法入库——请改用「下载链接」字段分发」），但见 F2 使其不生效。
- **F2｜App.tsx 未传 fileLimitMb，本地预检失效（产品瑕疵）**：CredentialModal 支持 `fileLimitMb` prop 做上传前本地预检（超限文件不必白传 28MB body），但 App.tsx:805-813 的调用未传该 prop → 21MB 文件完整上传 base64 body（content-length 29,360,184）后才被后端拒绝。功能正确性不受影响（后端强制兜底），属带宽/时效损耗 + 文案退化双重后果。
- **F3｜HTTP 304 缓存掩蔽 PATCH 结果（走查过程观察，非产品 bug）**：PATCH tags 成功后整页 reload，连接列表请求命中 ETag 304 → 浏览器复用 PATCH 前缓存 body → 卡片仍显示旧 tags。`ignoreCache` reload 后即正确。对真实用户的含义：用户 A 改 tags 后，其他成员已打开的页面 reload 未必立即看到（HTTP 缓存窗口内）。
- **F4｜上传审计无独立 action（设计确认）**：文件上传/移除落的是 CREDENTIAL_UPDATE（before/after.files diff 形状），非独立 CREDENTIAL_FILE_UPLOAD。路由文件头注释明示「审计不挂 auditMiddleware：揭示/下载…controller 程序化落行」，属 spec 拍板形态，非缺陷；仅供日后按 action 检索上传事件时注意。
- **F5｜CLIENT_PACKAGE 登录密码前端必填（交互约束记录）**：payloadFor 对 CLIENT_PACKAGE 空密码返回 null → 保存报「登录密码不能为空」。想只传文件不留密码的用户会被卡——与「下载链接+客户端包」的主场景兼容，但属隐性必填，UI 无 pre-submit 提示，仅 toast 反馈。

## 走查过程技术注记（环境侧，非产品）

- zh-CN Windows 下凭据列表行文本「客户端文件（0）」用全角括号，正则匹配需按全角写。
- tag 渲染带 `#` 前缀，textContent 匹配须含 `#`。
- API 造数绕过 mutation invalidate，需整页 reload 重取；reload 同时清 window 挂载的 token/connId（MCP 陷阱 20 实证）。
- 连接更新端点是 PATCH 非 PUT（PUT 404 SYS_002）。
- Bearer ~30min 过期复现（401 后重 login 即恢复）。

## 清场确认

- ZZT-上传走查 项目 DELETE 200（级联连接/凭据/文件）；`GET /projects?q=ZZT` → 0 条。
- ZZT_viewer 用户 DELETE 200；`GET /users` 无 ZZT 用户。
- 审计行按 append-only 设计保留（含 ZZT_viewer 的下载审计行），非业务残留。
- backend/vite 进程已停，3000/3001 无 LISTENING（仅 TIME_WAIT 正常回收；30000 为无关 java 进程未动）。
- tmp-walkthrough 临时目录（测试文件+snapshot）已删。
