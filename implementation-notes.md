# Implementation Notes

## 活跃 Open Questions
- [x] **归档项目凭据写禁制缺口**(批次 A 发现,待 lead/用户裁决)(批次 A 发现):archivedWriteGate 是连接专用,挂凭据路由会静默失效——已移除,归档项目凭据当前仍可写。是否补凭据版 gate 待裁决(spec/design/tasks 均未提)。——✅ **lead 裁决:补,服务层实现**(2026-12-29):credentialService 四写操作校验 project.status==='active',非活跃拒绝(错误码对齐连接侧先例);**服务层而非路由层 gate**(A 的教训:路由层挂错静默失效);reveal/下载/列表不禁(归档=读可写禁,对齐连接语义)。落 tasks.md 5.6,批次 C 实施。——✅ **已实施提前至审查 A 修复 commit**（2026-12-29 fix agent：服务层 ensureProjectWritable + CRED_004 409，五个写函数 + 归档负例集成测试）。
- [x] **403 失败不落审计口径**(批次 A 裁量①代价)——✅ **lead 裁决:补失败落行**(2026-12-29,对齐 CONTEXT.md「审计含成败·谁试图做什么」域语义):揭示/写/下载权限门拒绝点程序化落 result='failure' 行,detail 最小形状 {attempted, role} 天然无机密(A 的泄漏顾虑只适用于成功响应包络)。落 tasks.md 5.7,批次 C 实施;成功路径程序化落行维持不变。——✅ **已实施提前至审查 A 修复 commit**（2026-12-29 fix agent：credentialDenyAudit 中间件 res 'finish' 判 403 落行，七条路由挂载 + viewer 揭示 failure 行集成测试）。
- [x] **dev.db migration 应用挂起**(批次 A)——✅ 已解决：后台重试链第 31 轮窗口打开，generate 完整成功 + migrate deploy 应用 dev.db 成功（2026-12-28）。

- [x] **#85 原型三取舍待用户实机反应**(2026-12-28 proto 线):chip 行位置(tag 后 vs PASS 行下)/揭示二次确认形态(confirm 框 vs inline 二段式)/揭示粒度(凭据级 vs 字段级)——✅ **用户拍板全按推荐 A**(2026-12-28 实机体验后):chip 行在 tag 后/揭示走 confirm 弹框(含审计提示)/揭示粒度凭据级(一次全显+一条审计,审计动作命名归 #86)。#85 已关,资产在 `prototypes/credential-ui.html` + 分支 `prototype/credential-ui`
- [x] **挑战流 setup/confirm 端点存续**(批 16 be 线移交)——✅ **用户拍板砍除**(2026-12-26 OQ 裁决):批 16 后该态无制造通道,dev 库遗留仅 b-user-094(批 11 造数);立项 **#67**(批 17 第 7 票,砍 setup/confirm+FE mfaStage='setup' 分支+b-user-094 三件套清);verify 保留不动。
- [x] **恢复码事务外占用**(批 16 code-review F2,pre_existing)——✅ **合并开票挂 backlog**(2026-12-26 OQ 裁决,与下条同域):立项 **#68**(needs-triage),不进批 17(动事务语义需谨慎,批 17 清尾不稀释);低优先级,生产实测逐枚耗现再升级。——✅ **二次裁决:维持 backlog** (2026-12-26 P2 收官用户拍板):CAS 原子占用无安全问题,危害=业务事务失败码白耗一枚(纯 UX,触发概率极低);升级触发器固化进票评(「恢复码无故少一枚」报障即立项)。
- [x] **mfa 并发竞态细化**(批 16 finderD#2)——✅ **并入 #68**(2026-12-26 OQ 裁决):adminDisableMfa 无条件写 vs enable-confirm CAS 并发,窗口极窄可重试;修法候选事务内条件写+冲突显式返回,票面在案。——✅ **二次裁决:维持 backlog**(同上):毫秒级状态混淆窗口双方均有恢复路径,升级触发器=「代解绑后仍启用/绑定后凭空被清」报障。

- [x] **#53 验收发现①:mfa 解绑(disable)端点缺失**(批 14 路径 2 实测)——✅ 立项 #57(2026-12-01 批 15,与发现②合并一张 P2 票,disable 需 TOTP/恢复码再验证+全 session 撤销语义)。
- [x] **#53 验收发现②:mfa 启用开关无应用内入口**(批 14 路径 2 实测)——✅ 立项 #57(2026-12-01 批 15,与发现①合并一张 P2 票)。
- [x] **D7** Docker runtime libstdc++ —— ✅ 查证反转：node:20-alpine 自带 libstdc++，spec §1.4 不补；builder build tools 保留作 prebuild fallback；plan 验证项 docker build 后 `require('better-sqlite3')` 坐实
- [x] **D8** B-6 mock helper —— ✅ 抽 `createPrismaMock()`，新增 3 + 现有 2 service test 全迁移（5→1）
- [x] **D9** 集成测试 —— ✅ 把 spec §2 BLOCKER-1 验收做成集成测试（setupTestDb + 临时 SQLite + migrate deploy + 验 5 表/unique/cascade/自引用约束）
- [x] **D10** notes/vpnLoginUrl 长度上限 —— ✅ shared 加 validateNotes(≤2000)+validateVpnLoginUrl(≤500)，connectionService 调用
- [x] ~~spec 修订~~ ✅ 已完成（commit `bf38a82`：D1–D10 + F1–F6 订正进 spec，含 §308 反向标注）
- [x] **前端迁移悬空（2026-07-18 meta-review）**——✅ 关闭（2026-08-31 T12 收官）：2026-08-25 立项（grill 7 问 + services 15 文件逐审 + ADR-0001 + spec 定稿 `docs/superpowers/specs/2026-08-25-frontend-migration.md`，父票 #1），T1–T12（#2–#13）全部完成，T11 浏览器级总验收通过（issue #12），T12 删除 v1 参照目录 `RemoteHub/`（`862a3f5`，用户确认门评论为证）。phase2 §19 解锁。
- [x] **Plan B CI prisma generate 遗漏**（2026-07-21 首次 CI 暴露）：tsc 步骤 27 错全红，根因 `@prisma/client` postinstall 找不到自定义路径 schema（`packages/backend/prisma/schema.prisma`）→ client 未生成 → 类型全缺。ci.yml install 后加 `pnpm --filter @remotehub/backend exec prisma generate` 修复。见下 [2026-07-21] section。
- [x] **怪文件清理待拍板（2026-08-28 T11 发现）**——✅ 用户拍板提交（`921f9a6`）：`C：ProjectsRemoteHubbackend.env.example`（文件名实为私用区字符 U+F03A 非全角冒号，git 转义 `C\357\200\272`；0 字节路径转义事故产物）从 initial commit `9bd1c7c` 起被跟踪，磁盘早已不存在，`git add -u` 记录删除（顺带坐实 client.ts 的 M 为 stat 假象，add 后消失）。
- [x] **`RemoteHub/.env.local` 磁盘去留（2026-08-31 T12 发现）**——✅ 用户拍板保留：git rm 后磁盘残留的唯一未跟踪文件（352B，曾因 v1 `.gitignore` 层被 porcelain 隐藏），密钥模式 1 命中。保留为未跟踪文件——根 `.gitignore:4` 的 `.env.local` 规则覆盖之，`git status` 不显示（初判「会显示 `?? RemoteHub/`」系未验证预测，已自查纠正）。
- [x] **shared `AuditLog` 接口与 Prisma model 同名不同形**（2026-09-04 票 #15 review 发现）——✅ 票 #16 裁决（见下 section）：**不改名、不强制映射**。约定 = 后端文件不同时裸名导入两侧；DB 行类型如需引用走 `Prisma.*` 命名空间（audit.ts 顶部注释固化）。P0-2 实际未出现同文件双导入（中间件只写库不读 DTO）；DTO 映射函数推迟到 P0-3 查询端点按需落地。
- [x] **frontend ConnectionModal/ProjectModal/App userEvent 测试全量默认并发下 5s 超时**（2026-09-04 首暴露 2 条；2026-09-23 #24 验收实证恶化：默认并发 7 败/99，失败集漂移；单文件恒绿、2 线程全量 99/99 绿——jsdom 14 文件并行挤爆本机资源所致，非用例缺陷）——✅ 已修关（#26 方案 A：vite.config.ts 锁 threads 池 2 线程，commit 6f8a5b5，默认命令 99/99 绿 54.5s）。
- [x] **首个 SQLite 方言 migration vs project.md「MySQL 统一」约定**——✅ 批 9 #52 落地（ADR-0002 + project.md 四处订正 + Caddy→nginx + health 口径，commit `0ef2560`）。
- [x] **净化豁免清单未含 Project `description`**——✅ 批 9 #52 落地（ADR-0002 误杀边界明示，spec D6 兑现）。
- [x] **AUTH_LOGIN 审计行操作人恒为「系统」**（票 #22 Spec 轴 review 发现）：login 未认证 userId=null 是 P0-5 spec 口径，但登录人信息（IP/UA）其实已记录，是否让 login 审计带 userId 待裁决。 —— ✅ 维持现状(spec P0-5 口径,零消费面)(批 13a 裁决)
- [x] **#40 真机四操作验收**（2026-11-04 implementer 挂）——✅ 同日 lead 真机双用户全过（添加/改角色/移除/自离 + viewer 三层遮蔽 + onLeft 缓存失效双实证），证据贴 #40 关票评论。
- [x] **mfa 二段流审计口径**（批 2 #30 review + 未决①）：mfa/verify 成功/失败零审计（2FA 爆破不可见）；mfaPending 第一段被记 AUTH_LOGIN success 但无 session 建立语义失真。修复需新增审计 action 枚举（跨 shared AUDIT_ACTIONS + 前端 #23 标签映射）+ 恢复码使用事件可见性（OWASP 建议），属契约变更交用户裁决。 —— ✅ 立项 P2 backlog(2FA 爆破可见性安全需求)(批 13a 裁决)
- [x] **WS 协议 shared 常量化收口**（批 4 遗留）——✅ 批 5 开工前 lead 收口（commit `740ff88`）：契约迁 shared `wsProtocol.ts`，前端 re-export 门面，backend sendTo 系列 WsServerMessage 类型锚定（当场抓 3 处测试小写枚举脑补）。
- [x] **备份元数据「时长/状态」口径**（批 5 R2 minor-1）——✅ 用户拍板「文件即真相」（2026-11-04）：大小/时间走列表，时长走触发响应+通知 payload，状态走通知+审计，不落 manifest；已回写 spec W2-6（元数据口径裁决 blockquote），#39 备份前端按「列表第一行 + 通知历史」消费。
- [x] **#42 tag「多选 chips」vs #41 后端单值 tag 参数**（批 7 拆票缺口）：本票落单选切换；若需真多选 OR，需 #41 契约扩展（tag 多值包夹 OR，backend 小改）。
- [x] **#42 全局视图无协议分布**：stats 是 per-project 端点；若产品要全局分布需补全局聚合端点（是否立项待裁决）。
- [x] **#45 OQ1 切协议有 port 协议间残留**：SSH→RDP 等不传 port 时残留旧值（port:none 侧已修自动清）；维持宽松（残留是历史数据非新写入）待确认。 —— ✅ 维持现状(写入侧已堵,残留为历史数据)(批 13a 裁决)
- [x] **#45 分派裁量确认**：VNC→400 CONN_006（未来支持只需 registry 加 launchAction）/ HTTP→URL（spec 未列自然延伸）/ TEAMVIEWER/ANYDESK→设备码命令串（对齐前端先例）。 —— ✅ 维持现状(行为已随 #45 真机验收追认)(批 13a 裁决)
- [x] **#43 克隆不重跑全量字段校验**（批 8）：只校验新名，存量字段免新规则拦截——与 #45「存量零破坏」口径一致；若产品要求克隆强制全量校验再改。 —— ✅ 维持现状(与 #45 存量零破坏口径一致)(批 13a 裁决)
- [x] **Zap「配置直连」引导链路去留**（批 8）：launch 端点时代该链路承诺（唤起 mstsc）与实际行为（下载 .rdp）矛盾，本批只修文案；整链砍除属功能裁决（砍则 triggerRdpProtocol/isRdpReady/showRdpSetup/downloadRdpFile 引用链一并）。 —— ✅ 立项 P2 backlog(死链路砍除票)(批 13a 裁决)
- [x] **编辑态 username:'none' 协议遗留值不可清**（批 8）：存量 HTTPS/TODESK 行历史 username 回填后输入框隐藏、静默重提交不可清（数据无损）——是否需要编辑态查表清值交裁决。 —— ✅ 维持现状关闭(2026-12-24 P2 grill 裁决:数据无损,批 8 已裁验收发现级,同类先例一致)
- [x] **#47 归档项目连接域写禁制未加**（批 10）：归档仅改 status，归档项目的连接写入端点无拦截（API 直写仍成功）——spec「只读展示」按前端视图概念处理，#48 归档前端落地时若需端点级强制再补，交裁决。 —— ✅ 已做勾销(批 13b A1 落地:archivedWriteGate.ts 四写端点 409 CONN_007+审计留痕真机验收过;2026-12-24 P2 立项核查订正)
- [x] **#49 移焦真机复验**（批 10）——✅ 2026-11-12 批 11 真机销账：3 轮关→开循环焦点全部落抽屉「关闭导航菜单」按钮（4-reviewer 并行高负载下桌面基线稳定，批 10 transitionend 修复实证）。
- [x] **响应码快照测试候选**（批 12）：对账测试只锁 operations 数，注解响应块内部错位（splice 插点错 7 处实录）靠逐端点 responses 键审计才见底——是否固化「响应码快照」测试交裁决（面太宽本票未加）。 —— ✅ 批 13a 落地(commit e8bc951/7c01588)
- [x] **backend 全量 vitest 并发 flaky**（批 12）：751 用例全量首验撞 2 时序断言红（clone 审计行 0 条/WS shutdown readyState CLOSING），单跑绿+全量二验绿实锤 flaky 非回归；候选修法=锁 threads 池（前端 #26 方案 A 先例）或 vitest.retry，交裁决。 —— ✅ 批 13a 落地(commit e8bc951/7c01588)
- [x] **#48 批量归档 UI 立项形态**（批 11）：票面「实施按最小」裁量不接 UI（batch-archive 端点已在 #47 真机验收）；形态候选=管理后台项目页 or 项目列表多选，待裁决。
- [x] **#48 转让候选 >20 人只显第一页**（批 11）：useMembers 缺省 pageSize，membersModal 同边界且有提示文案，本弹窗未做——最小实现挂账。 —— ✅ 维持现状(分组遗漏补裁,与 membersModal 同边界有提示文案先例)(批 13a 裁决)
- [x] **#50 F1 chunked 残余敞口**（批 11）：Content-Length 预检只挡有 CL 的请求，chunked 无 CL 仍读满才 413——部署层确认 nginx client_max_body_size ≤50mb 留痕即闭环。 —— ✅ 批 13a 落地(commit e8bc951/7c01588)
- [x] **#50 畸形 JSON 落 500 而非 4xx**（批 11）：全局 error handler 非 AppError 一律 500（body-parser 400 被吞）——预存在全局行为，独立小票候选。 —— ✅ 批 13a 落地(commit e8bc951/7c01588)
- [x] **#50 import 403 不留痕**（批 11）：与 export 统一程序化审计通道的知情代价，backupRoutes POST 有留痕同域不一致——是否双轨补 403 留痕交裁决。 —— ✅ 批 13a 落地(commit e8bc951/7c01588)
- [x] **a11y 基线票候选**（批 11 rev-48-std 提出）：菜单按钮 aria-haspopup/aria-expanded、Modal role="dialog"+焦点管理、Sidebar 菜单项 div 非 button、登录页 form field 缺 id/name（console issue 实测）——均既有基线非批 11 回归，独立票处理。 —— ✅ 批 13a 落地(commit e8bc951/7c01588)
- [x] **ROLE_BADGE_STYLES 双组件重复**（批 11）：ProjectMembersModal 与 ProjectTransferModal 同款内联（有意避免导出耦合）——合流收敛挂账。 —— ✅ 批 13a 落地(commit e8bc951/7c01588)
- [x] **M3 focus trap 未做**（批 10）：抽屉开态 Tab 可进背景内容（仅做了 invisible/移焦/Esc/aria-controls）——rev-49-std，交裁决。 —— ✅ 并入 #55(2026-12-24 P2 grill 裁决:与 a11y 基线同域,批 17 实施;移动态已修批 11 46dec2b)
- [x] **Sidebar 搜索限当前页**（批 10）：>100 项目翻页后搜索只搜当前 100 条（静默缩窄，接入分页前搜索覆盖全量）——是否搜索态禁翻页/走后端 q/加提示，交裁决。 —— ✅ 维持现状关闭(2026-12-24 P2 grill 裁决:搜索后端化已在主列表落地批 13b,侧栏场景收益低)
- [x] **底表仍限 100**（批 10）：ConnectionModal 项目下拉/Via 依赖查找/全局 chips 走 page=1 底表，>100 时缺项是现状限制——是否扩大，交裁决。 —— ✅ 已做勾销(批 13b C4 抬 500,constants.ts:57 在案;2026-12-24 P2 立项核查订正)
- [x] **单项目幂等 vs 批量幂等口径不对称**（批 10）：单项目重复 archive=幂等成功+再落一行审计；批量重复=skipped+零审计——rev-47-std nit,后续票若统一以批量口径为准需同步单项目语义。 —— ✅ 维持现状(纯口径差异,动幂等语义时统一)(批 13a 裁决)
- [x] **越界页码显示边角**（批 10）：末页末条删除瞬间 footer 可显示「第 2/1 页」（消费方钳制已修,Pagination 组件自身不自正）——rev-49-std nit,记录备查。 —— ✅ 批 13a 落地(commit e8bc951/7c01588)

---

## [2026-12-30] #98 导入端单文件上限按实际解码字节执行（绕过堵截）

**Design decisions**
- 决策：上限比对不拿裸解码字节，用「密文→明文换算上界」`53 + 4×ceil(maxBytes/3)`。理由：导出文件 blob 字段解码后是 v1 密文串字节（=53B 固定开销 + 4×ceil(明文/3)），裸比对会把明文 >0.75×上限的 ciphertext 膨胀区诚实文件误伤——首版裸比对落地即被既有用例 oversize.zip '2.0 MB' 断言抓出（显示膨胀 2.7 MB）并复盘出误伤区间。备选：逐文件解密量真明文（准确但坏密文 → 抛错 500 硬失败，破坏软拒收设计，否）。
- 决策：`Buffer.byteLength(s, 'base64')` 即解码后长度（零分配，与 `Buffer.from(s,'base64').length` 等值，1MB 随机样本实证）。警示：它不是「编码后长度」——Node 对 base64 的 byteLength 语义与 utf8 直觉相反，用前实测。
- 决策：warnings 大小展示 `max(f.size, 折算明文)`：诚实超限文件显示口径与修复前一致（既有 '2.0 MB' 断言保持绿），谎报文件显示折算真身（1.5 MB）。

**Deviations**
- lead 修法单 `Buffer.byteLength(f.contentBase64, 'base64') > maxBytes` 裸比对按原样落地后测试暴露密文膨胀误伤，修正为换算上界比对。方向不变（谎报大 blob 拒收），语义修正（诚实近上限文件不误杀）。字段名实际是 `f.blob`（contentBase64 是上传路径字段，票面笔误）。

**Tradeoffs**
- 边界 slop ≤2 字节（ceil 分桶，1048576 mod 3 = 1）：明文 ∈ (maxBytes, maxBytes+2] 可能漏放，MB 级上限下不可利用。
- 53B 开销常量耦合 encryption.ts 的 v1 形态（aes-256-gcm，iv 16B→24 b64 chars + tag 16B→24 chars）；crypto 参数若变，诚实文件导入用例红（天然哨兵）。
- 敌意非 v1 形态 blob：解码字节超上界照样拒收（原始字节直接撞界）；不超则放行（f.size 唯一防线不变，下载解密失败为既有行为，不扩散）。

**Open questions**
- 无

**验证**：目标文件 9/9 绿（新绕过负例红→绿 + 既有 8 用例零扰动）；后端全量 922 passed/5 skipped，1 套件失败=sanitization.middleware beforeAll 120s 冷启动超时（资源型 flaky，单跑 5/5 绿定性，非本改动引入）；tsc/lint 双 EXIT=0。

## [2026-12-30] #95 连接底表 >100 条截断修复（批次三）

**Design decisions**：
- 决策：方案 B（前端底表全量拉取）而非方案 A（后端专用聚合端点）。理由：① C4 先例同构——批 13b C4 已把**项目**底表 useProjects(1,500) 抬上限（commit 5a75c1f），连接底表是同款漏修，照搬先例一致性最高；② tags 是逗号串字段，SQL groupBy 拆不了，方案 A 后端也要全量拉轻量列内存计数，收益仅 payload 缩小而改动面大 5–10 倍；③ 后端 MAX_PAGE_SIZE=500 现成，后端零改动。
- 决策：mock 分页真实化——App.test.tsx 底表/展示 mock 按 page/pageSize 真实切片（对齐真实 API），行为测试在底表 100 截断下才真红（升级前 mock 无视 pageSize 回全量，行为测试假绿测不出截断；只有参数锁真红）。
- 决策：fixture 边界项放第 151 位（>500 上限线之下、>100 旧线之上）——证明「截断线从 100 挪到 500」本身，而非恰好踩 100/500 边界。

**Deviations**：
- C4 参数锁测试名曾被腐蚀误改（`useProjects(1, 500)` → `useProjects(底表, 500)`），当场发现恢复原文。
- 行为测试首版红因是 fixture 错误（hostConn.requiredVpnId='vpn-1' 未指向边界 VPN），非实现缺——修正 fixture 后红因回归「截断本因」。

**Tradeoffs**：
- >500 连接缺项仍挂账（App.tsx 注释固化，C4 同款口径）——量级证据（内网工具数百级）支持 500 上限内全量；真超 500 再立项聚合端点（升级条件注释在位）。
- mock slice 后 pagination.total 兜底从「data.length」改「source.length」（切片前总长）——对齐真实分页 total 语义，既有测试 fixture 均 ≤100 条不受影响。

**Open questions**：无新增（>500 缺项为已知挂账，非待决）。

---

## [2026-12-30] 五张 UX 小票批次（#90/#93/#94/#96/#97 剩余半截）（小票修复线）

**Design decisions**：
- 决策：#97 语义定案——读 requiredVpnId SetNull 真实行为后反转 lead 预设文案。CONN_004 前置保护使「删除被依赖 VPN」恒 409 拒绝而非 SetNull 解除（SetNull 仅 DB 兜底正常路径不可达），故确认框文案预告「需先解除依赖」而非「将解除 N 条」（后者虚假预告）。**备选曾考虑**：后端 deleteConnection 返回 vpnDependentCount——弃，CONN_004 保护使成功删除的 dependents 恒 0，字段零信息量；改用「前端本地过滤（projectConnections）」与凭据计数同模式（批次 C 5.2 先例）。备选「去掉 CONN_004 保护改真解除」——超小票范围且改变既有保护语义，弃。
- 决策：#96 修在共享 Modal 组件加 Escape（handleTrapKeyDown 容器级 keydown 分支，对齐 Sidebar 抽屉先例）——5 个共享 Modal 使用方一并受益；叠加 ConfirmModal 无误关（portal 子树事件不冒泡跨层）。X 按钮只加票面点名的 ProjectMembersModal（共享层加 X 需 title 结构且各 Modal header 布局异构有碰撞风险，不做）。
- 决策：#94 提交路径用 tags 同步快照而非只靠 onBlur——点击保存按钮时 blur 与 click 同轮批处理，onBlur 的 setState 不进当轮闭包，buildPayload 须用并好的快照（jsdom userEvent 实测此竞态真实存在）。
- 决策：#93 溢出暗示选滚动条样式（scrollbar-stable）而非渐隐遮罩——最小改，类已存在零新 CSS；h-[150px] 定高保留（防 Modal 高度跳动），滚动可达即满足「不静默裁切」。

**Deviations**：
- 后端 deleteConnection 返回形状未加 vpnDependentCount（lead 指令字面要求）——理由见 #97 语义定案；报告已向 lead 明示。
- #90 既有跨项目关联呈现口径 = 保留显示 + 禁选 option（lead 钦定）✓ 已按钦定落 + 票面评论说明。
- **审查 F1（lead 复审抓出，commit 7ed8b66 补完）**：#96 我加的 Escape 分支注释「焦点在确认框子树不冒泡」前提从未成立——ConfirmModal 非 portal、无 autoFocus，焦点留底层按钮，Esc 冒泡误关底层 Modal 致孤儿确认框（凭据揭示流最糟：孤儿 confirm 点确认 → API+审计已落、明文 setState 到已关 Modal）。教训：**给共享组件加键盘行为时，先核每个使用方叠加层的焦点归属**，注释里的行为前提要用测试锚定而非脑补。修法=取消按钮 autoFocus + ConfirmModal dialog onKeyDown Esc→onClose。

**Tradeoffs**：
- #90 后端零改动：connections 全局底表已在内存，过滤纯前端——备选「listConnections 加 VPN 过滤参数」属后端改 DTO+路由，收益零（数据已在内存），弃。
- #97 集成测试只锁保护语义三例（409/解除后可删/HOST 无保护）——「SetNull 兜底直改 DB」场景不可达不造（造出来的测试是假路径）。

**Open questions**：无新增。

**腐蚀事故记录**：本线 6 起，全部当场抓出修正——(1) 测试 fixture 'p2'→'a'；(2) 注释 IPsec→IPsEC；(3) 同一注释二次修正「拼接」→「拌接」再修回；(4) toast 文案无端改写「校验失败→未确认标签同步请重试」；(5) `} **finally {` 伪 token（语法级）；(6) git grep `\*\*` 输出 967 matches 系 rtk 改写层编造（真值 1 处 JSDoc），改用内置 Grep 工具复核。教训复验：**长 Edit 的 new_string 必须逐行核对**（#94 的 handleSubmit 整段替换一次带入 2 起腐蚀），Edit 后 git diff 亲读。

---

## [2026-12-29] 审查 A 修复：B1 IDOR 归属校验 + B2 归档 gate + B3–B7（fix agent 线）

**Design decisions**：
- 决策：B2 错误码新增 `CRED_004: 409「项目已归档，凭据不可变更」`而非复用 CONN_007。理由：语义对齐连接侧归档先例（409 状态码、「一律冻结」判定口径 `=== 'archived'`、admin 不豁免），message 域化防「连接不可变更」错位文案；ERROR_CODES 动态入 swagger 枚举零同步义务。备选：复用 CONN_007（message 错位，弃）。
- 决策：B1 归属校验放 service 层（controller 传 `req.params.id`），404 化（CRED_002/CRED_003）不泄露存在性；`downloadCredentialFile` 顺带补 `file.credentialId === credentialId` 匹配校验（审查报告点名的「文件不属于该凭据路径 → 404」标题失实处——旧实现同项目跨凭据路径恒 200）。备选：middleware 层 gate（连接域先例，但凭据域九路由逐一挂载重复且 create 无资源 id，弃）。
- 决策：B5 失败行经 `res.on('finish')` 判 403 落行（credentialDenyAudit 中间件挂 authMiddleware 之后、projectRoleMiddleware 之前——权限门直接 res 返回不过后续中间件，只能前置拦截），role 记项目成员角色、非成员记 'non-member'；禁用用户 403 同落（未遂访问亦是安全信号）。备选：改共享 projectRoleMiddleware 发事件（污染全域中间件，弃）。
- 决策：`updateCredential` 等签名 projectId 必传非可选——可选参数会让校验静默跳过，恰是审查批判的失效模式。

**Deviations**：
- B2 判定用 `p?.status === 'archived'`（仅拦 archived、项目缺失放行）而非任务字面 `!== 'active'`——与 archivedWriteGate 先例严格同构，且 mock 未配置（undefined）时自动放行，零 mock 灾难。
- 集成 B2 读不禁用例需 editor 是归档项目成员（projectRole 门成员资格在 gate 之前），fixture 补 projectMember.create。

**Tradeoffs**：
- B5 落行在 res 'finish' 后 fire-and-forget：测试用 `vi.waitFor` 轮询 DB（落行与响应完成间毫秒级竞态）；换来共享权限中间件零改动。

**Open questions**：无（5.6/5.7 两条裁决本次直接落地，顶部 OQ 已销）。

**腐蚀事故记录**：本会话 Edit/Write 起草中长文本时发生 8 起叙述混入/坏 token（'CRED_最终'/'findType'/'with type:' 等），全部当场回读修正；credentialService.test.ts 中段一次大 Edit 撕裂后放弃修补改 Write 全文重建。教训固化：Edit new_string ≤6 行、长内容 Write 全文+尾部抽查。

---

## [2026-12-29] 批次 C 接线收口：5.1 export/import + 5.2 #97 计数 + 5.3 VPN CUSTOM + 5.4 AC11（批次 C 线）

**Design decisions**：
- 决策：5.1 导出 blob 形态 = 「v1 四段 base64 串 UTF-8 字节」再 base64 编码为字符串（与 payload 密文同口径原样搬运）；导入 `new Uint8Array(Buffer.from(b64,'base64'))` 归一 driver adapter Bytes 形状（uploadCredentialFile 先例同款）。备选：导出存 hex（体积 +100%，弃）。
- 决策：5.1 逐文件上限校验放事务前（软校验，超限=可恢复状态，warnings 收集不拒绝）与 assertImportable 的硬校验（悬空引用=坏文件，422 快速失败零写入）分层——对齐 spec §9.2 两层语义。上限读 `getCredentialFileMaxMb()`（复用 service 函数含 NaN 守卫），清库口径**不清 systemSetting**——「按导入方当前上限」验收需要。
- 决策：5.1 凭据文件导入 = `deleteMany + create` 快照重建（幂等重导文件集恒等），文件 createdAt 随导出快照恢复（ExportCredentialFile.createdAt 可选，旧数据缺省=导入时刻）。备选：逐文件 upsert by filename（同名不同内容语义模糊，弃）。
- 决策：5.2 审计计数通道 = deleteConnection 返回 `{ id, credentialCount }`，detail.after.credentialCount 经 auditMiddleware envelope 自动携带（clonedFrom 先例同通道，零新机制）；计数在 `prisma.connection.delete` **之前**统计（删除后 cascade 即数不到）。备选：auditMiddleware 加自定义 detail 键（污染共享中间件，弃）。
- 决策：5.2 前端确认框计数源 = `credentialsForConnection`（App 已有的项目凭据列表本地过滤，与 chip 行同源同缓存），零后端新端点。备选：连接列表接口带 credentialCount 列（DTO+前端类型两处改，非最小）。
- 决策：5.3 CUSTOM 引导 = 静态提示行（任务钦定），不做「跳转新建附加凭据」入口——新建态连接无 id 无法附加凭据，入口需跨 Modal 回调链，超最小改动；spec §11 的「表单内引导不强制」语义静态行已满足。
- 决策：5.4 恢复 = 文件级真替换（断开 server+test 两连接 → 删主库+-wal/-shm/-journal → copyFileSync 备份顶回 → 独立 PrismaBetterSQLite3 客户端对照）——比「业务清库后导入」更贴 AC11 语义且零生产代码（纯验收测试）。

**Deviations**：
- ImportResult 加了 `credentials` 计数字段（spec §9.3 只要求 warnings）——对齐既有 projects/connections/members 计数形状，3 行内成本；adminDataController 审计 counts 同步补键。
- 5.1 集成测试重 IO 用例（导出 2MB blob JSON 往返/导入事务）显式 timeout 30s–120s——默认 5s 在负载下超时（实测单用例 274s 判死记录），vault 套件先例同款。

**Tradeoffs**：
- 5.4 恢复后对照用独立客户端直查 DB + decrypt/decryptBuffer，不复用 server app 实例打 HTTP——server 连接已断，重连需重建模块图；揭示/下载端点语义已由 vault 套件覆盖，AC11 验的是数据完整性，DB 层对照等价。

**Open questions**：无新增。B 线遗留 OQ「前端 fileLimitMb 预检是否接 settings」最终裁定：**维持现状不接**（GET settings 挂 admin 门，非 admin 读不到；后端 422 VAL_001 兜底 + amber 引导已闭环，CredentialModal:209——给非 admin 暴露 settings 需改权限门，超最小改动）。

**腐蚀事故记录**：本线 4 起，全部当场回读修正——(1) adminDataService Edit 笔误 `ExportMemberRoleFix` 伪类型；(2) 锚点 Edit 把 connections 趟 2 真代码替换成占位垃圾（立即恢复）；(3) ConnectionModal「no-op」Edit 实为插入重复警示行（组件测试 Found multiple elements 抓出）；(4) 测试用例 Edit 半成品死代码 + 误改按钮名（提交前自查发现）。教训复验：Edit 后 grep 锚点唯一性 + 中文标识符扫描（本线零残留）。

---

## [2026-12-28] #85 凭据管理 UI 原型（proto agent 线）

**Design decisions**
- 单文件零 CDN 依赖（纯 HTML+CSS+JS）：双击即开是硬约束，Tailwind CDN 离线白屏；CSS 手写复刻产品 slate 系 token。产物 `prototypes/credential-ui.html`，分支 `prototype/credential-ui`（orphan，仅此一文件，已 push 不开 PR）
- chip 视觉走 amber 系：区别于 tag（slate 灰）与 Via 行（indigo），凭据=钥匙语义
- 揭示粒度=凭据级（一次揭示=该凭据全部机密字段显形+一条审计），非字段级——对 #88「揭示审计粒度须定义」的原型默认答案，待用户反应
- 六类 tile picker 用 flex-wrap 自适应行高，不复刻协议网格 150px 固定高裁切（#88 B1 教训内化）
- 假上传演示步进用独立计数器：第 1 次=12MB 成功、第 2 次=60MB 超限拦截+下载链接字段高亮（初版用文件数阈值，mock 初始已有 3 文件导致直接进超限分支，实测发现后改）

**Deviations**
- 无（A1/A2 已锁定范围内工作；六类模板/揭示权限/级联/文件上限口径全部沿用 #84 基线）

**Tradeoffs**
- 连接删除演示=真删 mock 数据（菜单项带 N 计数、confirm 含级联警告文案，刷新重置）——备选「只 toast 不真删」不够真实
- viewer 可见 chips 并可打开查看 Modal（元数据+lock 提示条，无揭示/编辑）——备选「viewer 完全隐藏 chips」信息损失大，chips 名称/类型属元数据面

**Open questions**（等用户实机反应，已反馈 team-lead）
- [ ] chip 行位置：现置于 tag 行之后、主按钮之前——若实机觉挤，备选位=紧贴 PASS 行下方
- [ ] 揭示二次确认形态=弹 confirm 框；备选 inline 二段式按钮（按钮变「确认揭示？」）
- [ ] 揭示粒度凭据级 vs 字段级（Design decisions 第 3 条）

## [2026-12-26] 批 17 be17 线:#67 砍挑战流 + #63 根因定案 ✅

### Design decisions
- [2026-12-26] 决策:#63 产出走「中间件层通用修复」而非固化约定。理由:修复是一行快照(paramsId),通用覆盖一切 POST 子路径拒绝(transfer 422/409 拒绝行 resourceId 同步修复,全量跑旁证);固化约定会让所有后来者永久背「POST 拒绝须程序化留痕」的认知税。备选:固化约定(任务产出选项 2,程序化补行保留)。
- [2026-12-26] 决策:mfa.integration.test.ts 绑定前置改走自助流 enable-setup/enable-confirm 真实链路而非 DB 直改造已绑定态。理由:真实链路免造密文 totpSecret(测试环境加密 key 耦合),且与生产路径同构;全分支覆盖不丢(mfaLifecycle 文件已有 enable 流错码/422/守卫/审计全链,本文件只作前置)。
- [2026-12-26] 决策:login 的 mfaStage 判定(authService.ts:40 `secret ? 'verify' : 'setup'`)不动。理由:动它没有好落点——遗留用户若被当单因子放行等于靠历史数据 bug 自动解锁 2FA(安全语义更危险);若当 verify 恒 400 卡死。FE setup 分支由 fe17 砍后,遗留态用户卡挑战页 → admin mfa-reset 官方逃生通道语义自洽。

### Deviations
- 「安全③」用例的 session 断言从硬编码 0 改为相对计数(login 前后不变):绑定前置的单因子登录建了基线 1,原硬编码在新流程恒红;D4「不撤 session」锚点同步改相对+基线 3。
- PROJECT_TRANSFER 审计断言加 result=success 过滤:修复后 POST 子路径拒绝行 resourceId 不再 null,3 个 admin 422/409 failure 行进入断言 where(修复生效旁证),按新语义对齐原断言意图。

### Tradeoffs
- #63 修复快照 paramsId 只覆盖 params.id 兜底,不快照整个 params(member 的 uid 兜底此前就被 review 修掉了,现无消费方)。备选:快照整个 req.params(通用性更彻底)——YAGNI,有新消费方再扩。

### Open questions
- compose 栈卷库(sqlite-data 卷)有否同态遗留用户:本机 Docker daemon 未运行无法核查;若部署环境曾跑过批 16 前版本且造过 enabled+secret=null 用户,需按同语义清(admin mfa-reset 或直改)。

---

## [2026-12-24] P2 批 16:立项批——安全主线+清尾(票务落定,未开工)

**Sizing 判定:立项阶段单人**(grill+侦察+落票,无代码);批 16 实施开工时另做 sizing。

**立项(grill 两轮+builder check)**:定位=混合(批 16 安全主线 #57+#59 / 批 17 清尾 #55/#58/#60/#61/#62/#63);8 票全进;3 条遗留 OQ 裁决+2 条已做勾销;立项形态沿用惯例。Design doc:`docs/superpowers/specs/2026-12-24-p2-design.md`。

### Design decisions
- [2026-12-24] 决策:**D4 admin 代解绑=新建 MFA 专属端点替代 PATCH twoFactorEnabled 字段**(用户拍板,否决维持 PATCH)——builder check 实锤 admin 通道已存在(票 #30/#31,批 14 验收漏看→发现②失实),PATCH 通道审计走 USER_UPDATE 旁路;BREAKING 契约变更换审计口径统一。备选:维持 PATCH(改动面小但 #59 契约形同虚设)。
- [2026-12-24] 决策:**自助启用走 access-token 新端点复用 twoFactorService + confirm 事务内置位**(用户拍板)——三端点全挂 mfaAuthMiddleware(只认挑战 token)复用非零修改;verifyMfa 建新 session 不能当再验证。备选:双 token 改造(踩登录二段 anti-goal)/挑战 token 换发(UX 绕)。
- [2026-12-24] 决策:**spec 审查 4 补丁**(一致性/影响面/无回归三维度):①loadGuardedUser 守卫参数化(enabled 前置按通道区分,否则自助流被 service 内部守卫挡死)②disable 再验证复用底层校验绕过 session 建立③swagger 对账测试 operations 断言同步④迁移面补 UpdateUserInput 摘除+userController.test.ts 单测。

### 落票与卫生
- 父票 **#64** + 8 子票 triage(全部 ready-for-agent,票面批次归属评论在案);#57 票面订正评论(发现①②失实修正)
- `integrate-backend-api` 归档 `2026-12-24-integrate-backend-api`(ARCHIVE-NOTE 注明 24 条未勾全为历史批次实际覆盖)
- notes 顶部 5 条遗留 OQ 补裁决标注

### Deviations
- **跨会话 Read 失真事件**:本会话(2026-12-01 启动,跨 23 天+context 压缩)今日 Read notes 顶部 OQ 显示 5 条「未勾」,实为 f7de322 已勾状态——上下文压缩重建的读取输出偏差,git show HEAD 实锤订正。教训:**跨压缩会话的文件状态断言以 git 为准,不信会话内历史读取**。

### Open questions
- (无——design doc §8 空;批 16 开工时做 sizing)

---

## [2026-12-01] P2 批 15:合流批——PR #56 合入 main + P1 收官 ✅

**Sizing 判定:单人串行**(纯票务/git 操作,无代码改动,不组队)。

**用户拍板(开工三问)**:①合流后关父票 #27 ✅;②mfa 生命周期缺口立项合并一张 P2 票 → **#57 已开**(needs-triage);③merge 方式 **merge commit**(否决 squash/rebase:几百 commit 原始 sha 是 notes/票评引用链,压掉即悬空)。

### 进度
- [x] PR #56 转 ready → merge commit `caf630f`(2026-12-01T03:05:23Z,mergeable=MERGEABLE 预检过)
- [x] main CI 首跑绿:run `46565944366`(backend + frontend 双 success,headSha=merge commit)
- [x] #27 关票:收官评论(issuecomment-7299369948)→ closed;26/26 子票 + 父票全关,**Phase2-P1 正式收官**
- [x] #57 mfa P2 票立项(needs-triage);notes 顶部 OQ 发现①②勾销
- [x] 6 张无票源补开 #58–#63(needs-triage)——P2 backlog 落票务系统,规划下会话

### Design decisions
- [2026-12-01] 决策:**合流前实锤三连**(PR state=MERGED/mergeCommit 查证、run conclusion 查证、CI watch exit≠结论以 conclusion API 为准)——ready 行输出吞 merge 确认,状态查证补位。
- [2026-12-01] 决策:**#27 关票评论含 P2 去向清单**(26 子票+总验收+质量门+合流 sha+P2 源盘点)——父票关票留审计闭环,P2 规划入口可从票面追溯。

### P2 源盘点(合流后产出,待规划)
已开票全 8 张(needs-triage):#55 a11y 基线 / #57 mfa 生命周期 / **#58 Zap 死链路砍除 / #59 2FA 爆破可见性审计(契约变更)/ #60 WAL runbook spec 修订 / #61 生产 404 页自定义 / #62 refresh 401 console 噪音 / #63 clone 409 审计根因定位(Express 5.2.1 错误流)**——#58–#63 系用户拍板「开齐票,P2 规划下会话」补开;其中 Zap/2FA 审计两源批 13a 裁决时标注「立项 backlog」但从未实际开票,本次落票务系统。

### Open questions
- (P2 范围与批次切分待用户拍板——见顶部清单)

---

## [2026-11-20] P1 批 14:#53 浏览器级总验收 ✅

**Sizing 判定:单人串行**(浏览器 MCP 单实例资源+批 13b 实锤「终版验收必须无并行负载亲跑」,拆并行得不偿失)。

**收官(2026-11-20 lead 终验)**:12 条验收路径全过,#53 关票(证据流水+收官裁决两评论在票)。质量门九门 EXIT=0 无负载亲跑:**backend 809 / shared 59 / frontend 355**(P2 起点基线;frontend +1 vs 交接文档 354 系记载偏差,工作树零改动核对在案)。console 全程零脏(唯一 issue=已知 a11y 基线→**#55 已开票**)。compose 三项全过(生产 404 语义/生产卫生/备份 runbook 全链)。**26/26 子票全关,#27 关票待用户确认。**

### 进度(收官版)

- [x] 环境:双栈起(dev 3000/3001)、探针三绿、造数核对(121/154/5)、console 基线一致(form field id/name ×2,零 error 零 warn)
- [x] 路径 5 金矿全项(chips OR 判别性实验/搜索/最近访问/clone 密码等价/stats 对照)
- [x] B3 username:'none' 真机双边界(A:SSH 字面量保留;B:切 HTTPS 哨兵清 null+port 2222→443 自动跟随)
- [x] 路径 6 协议(5 协议表单语义/.rdp blob 拦截/命令串复制 toast)
- [x] 路径 7 项目增强(深拷贝/转让 API 双侧复核/归档循环/删除 confirm)
- [x] 路径 9 dev 侧(api-docs 渲染+探针语义分层)
- [x] 路径 10 移动视口(375px focus trap 回归 ✅/分页 155=100+55)
- [x] 路径 2 2FA 全链(2 条验收发现挂 OQ;acctest48 已 DB 复原)
- [x] 路径 1 密码重置全链(admin 代重置/一次性链接/自助改密/会话空窗 DB 实锤 session=0/forgot-password 防枚举)
- [x] 路径 3 WS(可疑 IP 1001 精确触发一窗一次/MutationObserver 捕 WS 直推 toast/断线重连 hook 单测锁定+握手 OPEN)
- [x] 路径 8 导入导出(126/155 逐字段 0 错配/密码密文逐字节等价/指纹 422/一窗一次备份 52ms)
- [x] 路径 11 dev 侧卫生(console 零脏+network 73 请求零失败)
- [x] compose 三项:生产 404(SPA 404 非 Swagger,backend 无端口映射)/生产卫生(refresh 401 噪音挂账)/**备份 runbook 全链**(备份→下载 SQLite 头验证→灾难模拟→停栈替换→演练项目回归)
- [x] 路径 12:九门全零(终值见上)
- [x] 证据贴票→#53 关票;draft PR 预演随收尾执行(ci.yml `pull_request: {}` 无过滤实锤)

### Design decisions
- [2026-11-20] 决策:**破坏性路径压轴+账号状态复原纪律**——路径 8(清库导入)放最后;路径 1/2(改密/绑 2FA)验完即复原(acctest48 密码改动在案,2FA DB 直清)。理由:改密撤 session/2FA 锁死会毁后续全部验收。
- [2026-11-20] 决策:**2FA 实验品 acctest48+DB 层复原**(发现无解绑端点后)——dev 环境 DB 直清等价 disable,验收后账号回原始态;「解绑端点缺失」本身升级为验收发现挂 OQ。
- [2026-11-20] 决策:**路径 8 走 node 脚本编排**(导入导出无前端 UI,纯 API 功能)——文件落盘不烧 context;等价对比用 DB 逐字段(比 API 列表硬:API 列表默认过滤 archived 导致首验 false 假阴性,口径教训在案)。
- [2026-11-20] 决策:**draft PR 预演留 #53 收尾后**——ci.yml `pull_request: {}` 无过滤实锤可行,开 draft PR 让 fresh runner CI 首跑提前暴露 prisma generate 类风险。

### Deviations
- acctest48 密码非交接文档记载的 LeadTest123(历史批次已改)——以新密码 Acctest48#2027 为准,交接文档失真已在证据文件标注。
- 路径 4 备份端点首打 POST /backups 404 系脚本路径笔误(真实挂载 /api/v1/admin/backups,Swagger 注释一致)——非应用缺陷。
- **Draft PR #56 fresh runner 首跑红(1m21s,批 14 收官后):CI 无 .env→unit 测试 collection throw**(env.ts requireEnv 四变量;本机绿=vitest 自动加载 backend/.env,CI checkout 无该文件)——本地无 .env 复现锁根因;同款性质=P0「CI prisma generate 遗漏」。另 2 红(backup 失败通知 0 条、ws shutdown)。**六轮 CI 修复链全绿收束(44718650018:backend 2m2s+frontend 54s,commit 链 dea999c→2288cb0→32066c6→ccf851f)**:①projectService.test 补 test/helpers/env 首位 import(项目既有 helper 即为此设计,`||=` 兜底语义,勿走 ci.yml env 注入——占位值会污染 helper 的 || =)②ws shutdown 双连接 waitFor(c1-only await 在 CI 快机抢跑)③backup 失败注入改 vi.spyOn(fs.mkdirSync) 函数级 mock——**fs 语义注入(文件路径/文件下子路径)在 Linux recursive mkdir 下静默成功,平台差不可作注入面**;waitFor 落行兜底保留。**教训:本机 Windows 恒绿 ≠ 跨平台行为一致;失败注入优先函数级 mock 而非文件系统构造。**

### Tradeoffs
- **备份替换 SQLite 必须清 WAL 残留**(首跑「database disk image is malformed」根因:cp 主文件后卷内残留 -wal/-shm 与新库页结构不匹配;备份文件本身完好,Prisma 直读副本 integrity OK)——正确 runbook=`cp backup.db prod.db && rm -f prod.db-wal prod.db-shm`。纯验证票不改 spec,批 15 修订候选。
- 验收期临时数据全自净:克隆连接/项目已删、acctest48 mfa 三字段 DB 全清(20 恢复码删+开关关+secret 清)、compose 演练项目随恢复闭环回归、compose 栈已停。
- emulate 视口渲染延迟秒级(memory 预期内):分页翻页轮询 3s 后数据到位;resize_page 不被支持用 emulate viewport 替代。

### Open questions
- (挂顶部清单:验收发现①②——mfa 生命周期完整缺口,候选合并 P2 票)



## [2026-11-14] P1 批 13b：B 类 8 条功能全做 ✅

**用户裁决（2026-11-14）**：B 类 8 条「总验收前全做」；批量归档 UI 形态拍板 **管理后台项目页**（新建 /admin/projects 独立页，非 Sidebar 多选）。

**收官数据（2026-11-14 lead 终验）**：质量门终值 **backend 809 / shared 59 / frontend 354** 八门全 EXIT=0（基线 767/59/321 → +42/+0/+33）；backend 首验 2 timeout 型红（performance.api 403/schema 索引——与本批 diff 零交集）系双 reviewer 并行负载 flaky，无负载二验 292s 全绿坐实（单跑 10/10 绿同证）。commit 链 16 个（be×7 + wb×1 + cs×2 + lead×2 + 本 docs）。真机八项全过：C1 AdminProjectsPage 全链（批量归档 confirm→恢复免确认→121↔119↔121 零损循环）/A1 归档写禁制 API 直写（四写端点全 409 CONN_007+活跃对照 201）/全局协议分布徽章（活跃聚合 SSH 130 等）/chips 多选（URL ?tags= 真相源+三 chip 并存 pressed+并集 5 条 OR 自洽）/搜索后端化（b-proj-01→精确 10+total 一致）/底表 500（121 项目全量首屏）/focus trap 双向环绕（真机抓 display:none 静默拒绝 bug 已修 46dec2b）/haspopup="menu" 全站 a11y 树。**顶部 OQ 清单 8 条 B 类全部勾选（回读校验通过），OQ 清单归零——批 14 #53 浏览器级总验收扫无挂账最终形态解锁。**

### Design decisions（lead 裁决·收官增补）
- [2026-11-14] 决策：**A1 clone 拒绝审计程序化补行**（commit 1564e7a）——review 修复期四轮探针实锤「patch 通道对 POST /:id/clone 的 409 不落行」（裸 create/update/delete 409 落行、clone 201 落行、无 logger error；Express 5.2.1 错误流与 auditMiddleware res.json patch 的交互分裂，根因未明挂 OQ）——实测行为定修复面：clone 分支抛错前程序化落行（import 403 先例），其余三 op 维持 patch 通道防双写，程序化行与 patch 行逐字段同形状（waitForAudit 断言零改动即锁）。
- [2026-11-14] 决策：**focus trap display:none 过滤三态判定**（commit 46dec2b）——真机 375px 实测抓到 wb 移交清单预言的盲区（jsdom 无 focusability）：移动态抽屉 DOM 首元素是 display:none 的桌面折叠按钮，Tab 环回 focus() 被 Chrome 静默拒绝。修复判定式 `offsetParent!==null || getComputedStyle().display!=='none'` 三态兼容（真浏览器/隐藏元素/jsdom 恒 null 全保留），纯 offsetParent 过滤会全滤掉 jsdom 集合致既有用例崩。备选：checkVisibility API（jsdom 无此 API 仍需兜底——弃）。
- [2026-11-14] 决策：批量恢复**免 confirm**（真机实测 cs 线裁量追认）——归档=冻结语义需确认（危险方向），恢复=解冻无损直行（安全方向）；对称性裁量为合理产品决策记录在案。

### Deviations
- cs 完工报告漏报 ConnectionCard.test.tsx 改动（测试断言改了组件未改未 commit）——lead 亲修组件合璧收口（fecea41），报告 vs 落盘真相核对纪律再 +1。
- CONN_005 撞名对照实验不可达——clone「(副本)」递增避让使撞名恒 201，语义性 409 不可构造（探针意外产出该事实，固化进 OQ 挂账）。

### Tradeoffs（review 战果与挂账）
- 双轴 review 合计 **0 blocker / 0 major / 4 minor / 7 nit**（spec 轴 14/14 AC 满足+A1 审计链亲核成立+A2 无恒真突击零残留；std 轴六维度全过，测试质量为本批亮点）；lead 亲修 7 项（4 minor+2 nit+1 spec-nit 断言补强），挂账 4 项（AdminProjectsPage 双分页常量同值异源/ProjectMenuItem 函数体内定义/aggregateStats 12 行重复可抽 helper/useGlobalConnectionStats 项目视图恒查——均零行为风险随下批顺手）。
- C4 底表(500)/展示列表(100) page=1 不再同 key 去重（代价一次并发 GET，注释在位）；A6 抬 500 的「联动面回扫」教训：constants 注释/测试名/跨线注释引用三处漂移（std 轴 3 minor 同根因）——常量语义变更的回扫面必须含前端注释文案。

### Open questions（本批新挂）
- **auditMiddleware patch 通道对 clone 409 的落行分裂根因**（A1 修复期实锤）：POST /:id/clone 的 gate 拒绝路径 res.json patch 不触发（同构 update/delete 落行正常、clone 201 正常、无错误日志）——已程序化绕行不阻塞，Express 5.2.1 错误流交互根因待后续票定位（防未来其他 POST 子路径路由重蹈）。
- **B3 username:'none' 真机未做**：单测 3 用例锁双边界（存量哨兵清值/真实输入 "none" 保留），真机路径与「编辑保存」通用链路同构无新增暴露面，#53 总验收时顺带扫。

**团队构成**：3× implementer(sonnet) 三线并行 + lead 收口——**be**（backend+shared 独占：写禁制/tags OR 契约/batch-restore/全局 stats 端点/projects q 参数）∥ **wb**（Sidebar/ConnectionModal/queries useProjects 段：focus trap+dialog name/搜索后端化/username:'none' 清值/haspopup+closeMenuAnd nit 的 Sidebar 侧）∥ **cs**（AdminProjectsPage 新页/App/FilterBar/queries 其余段：批量归档恢复页/tag chips 多选/全局分布 UI/底表 500/nit 的 App 侧）。queries.ts 双线分区所有权（useProjects=wb / useConnections+新增 hook=cs）+ commit 时序纪律（wb 先 commit，cs 后动 queries）。

### Design decisions(lead 裁决)
- [2026-11-14] 决策：tags 契约**替换** `tag:string` → `tags:string`（URL 逗号分隔，N 值间 OR、每值仍四条件包夹）——内部 API 零第三方消费，双参数并存兼容属过度设计。备选：tag+tags 并存（为何没选：无存量消费方需兼容）。
- [2026-11-14] 决策：写禁制 **CONN_007 409**（'项目已归档，连接不可变更'）+ import 403 留痕先例（程序化 writeSystemAudit 再抛错）——读端点与 launch 直连不拦（归档=只读展示+消费语义）；换项目双向（源/目标 archived）均拦。
- [2026-11-14] 决策：全局分布挂 **GET /connections/stats**（authMiddleware，用户可见活跃项目聚合，形状对齐 shared ConnectionStats）——Express 参数路由陷阱：/stats 须注册于 /:id 之前（prompt 已标注）。
- [2026-11-14] 决策：Sidebar 搜索**走后端 q**（候选三：搜索态禁翻页/后端 q/加提示——选 q：覆盖全量+翻页一致+connections q 先例；projects list 原无 q 参数由 be 线承做）；Sidebar 300ms debounce；底表不带 q（依赖查找全量口径不变）。
- [2026-11-14] 决策：底表 100→**500**（内网量级余量；>500 场景挂账说明随注释）。
- [2026-11-14] 决策：**batch-restore 端点由 be 线对称补齐**（照 batch-archive 全链镜像含幂等/审计）——避免 cs 线循环调单项目恢复端点。

### be 线施工日志（impl-13b-be，5 票全绿）

**质量门终值（五门全 EXIT=0）**：backend vitest **809/809**（基线 767→+42，含 A6）/ shared vitest **59/59** / backend lint / backend tsc / shared tsc。commits：`f2fcc2f` A1 → `45f2b87` A2 → `629e9a7` A3 → `c53de87` A4 → `9545b7a` A5 → `6e0d79d` 质量门收尾 → `e384fd7` A6 追加票（每票分组精确 add，未裹挟 fe 并行线）。A6：MAX_PAGE_SIZE 100→500 全局抬（六 service Math.min 走 shared 常量自动跟随，grep 核无硬编码残留；audit/notification clamp 断言订正 600→钳500 + projects 补 take 500 用例）。

**Design decisions**：
- [2026-11-14] 决策：A1 审计留痕**复用前置 auditMiddleware 自动落行而非程序化双写**——connection 四写路由 auditMiddleware 挂在 role 门之前，res.json patch 捕获 409 envelope 自动落 failure 行（reason=CONN_007）；import 路由需程序化是因其根本未挂 auditMiddleware。备选：照票面先例程序化 writeSystemAudit 再抛错（为何没选：与自动通道双写污染审计轨迹）。create 拒绝行 resourceId=null（连接实体尚不存在），projectId 经 AppError details 进响应体。
- [2026-11-14] 决策：A1 gate 挂 projectRoleMiddleware **之后**（先权限后状态）——无权限者 403 不泄露项目归档态；admin 不豁免（「一律」语义）。
- [2026-11-14] 决策：A1 依赖侧（requiredVpnId 指向归档项目 VPN）**防御性显式检查**——现状 validateVpnDependency 同项目约束使该侧被项目侧检查传递覆盖，显式检查不依赖该传递性，未来约束放松不静默失守。
- [2026-11-14] 决策：A3 批量归档/恢复**表驱动内核 batchSetStatus 共用**（两公开函数各自构造响应键名 archived/restored）——镜像语义零逻辑分叉；幂等条件=状态已一致（targetStatus）skip 零审计。
- [2026-11-14] 决策：A5 翻页用例**自洽断言不假设 copy 次数**——命中集含深拷贝 describe 产生的副本们（递增用例可产生 (副本) 2），断言检索 total 与翻页 total 不漂移而非硬编码 2。

**Deviations**：
- A2 红阶段未单独 proxy 复跑（断言写于实现前、实现与测试同批落地），绿验证 161/161 EXIT=0 全量可复核；其余四票均真红确认在案。
- A4 红测试首版用 TELNET 造数 422——TELNET 不在协议注册表（十协议），期望值脑补改 TODESK（顺带覆盖设备码 hostSemantics）。

**Tradeoffs**：
- 本会话生成层损坏高发（7 次大面积伪语法/占位符/引号丢失），改用 **python heredoc 写入 + sed 抽查**后零复发；Edit 长段是重灾区。
- A1 create 拒绝行 resourceId=null 语义：连接实体尚不存在，追溯链=userId+action+reason+ip（projectId 在响应 error.details）。

**Open questions**：
- 无新挂。A1 拦截语义若未来要 admin 豁免（如运维修数据）需契约变更再议。

---

## [2026-11-13] P1 批 13a：OQ 大裁决落地(8 小修)∥ #54 通知中心补强 ✅

**收官数据**:lead 亲验六门 **backend 767/767 ×2 轮(161s/246s)/ shared 59 / frontend 321**(基线 751/59/303 → +16/+0/+18);2 commits 推 origin(`e8bc951` 主票 → `7c01588` review 补强);#54 关票带证据评论;顶部 OQ 清单 8 勾 8 划(16/16 脚本计数校验+加粗损伤修复回读验证)。真机:#54 三 AC 全过(角标 25→0/加载更多 +5 翻完隐藏/a11y 实装抽验)。

**用户裁决(2026-11-12)**:A 类 6 条小修全修 + C 评估升入 2 条(越界页码钳制/chunked nginx 留痕)= **8 条小修合包**;**B 类 8 条功能「总验收前全做」**(→ 批 13b);C 维持现状 6 条划掉;C 立项 P2 ×2(mfa 二段流审计/Zap 死链路砍除,已转移 phase2-backlog)。**排程**:13a(本批)→ 13b(B 类)→ 14(#53 总验收,扫最终形态)→ 15(合流)。

**团队构成**:2× implementer(sonnet)并行(文件所有权 backend+nginx vs frontend+notification 隔离,swagger.test.ts 双块各改各区域)+ 双轴 reviewer ×2 + lead 收口。**批 13a 事故与处置**:impl-13a-be 后台全量挂住(idle 空等,进程查证 11:05 后无活跃 vitest/僵尸残留组)→ lead 接管终版两轮亲跑,be 只补程序性报告——「agent idle 报告缺失/后台挂住」处置配方:**进程级查证 + git diff 地面真相盘点 + lead 接管验收**,零上下文损失。

### Design decisions(lead 裁决)
- [2026-11-13] 决策:read-all 门禁口径 **401+双用户隔离用例替代票面 403**——端点无 :id 参数+where 强制 userId 过滤,天然无越权面(对照 PATCH /:id/read 的 NOTIF_002 形态);票面 403 意图由隔离用例承载,报告注明。
- [2026-11-13] 决策:未读保留上限采纳**票面自建建议值 200**(票面作者即用户);落 notificationCleaner 常量非 env。
- [2026-11-13] 决策:too.large→413 SYS_003 **顺带修**(be 上报裁量,lead 批准)——同一超限行为两种错误码是契约不一致;nginx 硬顶只是部署兜底,代码语义一致性独立成立。
- [2026-11-13] 决策:终版全量两轮 **lead 接管亲跑**(be 后台挂住)——验收证据链不依赖挂住的 agent 后台任务。
- [2026-11-13] 决策:review 修复 3 行文本 **lead 亲修不派回**——往返成本超过改动本身;派回配方适用于成批修复。

### Deviations
- fe「角标 pageSize 50→20」行为微调:对齐票面「每页 20」口径,lead 真机抽验角标行为正常。
- be supertest 假红教训:`.send(stream)` 静默不发 body(422 空载荷 112ms 假象),改 http.request 手工 chunked+51mb 真实传输(618ms)拿真红——已固化测试注释。

### Tradeoffs(review 战果:两轴 0 major,可合×2)
- spec 轴:OQ 8 条逐条闭环 + #54 AC 逐条 + 双线交叉零冲突 + be 报告矛盾点 diff 实证(authMiddleware→importRoleGate 单判定,报告笔误记档)。minor ×2:PayloadTooLarge 文档滞后(lead 亲修)/notes 收尾职责(lead 已补)。
- std 轴:importRoleGate 与 roleMiddleware **逐行等价**验证、cap 并发安全(clean/cap 操作集合不相交)、useInfiniteQuery 不可变更新、双线风格无割裂。minor ×1:dialog accessible name 归 13b focus trap 同域。
- nit 挂账随 13b:closeMenuAnd 属性收敛/haspopup="menu"/Pagination 下界钳制。

### Open questions
- 批 13a 无新挂 OQ;「转让候选分页」系 lead 分组遗漏,按 C 口径补裁划掉(与 membersModal 同边界有提示文案先例)。

---

## [2026-11-12] P1 批 12：#51 Swagger 文档 ✅

**收官数据**：质量门 lead 亲验 **backend 751 / shared 59 / frontend 303**（基线 740/59/303 → +11/+0/+0）六门全 EXIT=0；2 commits（`e1cd6be` feat → `efc3b42` fix）+ 本 docs commit 推 origin；#51 关票带证据评论。真机：AC 三条全过（三层对账 59/production 双 404/三门零）。**#51 关后 P1 26 子票完成 25 张，仅剩 #53（浏览器级总验收）+ 父票 #27 + backlog #54。**

**团队构成**：1× implementer(sonnet) 全量 TDD 红→绿 + 2× reviewer(sonnet) 双轴(批 5-11 配方)+ lead 收口。**#54 裁决后置批 13**:spec 178 行「Swagger(端点票后)」权威口径——#54 新增 markAllRead 端点会重演依赖边违反,且 notificationRoutes.ts 双票同碰。

### Review 战果（两轴 4 报告 → 12 项全修 fix `efc3b42`）
- spec 轴：**2 major**（register 注解三重失真：虚构 role:'member' 枚举/required 误标/漏必填 nickname——照文档必 422；users PATCH example `enabled` 字段不存在）+ 5 minor（batch-archive 不可达 404/403、DELETE 漏 409、reset-link 漏 429、422 族六段漏列、guard 用例 tautology）+ 1 nit（mfa security 折中说明）。
- std 轴：0 major 可合，2 minor（ERROR_CODE_ENUM 人工同步腐化、guard 用例零约束力——与 spec 轴互证）+ 4 nit。
- 修复全部为注解/测试/config 文本，零运行时行为变更（仅 toLowerCase 语义强化）；lead 亲验三门 + tsx 直拉 spec 逐点核对 12 项全体现。

### Tradeoffs
- **对账测试只锁 operations 数**：响应块内部错位（impl 本轮 splice 插点数错 7 处）对账测试抓到 59→52→56 漂移但定位靠「逐端点 responses 键审计」才见底——响应码快照测试候选挂 OQ（面太宽，impl 交 lead 裁量，本票未加）。
- **guard 用例锁结构用源码文本断言**（readFileSync+CRLF 安全 phrase）：丑但把「删 guard/移出 guard」变成可回归红项；resetModules 动态 import server 方案因顶层 listen 副作用重被否。
- **AC2 不借 compose 栈**：compose .env=development 非生产形态，本地 NODE_ENV=production 实测（UI/JSON 双 404+health 200 对照）才是有效生产口径。

### Design decisions(lead 裁决)
- [2026-11-12] 决策：Swagger UI/JSON 端点路径按票面 AC 口径 **/api-docs**（含 spec「15. Swagger」节同口径「/api-docs 仅非生产暴露」）；design §13 旧口径 `GET /api/v1/docs` 不采用。备选：/api/v1/docs（为何没选：票面 AC 与 spec 两权威源一致，design 为旧稿）。
- [2026-11-12] 决策：**单 implementer 不拆并行**——注解工作同构性强、单一真相源红线（快照 §4 双配置反例），拆并行有注解风格分裂风险。
- [2026-11-12] 决策：AC2「生产 404 实测」走**本地 NODE_ENV=production 覆盖起进程**（UI/JSON 双 404 + health 200 对照），不借 compose 栈——compose 的 .env 是 development（Dockerfile 也不设 NODE_ENV），compose 生产形态缺失 NODE_ENV 属既有部署话题非本票范围。

### impl 三个实坑（后续票消费）
1. **swagger-ui-express 是 CJS 整体导出**：named import 在 esbuild interop 下 `swaggerUi.serve` 为 undefined（server.ts 实炸）——namespace import（`import * as swaggerUi`）修复，类型走 `import type`。
2. **CRLF 锚点失配**：server.ts 与 12 个 route 文件均 CRLF，多行 Edit 锚点恒失配（memory `crlf-anchor-mismatch` 再应验）——走 CRLF 感知 node 补丁脚本（锚点唯一性计数校验，失败不写回）；中文标点锚点也失配过一次，换纯 ASCII 解决。
3. **swagger-ui 本体选项（persistAuthorization 等）须经 `swaggerOptions` 透传**——@types 的 SwaggerUiOptions 只覆盖 HTML 壳层字段。

### lead 真机验收（AC 三条全过，feat commit `e1cd6be`）
- **AC1**：浏览器实测 `/api-docs/`——spec 层 59 ops/48 paths/12 tags 全对上路由表；DOM 渲染层 12 tag 全展开后 opblock 精确 59（注意 Swagger UI 懒渲染：收起 tag 不渲染 opblock，精确计数须逐 tag 点开，且已展开 tag 再点击会 toggle 收起）；console 仅 1 条 Swagger UI 库自身 filter 输入框 a11y issue（上游基线，归 a11y 基线票挂账）。
- **AC2**：本地 NODE_ENV=production 实测 /api-docs/ 与 /api-docs/swagger.json 双 404，health 200 对照（404 系未挂载而非服务异常）。
- **AC3**：lead 亲验 eslint/tsc EXIT=0、vitest 751/751。

### Open questions(本批新挂)
- **backend 全量 vitest 并发 flaky**（批 12 lead 亲验撞红）：751 用例全量首验撞 2 时序断言红（clone 审计行 0 条/WS shutdown readyState 2=CLOSING），单跑 2 文件 23 用例绿 + 全量二验 751 绿——同代码三跑绿/红/绿实锤非本票回归；候选修法=锁 threads 池（前端 #26 方案 A 先例）或 vitest.retry，交裁决。

---

## [2026-11-12] P1 批 11：#48 项目管理前端 ∥ #50 数据导入导出 ✅

**收官数据**：质量门终值 lead 亲测 **backend 740 / shared 59 / frontend 303**（基线 715/59/278 → +25/+0/+25）六门全 EXIT=0；4 commits 全推 origin（`2df97bd` #48 feat → `82f2344` #50 feat → `d88f8e1` #48 fix → `bb64d21` #50 fix → 本 docs commit）；#48/#50 关票带证据评论。真机：#48 四操作+AC2 权限边界+失效态全过、#50 全链脚本两轮（修复后复验）全过、#49 移焦 OQ 销账。**#50 关后 #51（Swagger）解锁——唯一剩余后端端点票。**

### 会话中断与团队重建
- **中断事故（批 9 同款第 3 次）**：11-06 两 impl+4 reviewer 全员完工 idle 后会话中断 6 天（→11-12），resume 时团队全消亡、review 报告全在手、工作树仅剩 feat commits——**报告在手重 spawn 续任**配方再验证（fixer-48/fixer-50 只发修复清单+commit diff 指引，零上下文损失）。
- **fixer 生成层损坏 ×6**（两 fixer 合计）：test 文件被吃 `it` 头/括号损坏/注释截断/Edit 输出垃圾文本——均按「生成层损坏必回读」当场回读修复，最终以 lead 亲测三门背书。IDE 诊断伪影 +3 轮（transferProject redeclare/Sidebar 括号/redactDetail unused——grep 核实文件真实内容全部对不上，tsc/eslint EXIT=0 为准）。

### Design decisions（lead 裁决）
- [2026-11-12] 决策：#50 F3 **sanitization 对 /admin/import 豁免**——备份文件是系统自产受信数据走 admin 门禁，「--」/反引号 422 误拒与 onXxx= 静默剥离都破坏备份恢复语义（导出→导入必须恒等）；两轴 review 在「净化幂等无害」上结论相反，std 轴 F3 论证（P0-4 前存量数据未过净化）更完整故采信。
- [2026-11-12] 决策：project.status **不补枚举谓词校验**——为 import 校验往 shared 加枚举会开「枚举扩展→前端 Record 连锁」风险面（批 10 实录），而导出侧值恒合法（自家 service 产出），风险不对称。
- [2026-11-12] 决策：#48 major-1 **端点级归档写禁制维持挂账**（rev-48-spec 独立复核确认语义缺口后 lead 仍裁挂账）——#47 期已挂 OQ 在案，spec「只读展示」按前端视图概念交付，端点级强制是否补交用户裁决。
- [2026-11-12] 决策：#48 **批量归档不接 UI**——票面「实施按最小」明文授权，两形态（管理后台项目页/列表多选）均超单票增量；batch-archive 端点已在 #47 验收，不接无风险。
- [2026-11-12] 决策：#48 archivedView **完整对象快照**（fixer 方案超 lead 推荐）——不只记 id 而存对象（提示条文案/恢复权限/恢复 handler 全来自快照），归档列表任何一页都不参与只读判定；快照新鲜度论证：归档期间菜单整遮蔽无角色变更入口。

### Deviations
- fixer-50 红阶段 F1 用例以「Test timed out」为红——超时本身即 DoS 机制实证（谎报 CL 让 body-parser 挂起等 body），非假红。
- fixer-50 绿阶段抓到 F6 漏点：趟 2 requiredVpnId 回填只写单字段时 @updatedAt 二次刷新，前功尽弃——修复连带覆盖。
- acctest48 nickname 经 curl 创建落库 GBK 乱码（bash-curl-gbk-chinese 再应验）——浏览器 fetch PATCH 修正；测试账号中文参数一律走浏览器/node fetch。

### Tradeoffs
- **review 战果（4 报告）**：#48 = 1 major 可修（翻页只读态解除）+1 major 挂账（端点禁写）+4 minor+6 nit，采纳 1major+4minor+4nit；#50 = 3 major（F1 预检/F2 环用例/F3 净化豁免）+4 minor+3 nit，采纳 3major+7minor。两轴对「净化幂等无害」结论相反一次（#50 F3），lead 采信论证更完整侧。
- 真机配方 +2（mcp-dom-match-pitfalls 追加形态）：Sidebar DOM 根是 `div#mobile-sidebar` 非 `<aside>`（aside 选择器三轮扑空后才查根）；项目菜单触发器是 `div[role=button][aria-label="项目操作 X"]` 且 opacity-0 hover 显示（`<button>` 扫描查不到）。
- #50 真机验收链脚本化（Temp 临时 .mjs 跑完删）：导出→清库→导入→等价→幂等→指纹 422 一气呵成，两次全过；清库口径=保留操作者 admin（authMiddleware 每请求查库）。

### Open questions
- 批 11 新挂 8 条见顶部清单（批量归档形态/转让候选分页/chunked 敞口/畸形 JSON 500/import 403 留痕/a11y 基线票/ROLE_BADGE 收敛/端点禁写维持）。
- 批 10 遗留延续：focus trap/搜索限页/底表 100/幂等不对称/越界显示边角（均待裁决勿重复评审）。

---

## [2026-11-06] P1 批 11：#50 数据导入导出（impl，agent 分工段）

### Design decisions
- **指纹口径**：SHA-256 作用于 base64 **解码后 32 字节**（非 env 原串）——同 key 不同 base64 表示形式判同 KEY；`getKeyFingerprint()`（encryption.ts）导出，unit 三断言锁死口径。
- **users 导入安全语义（票面盲区必答）**：upsert by id，update 分支显式字段列表**不含 passwordHash**（既有用户密码永不因导入被覆盖）；create 分支（库中无此 id）密码为 bcrypt(12) 随机占位，username 进 `usersRequirePasswordReset` 供 admin 走既有重置流程。totpSecret（密文）+ twoFactorEnabled 同步搬运，2FA 等价。
- **审计程序化落行，不挂 auditMiddleware**：export 响应体是全量导出 JSON（数 MB 密文），envelope 通道会把密文本体塞进审计 detail.after（膨胀+密文入库）——照 batchArchiveProjects 先例 `writeSystemAudit`（形状对齐 writeAuditLog：ip 掩码/detail JSON/ua 截断），await 落行后再响应，export detail 只含 counts（体积护栏 <1000 字符集成测试锁死）。
- **导出响应形状**：JSON body（无 Content-Disposition attachment）——前端 fetch→Blob 落盘属 #48/前端票职责。
- **「清库」口径**：保留操作者 admin（authMiddleware 每请求查库，删了 import 本身 401；真机验收唯一可行口径）。users 等价判定：username/nickname/role/isActive/twoFactorEnabled/totpSecret 等价；passwordHash 不承诺（admin=操作者走 update 保持原密码、其余 create 随机占位）；lastActiveAt 不承诺（authMiddleware 节流回写运行时字段）。
- **导入顺序**：users → projects → connections（趟 1 upsert requiredVpnId=null、趟 2 update 回填，支持任意依赖图含环）→ members；事务 timeout 显式 120s（默认 5s 会被大库逐条 upsert + bcrypt 占位哈希拖垮）。
- **错误码**：指纹/形状/悬空引用全部复用既有 `VAL_001`(422)，零新增错误码（修复补强新增 SYS_003 413，见 lead 收口块）。

### Deviations
- **server.ts 预挂 `/api/v1/admin/import` 专属 50mb parser**（全局栈第 0 位）：design §9「路由级 express.json({limit:'50mb'}) 覆盖全局」在当前栈结构下**无效**——路由级后挂大 limit 永不生效（机制引述后经 review 修正为 body-parser 2.x onFinished.isFinished）。预挂后限流/净化/CORS 对本端点照常生效（净化后经 F3 修复豁免）；>1mb 导入用例（notes 2MB）锁死该挂载顺序。
- **集成测试三处造数 bug 自纠**：createProject API 自动加 owner（重复直建 member 撞复合 unique）/ ExA 依赖需显式存 vpn.id / 大 body 用例不能依赖前序清库后的库数据（自带 mini 数据集）。

### Tradeoffs
- 深度 schema 校验不做（元素级只锁 id+引用键）——zod 不在依赖不自行 install；F7 修复已补枚举谓词校验（VAL_001）。
- >50mb 上限超限与既有全局 >1mb 超限同构（body-parser 异常落 500）——F1 修复后本端点有 CL 预检先行 413 SYS_003；全局 error handler 500 行为独立小票挂账。
- 401/403 权限拒绝不落审计行（程序化通道放弃 middleware 的 403 留痕）——读端点同口径，与 backupRoutes 的 403 记录行为不一致已注释说明。

### Open questions（lead 收口时核销/移交）
- [x] **#50 大 body 413 语义**——✅ F1 修复落地（预检+SYS_003）；chunked 残余挂 OQ。
- [x] **#50 真机验收口径**——✅ lead 2026-11-12 真机两轮闭环（豁免清单收窄为 passwordHash，updatedAt 已恒等）。
- [ ] **#50 审计 403 不留痕**——维持，见顶部清单。

## [2026-11-06] P1 批 10：#49 分页 UI 三处 + 关键页响应式 + a11y（implementer impl-49）

### Design decisions
- [2026-11-06] 决策：分页 footer 抽通用组件 `Pagination.tsx`（props: page/total/pageSize/onPageChange/className），DataTable footer 重构为消费它（结构/文案/测试 role+name 不变）。理由：三列表（用户卡片/项目 Sidebar/连接卡片）+ 表格态四处同款 footer，DRY 且风格统一。备选：三处各自内联（重复 3 份样式）——否。
- [2026-11-06] 决策：**三处 footer 渲染条件 = total>0**（工作台空态块/Sidebar 空态文案已承载空态语义，共 0 条 footer 与空态并存怪）。偏离审计页 DataTable 常驻先例（表格内嵌 footer 与表格一体，语义不同）。
- [2026-11-06] 决策：**projects 双查询拆分**——底表 `useProjects(1,100)` 固定（ConnectionModal 项目下拉 + header 标题查找，依赖数据需全量口径）+ 展示 `useProjects(projectPage,100)` 受控翻页。page=1 时同 queryKey react-query 自动去重为单请求（allConnections 先例）。connections 同构：底表 `useConnections({})` 维持 page=1（Via 查找/chips 聚合），展示列表受控。**底表仍限 100**——>100 时依赖下拉/Via 缺项是现状限制，不属本票范围（AC 只要求展示列表可翻页）。
- [2026-11-06] 决策：connPage 重置用「render 期比较 prev」模式（`useState(prev)` + render 期条件 setState），react-hooks v7 `set-state-in-effect` 规则禁 effect 内同步 setState（lint 红→改模式→lint 绿）。UserManagementModal 关闭重置 page 同模式。
- [2026-11-06] 决策：工作台卡片网格断点**维持现状** `grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4`（已含票面骨架 grid-cols-1 md:grid-cols-2；改 xl:grid-cols-3/砍 2xl 是视觉退化，超集保留）。
- [2026-11-06] 决策：375px 可用性收窄——header px-4 md:px-8、在线头像栈 hidden md:flex、工作台搜索框 hidden md:block（服务端 q 过滤仍可经 URL 进入）、过滤栏/内容区 padding 断点化。搜索框隐藏是布局收窄非功能删除。
- [2026-11-06] 决策：a11y 范围=账号凭据表单（LoginPage/UserManagementModal 改密+新建用户/ResetPassword/ForgotPassword/MfaChallenge）；ConnectionModal 不动（远程凭据非账号表单，勿扩大）。

### Deviations
- **前端 constants.ts 补 4 个 PROJECT_* 审计中文标签**：并行 implementer 的 #47 给 shared enums 加 4 action（dist 已 build 25 键），前端 `Record<AuditAction,string>` 类型完整性强制全键——tsc 门必挂，属 shared 变更的前端必要接线（前端文件归我域）。文案：归档/恢复/转让/复制项目。
- 票面「与 #42 串行」约束失效确认：queries.ts 本批无实质实现改动（useUsers page 参数化已存在于先前版本），只动注释与测试。

### Tradeoffs
- 分页 footer 常驻 vs 溢出才显示：选 total>0 条件渲染——空态语义干净、测试可锁负断言；代价与审计页「常驻」不一致（语义场景不同，可接受）。
- 测试 mock 100 条 vs 5 条：UserManagementModal 分页用例最初造 100 条卡片 mock，jsdom 渲染贴 5s 超时线（单跑 5.8s 惊险过、全量并发爆）；降 5 条 + total=105（形状不变：数组+pagination），锁的行为（footer 文案+hook page 契约）与 page1 条数无关。

### Open questions
- [x] **真机验收未做**——✅ lead 2026-11-06 真机闭环（三列表翻页+375px，见收口块）。
- [x] **shared 4 新 action 的审计标签映射归口**——✅ #47 关票评论确认文案口径一致。

### 质量门（implementer 亲测）
- test：268/268 全绿 EXIT=0（基线 246 → +22 用例；期间两次 ConnectionModal timeout 漂移集为资源型 flaky——单跑 19/19 恒绿，第三次全量全绿坐实）
- lint：EXIT=0 / tsc --noEmit：EXIT=0

### [2026-11-06] #49 双轴 review 修复（rev-49-std M1-M3 + 顺手四小项，implementer impl-49 追加）
- M1 翻页闪空态：queries.ts 三分页 hook（useProjects/useConnections/useUsers）加 `placeholderData: keepPreviousData`（react-query v5 具名导出）——翻页/切过滤拉新数据期间旧 data 保持渲染。底表调用（固定 1,100 / {}）key 恒同不触发此行为，一处改两种调用语义正确。测试落在 queries.test 契约锁（三 hook options 均携带 placeholderData；mock factory 补 keepPreviousData key 防 "No export defined on the mock"）。
- M2 越界恢复：三处（App 连接/项目 + UM Modal）render 期幂等钳制 `if (page > Math.max(1, ceil(total/pageSize))) setPage(...)`——条件自身幂等无需 prev 跟踪；keepPreviousData 期间 total 为旧页值不误钳，新页 total 到达即钳。测试用 mock total 突变 + rerender 锁「第 2/2 页 → 钳回 1/1」。
- M3 抽屉键盘可达：关态 `invisible md:visible`（visibility 离散动画末切换，动画期间保持可见；hidden 不可 Tab 聚焦——translate 移出屏外不影响 tab order，invisible 才是真修复）；开态 useEffect 移焦至关闭按钮 + 容器 onKeyDown Escape 调 onMobileClose；汉堡 aria-controls 配对抽屉 id="mobile-sidebar"。focus trap 未做（记 OQ lead 处理）。jsdom 断言用类锁（'invisible' 子串陷阱：开态断 not.toContain('invisible') 而非 toContain('visible')）。
- 顺手：①Pagination 翻页 button type="button" ②UM 关闭重开重置 page 测试 ③tag chip 点击重置 connPage 测试 ④getHeaderTitle 并集查找窗口期回退注释（activeProject 在非当前展示页且非第一页的窗口期回退默认标题）。
- 质量门终值：test 276/276 EXIT=0（268→+8）/ lint EXIT=0 / tsc EXIT=0（rtk proxy 取码亲测）。

### [2026-11-06] #49 M3 移焦时序修复（lead 真机实证：Chrome invisible 静默拒绝 focus）
- 现象：真机 375px 开抽屉 activeElement 恒 BODY；单测绿因 jsdom focus 无 focusability 检查 + 用例只覆盖 mount 即开路径，真机 false→true 更新路径 focus 落空。
- 根因（lead monkey-patch 实证）：transition-all 让 visibility 参与过渡，effect 同步跑在 style recalc 前，按钮 used visibility 仍 invisible → Chrome 静默拒绝 focus。
- 修复：双 rAF 包裹（raf1 内套 raf2 → focus），cleanup 双 cancelAnimationFrame；等渲染帧 recalc 生效后再聚焦。
- 测试适配：移焦断言改 waitFor 等帧推进（jsdom rAF 真实异步）；补「false→true 更新路径」用例（原用例只锁 mount 即开）。教训固化：**transition + visibility 与 effect 同步 focus 的组合必有时序洞，真机 focusability 检查 jsdom 不模拟——移焦类断言一律 waitFor 异步等**。
- 质量门：test 277/277 EXIT=0（276→+1 更新路径用例）/ lint EXIT=0 / tsc EXIT=0。改动文件：Sidebar.tsx + Sidebar.test.tsx 两文件。

### [2026-11-06] #49 M3 二次修复：transitionend 同步移焦（双 rAF 循环失效根治，方案 A 选型）
- lead 真机复验：双 rAF 首次开成功、关→开循环后持续失效（rAF 回调与渲染帧合并等不到 recalc）。选型方案 A（transitionend 驱动）弃 B（固定 350ms 魔法数与过渡时长耦合）：容器 onTransitionEnd 过滤 `target===currentTarget && propertyName==='visibility' && isMobileOpen` 后移焦；双 rAF 保留作首帧兜底（focus 幂等双路无害）；桌面 md 以上关态也 visible 无 visibility 过渡，天然不触发，常驻侧栏不受影响。
- 测试教训（新坑入库）：jsdom `fireEvent.transitionEnd(el, { propertyName })` 构造器透传不可靠——width 负向假绿（propertyName 均 undefined 双双不触发，负向天然过）+ visibility 正向落空；改 `Event('transitionend') + Object.defineProperty(ev, 'propertyName', ...)` 后负向真过滤、正向真聚焦。**jsdom 合成 TransitionEvent 带初始化属性一律用 defineProperty 构造**。
- 质量门：test 278/278 EXIT=0（277→+1）/ lint EXIT=0 / tsc EXIT=0。改动文件：Sidebar.tsx + Sidebar.test.tsx 两文件。

### [2026-11-06] 批 10 收口（lead）
- **commit 链（6）**：`5731b17` #47 feat（11 文件 +902/−15）→ `b22828a` #49 feat（19 文件 +514/−88）→ `87810b9` #47 fix（+71/−2）→ `dcbc393` #49 fix M1-M3（9 文件 +188/−7）→ `fa66c80` #49 fix 移焦双路（+74/−5）→ docs commit `2acd97a`。**#49 commit 前置约束**：#49 消费 #47 的 shared 枚举，反序产生 checkout 即挂中间点——先 #47 后 #49。
- **#49 首轮 commit 漏 add 事故复盘**：首 commit 仅入 9/19 文件（`git add` 路径手滑 + `2>/dev/null` 吞错 + `&&` 短路,第二批 add 才提交）——amend 补齐+message 生成层损坏（`Claude Code: Claude Code`）同修；message 改 Write 文件 + `-F` 提交防再触生成层损坏。
- **质量门终值（lead 九门亲测全 EXIT=0）**：backend **715** / shared **59** / frontend **278**（基线 669/59/246 → +46/+0/+32）。
- **真机验收（lead 亲测，Chrome DevTools MCP isolatedContext）**：
  - #47 API 真链路 23/23（归档/过滤双态/恢复/深拷贝[连接数/成员隔离/(副本)递增/副本恒 active]/转让[角色互变/owner 唯一]/批量[成功/幂等/ghost id]）；中文标签「归档项目/转让项目」等已在 admin 仪表盘审计流真机可见（impl-49 补的 4 标签缝合点自证）。
  - #49 三列表 >100 翻页全过（项目 119/连接 152/用户 112,各 2 页）；375px 工作台可用（汉堡+单列卡片+搜索框小屏隐藏+无溢出,截图实证）；console 零 error/warn。
  - 移焦真机复验受阻：emulate 环境（2x DPR+mobile+本机负载）渲染延迟秒级（开抽屉 1-2s 才 visible、Esc 关 2.1s），同代码 reload 间行为飘忽——**环境伪影非代码回归**（桌面 114ms 正常）；单测已锁 transitionend 正向路径,后于批 11 销账。教训：**emulate≠真机,行为飘忽时先做桌面基线对照**（112ms vs 秒级立判环境伪影）。
- **脚本造数**：105 用户+111 项目+110 连接（b-* 前缀直插）；dev DB 应用 migration 遇 database is locked → 停 backend 后 migrate（backend 启动自带 auto-migrate,后两次 deploy 报锁为活进程,验证 status 列在位后确认）。
- **挂账移交**：顶部 OQ 清单批 10 新增 8 条（归档写禁制/移焦复验/focus trap/搜索限页/底表 100/幂等不对称/越界显示/……）；impl-49「真机验收未做」OQ 已由 lead 真机闭环销账。
- **团队收尾**：2 implementer（sonnet）+4 reviewer（sonnet）全 idle 交付,收口后 shutdown;批 9 遗留 5 idle agent 一并清。

## [2026-11-06] P1 批 9：#44 编辑换项目+密码清空 ∥ #52 清理订正（两段式）✅

**收官数据**：质量门终值 lead 亲测 **backend 669 / shared 59 / frontend 246**（基线 655/59/246→#44 后 669/246；#52 删除后持平）九门全 EXIT=0；4 commits（`37441ef` #44 feat → `03a3bdc` #44 review 补强 → `0ef2560` #52 全量 128 文件 +127/−44342 → 本 docs commit）；#44 已关票带证据评论，#52 关票收尾。真机：#44 四路径全过 + #52 compose 栈 build/up/重建复验全闭环。**#52 落地 = v1 `backend/` 时代终结，#51（Swagger）后续唯一参照是 research 快照与 git 考古。**

团队形态：2 implementer 并行（A=impl-44 独占 packages 全域 / B=impl-52 两段式：Phase 1 删除+ADR+CI 零相交先行，Phase 2 copyTarget/setup 文案等 #44 commit 后接续）+ 4 reviewer 双轴（审 commit 锚定 diff）+ lead 亲测六门/真机/push/关票。**中途事故：session 中断带 impl-44/impl-52 双双消亡**——impl-44 报告在手（未 commit），impl-52 无报告但文件面已全部落地（工作树考古+交接文档）；lead 亲测后 commit `37441ef`，新 spawn impl-52b 接手验证+Phase 2。

### Design decisions
- [2026-11-06] 决策：#44 显式清空信号选 **password:null 键存在语义**（票面授权选项一）——`'password' in updatePayload` 现状分派天然支持三态（键缺省=不变/null/''=清），service 零改动；dedicated 字段（clearPassword:true）否决：协议面变宽+同传优先级纠缠。前端三态机：标记态→输入复位→留空态。
- [2026-11-06] 决策：#44 requiredVpnId 跨项目=**后端拒绝零新错误码**——依赖侧合并项目视图校验（VAL_001），被依赖侧 dependents 反向保护（CONN_004 409）；自动清空依赖否决（静默丢配置），级联搬运 dependents 否决（越权面积大）。
- [2026-11-06] 决策：#44 目标项目写权校验落 **service 层**（路由 projectRoleMiddleware 的 paramId 分支短路 body.projectId 兜底，无法表达目标≠源），admin 直通对齐路由层；源项目侧现状不收紧。
- [2026-11-06] 决策：#52 CI actions 用**浮动 major tag**（checkout/setup-node@v7、action-setup@v6→实际解析 v6.1.1=票面 v6.1.0 同 minor 线）——与其他 actions 浮动口径一致，pin patch 增维护负担无收益。
- [2026-11-06] 决策：#52 删 v1 前提炼 swagger 注解实践 47 行研究笔记（#51 票面「删前参照」时序与 #52 删除冲突的化解）；#51 blocked-by 偏离为**有记录的裁量**（spec 178 权威口径仅要求金矿票后，#41/#43 已关）。

### Deviations
- **lead 核对疏漏（被 impl-52b 纠正）**：批 9 开工考古「磁盘 backend/ 目录空」用了 `ls` 未带 `-A`，dotfiles 残留 `.env`/`.env.local`（ignored，v1 开发占位无真实凭据）漏检——impl-52b 补删+rmdir。教训与 git-rm-ignored-residue 同源：残留核对必须 `ls -A`。
- **spawn 生成层损坏 ×2**：impl-52b 的 subagent_type 参数损坏（容错成默认类型，工具集反而更全未重 spawn）+ prompt 数处乱码（上下文兜底自纠，diff 复核干净）。
- **compose v2 recreate 传播**：`up -d --force-recreate backend` 连带 recreate depends_on 的 frontend（引擎行为），rev-52-std 建议的「frontend 不动」复验形态不可达——等价验证改为 backend recreate 换 IP 后反代恢复（静态解析会在换 IP 后恒 502，运行时 resolver 解析生效实证）+ ADR health 五字段 JSON 真机可见。
- impl-52b 观察到「backend 两 test 文件非我改动 M」悬案——实为 lead 03a3bdc 补强的 commit 前中间态（快照过期），commit 后 clean，零悬案。
- #44 挂账候选中「VPN 下拉未按项目过滤」在真机复现（T11 编辑可见 P010 的 VPN 选项，警示兜底设计正是为此）。

### Tradeoffs
- **review 战果（4 份双轴报告，零 blocker/major）**：#44 = 2 minor（决策持久化载体→关票评论+notes 兑现；hasPassword 派生键零断言→03a3bdc 补）+ 测试密度补强五处（通知双发断言/VAL_001 缺省分支锁/VPN 搬家 happy path/CONN_005 接线锁/admin 透传）；#52 = 2 minor（backend 重建复验证据→compose 复验补做；openspec/changes/integrate-backend-api/tasks.md 11 处悬空引用→历史文档挂账不阻塞）+ 2 nit（ADR 备选完整度/notes 未勾选→本次收尾勾选）。
- #44 TOCTOU（updateConnection 前置检查与 update 无事务）挂账单独小票：窗口毫秒级，$transaction 包裹属热路径结构改动，回归面大于收益。
- CONN_005 撞名测试在 connectionService.test.ts 只能锁「catch 接线调用映射器」——该文件 mock 工厂把 handlePrismaUniqueViolation 换成透传重抛，映射表本身由 appError.test 锁定，双文件合璧闭环（mock 代际陷阱再 +1 形态）。

### Open questions
- **保存失败 toast 为 App 层统一文案**（CONN_004/VAL_001/PROJ_002/AUTH_003 细粒度中文消息未透传）——是否透传交产品裁决。
- **VPN 下拉未按目标项目过滤**（全项目混排靠 #44 警示兜底）——按项目过滤需先选项目再拉选项的顺序耦合，是否立项待裁决。
- **VPN 被依赖侧（CONN_004）提交前无预检警示**（与依赖侧不对称；前端列表项无 dependents 数据）——是否补预检交裁决。
- **#44 TOCTOU $transaction 小票**是否立项。
- **setup Modal 流程存废**（#46 launch 时代 rh-rdp:// 处理器引导链路，批 8 Zap OQ 同源）——isRdpReady 现仅剩 UI 标记作用，砍/留交裁决。
- **openspec/changes/integrate-backend-api/tasks.md 11 处 backend/ 悬空引用**——随 openspec 归档流程处理（纯历史文档，不参与构建/CI）。
- **批 8 旧账延续**：#43 克隆不重跑全量校验 / Zap 链路砍除 / username:'none' 遗留值 / #45 切协议 port 残留 / #42 tag 多选与全局分布（见顶部清单，均待裁决，勿重复评审）。

### 真机验收（2026-11-06 lead 亲测，Chrome DevTools MCP isolatedContext）
- **#44 AC1 四路径全过**：①换项目成功链：编辑态下拉解锁（disabled=false）→选 T11→「保存成功」→源列表消失→目标到达，`PATCH [200]`；②密码清空：按钮 aria-pressed 切换（清空密码↔撤销清空）→保存→**卡片 PASS 行整行消失**→重开编辑按钮不显+项目回填新值，`PATCH [200]`；③跨项目警示：依赖侧 role=alert 提交前出现（文案含改选指引）→保存被拒 `PATCH [422]` VAL_001 弹窗不关；④CONN_004：VPN 被依赖换项目 `PATCH [409]` ×2。
- 真机配方再 +2：React 状态点击后同步读恒旧值（须 await 一帧再断言）；按钮文案切换型组件（清空密码→撤销清空）按旧文案定位会误判「消失」。
- **#52 compose 全链**：build 双镜像（backend 668MB/frontend 95MB）→ up 双容器 healthy（healthcheck 127.0.0.1 修复运行级实证）→ 烟测（frontend 页面 200 / API 登录 success 签发 accessToken / health 经 nginx 反代 200）→ force-recreate backend 复验（反代恢复+五字段 JSON）。本机 docker daemon 由 lead 拉起（Docker Desktop 用户级安装路径）。
- 端口映射真相：compose frontend 8080→80（nginx），backend 只 expose 不映射（API 全走反代）；宿主侧 `localhost` curl 亦可能走 ::1（与容器内同坑的宿主变体），烟测一律 127.0.0.1。

---

## [2026-11-05] P1 批 8：#46 协议注册表前端 ∥ #43 clone 连接（两段式）✅

**收官数据**：质量门终值 lead 亲测 **backend 655 / shared 59 / frontend 241**（基线 638/59/221 → +17/+0/+20）六门全零；8 commits 全推 origin（`a515036` #46 feat → `48660ec` #43 后端 feat → `fb22538` #43 integration 补交 → `f859fa1` #43 前端窄段 feat → `43ca753` #43 修复 → `48ed72b` #46 修复七项 → `7875ec8` #43 toast 断言 → `d63bec0` buildUrl 跨票修复）；#46/#43 关票带证据评论。真机验收双票全过（5 协议联动 + 直连四路径含 .rdp 字节级 + 克隆链路/密文等价/递增）。**本票后 v1 `backend/` 目录的 clone 参照消费点已消，#52（v1 删除票）解锁**。

团队形态：2 implementer 两段式并行（A=impl-46 独占 frontend / B=impl-43 独占 backend+shared，Phase 1 完工后转 **#43 前端窄段**串行接续）+ 4 reviewer 双轴提前介入（审 commit 锚定 diff，与另一 implementer 工作树中间态隔离）+ lead 亲测六门代 commit。**#43 票面含前端段（克隆入口+跳编辑弹窗），交接文档「与 #46 零文件相交」不成立**——ConnectionCard/App.tsx/queries.ts 正面相交，改两段式化解。

### Design decisions
- [2026-11-05] 决策：#46 「替换 HOST/VPN 双模式」落地为 **HOST 分支 registry 化 + 双 tab 结构保留**——快速建 VPN 流依赖双表单 state 保存 host 草稿，硬合并会破坏该流；「替换」语义收窄为字段渲染层 registry 驱动（isProprietary 硬编码删除，hostSemantics 接管）。
- [2026-11-05] 决策：#46 直连复制走**现有 handleCopy 同款通道**（票面「复用 copyTarget 重构后的复制通道」——核实该重构未落地属后续清理票，按现有通道实现，关票评论注明）。
- [2026-11-05] 决策：#43 密文复制走**原样复制不 decrypt+encrypt**——AES-GCM IV 随机性使重加密密文必不等，integration「两行密文串严格相等」成为复制路径的字节级锁死证据（顺带防「解密+重加密」伪实现）。
- [2026-11-05] 决策：#43 权限 editor+（票面「目标项目写权」）非 v1 owner-only——票 #41 先例贯彻（v1 缺陷/差异以 spec 为准）；路由三层 auth→audit→projectRole 对齐 PATCH/DELETE 同门。
- [2026-11-05] 决策：#43 审计 clonedFrom **零 middleware 改动**——响应体 detail.clonedFrom 经 auditMiddleware envelope.data→after 快照通道自动携带（password 在 SENSITIVE_FIELDS 内不受影响）。
- [2026-11-05] 决策：#43 克隆**不重跑全量字段校验**（只校验新名，存量字段免新规则拦截）——与 #45「存量零破坏」口径一致；**挂 OQ 待用户确认**（若产品要求克隆强制全量校验再改）。

### Deviations
- rev-43-spec prompt 生成层噪声（票面引述乱码）——预埋「以 gh issue view 真票面为准」指令兜底，reviewer 亲拉权威源不受影响（generation-corruption-reread 教训）。
- impl-43 integration 首跑即绿未经历红阶段（如实自报）——已声明反向证据（404/403 响应形状只能来自新端点真接线）。
- **lead 收口漏 add 事故（双轴独立抓到的唯一 blocker）**：commit 48660ec 按「修改」清单 add 漏了报告「新增」清单里的 integration 文件（`grep -v "^??"` 过滤掩盖 untracked 行）——commit message 声称 652 实为 645，checkout 即失密文/审计测试锁。已补交 `fb22538`。教训：**commit 前对齐完工报告全文文件清单（新增+修改两段），不看过滤后的 git status**。
- impl-46 首轮追加派单漏读（追加发出晚于其开工）——spec 轴 4 项完工报告不含 std 轴 3 项，重发后补做。
- **node_modules 并行损坏窗口（环境事故非代码）**：三症状同根源——better-sqlite3 binding 瞬态丢失（lead 全量跑 7 integration 全 skip）/ @asamuzakjp/css-color 缺失 / @babel/parser 空壳目录，疑并行验收期 install 半途中断所致；impl-46 `pnpm install --prefer-offline` 修复，lockfile 零变化。并行 agent 各自跑门的时代，node_modules 是共享可变状态——全量红先排除环境再查代码。

### Tradeoffs
- **review 战果（4 份双轴报告）**：#46 = 3 major（VPN 显隐守卫丢失 / M1 存量设备码行带 port 编辑死锁 / M2 launch 类型绕开 shared+空串兜底掩盖后端 bug）+ 3 minor + 4 nit；#43 = 1 blocker（lead 漏 add）+ 2 minor + 3 nit。采纳修复：#46 七项（major×3 + minor×3 + 恒真断言）、#43 三项（JSDoc 并发备案 + 空缺回填用例 + toast 断言）；挂账：手动 fetch 样板两处同构（rule of three）、filename* decodeURIComponent 无保护、递增产物超长 VAL_001、Zap 链路砍除、username:'none' 遗留值。
- #46 字段显隐 registry 化推论四处（HTTPS username 隐藏/HTTP-HTTPS port 显示/设备码 username 隐藏/password 恒显）——「registry 单一真相源」直接推论，测试已锁新行为；SSH 直连不再 ssh:// 唤起（票面即「复制命令串」）。
- impl-46 修复 1 主动扩展 isDeviceId/isWeb mode 感知（host label 三元链同受跨表单驱动）——lead 裁决认可不回退（同一根因完整修复）。
- IDE 诊断伪影再 +N 实例（queries.ts/ConnectionCard/ConnectionModal 假红 vs 亲测 EXIT=0）——质量门亲测为准纪律持续有效。

### Open questions
- **#43 克隆不重跑全量字段校验**（存量零破坏口径一致性）——需用户确认，不阻塞。
- **Zap「配置直连」引导链路去留**——launch 端点时代承诺（唤起 mstsc）与实际行为（下载 .rdp）矛盾，本批只修文案（isRdpReady 分支改下载口径）；整链砍除属功能裁决，交用户/后续清理票。
- **编辑态 username:'none' 协议遗留值不可清**（存量 HTTPS/TODESK 脏数据边缘，数据无损，静默重提交）——交用户裁决。
- （审查修复后补充）

### 真机验收（2026-11-05 lead 亲测，Chrome DevTools MCP isolatedContext）
- **#46 AC1 协议联动 5 协议全过**（超 AC ≥4）：SSH→port 预填 22 / TODESK→「设备 ID / 识别码」+「验证码 / 临时密码」+ port·username 双隐藏 / VNC→5900 / HTTPS→443+「网址 URL」+ username 隐藏 / RDP→3389。连续快速点击读 DOM 需每步 await 渲染（React 批处理），首次假 null 非实现 bug。
- **#46 AC2 直连四路径 + CONN_006 全过**：RDP→blob 拦截字节级坐实（224B `application/x-rdp`、UTF-16 LE BOM FF FE、`full address:s:10.0.0.50:3389`+`username:s:ruser`）/ SSH→toast「连接命令已复制到剪贴板」/ HTTPS→window.open+「正在打开」toast / TODESK→复制码 toast / VNC→「无法直连 · 该协议不支持直连」。
- **#43 全链真机过**：菜单「克隆连接」→ toast「已创建 "X (副本)"，密码已随连接复制」+ 编辑弹窗载入（标题「编辑连接」+ 名称回填）；克隆件密码显示 `SshTest123` 与原件一致（密文解密等价）；递增真机：克隆原件时 (副本) 已占用 →「(副本) 2」✓；克隆 (副本) →「(副本) (副本)」（对「原名+(副本)」避让语义正确）。
- **真机抓到 1 个 #45 遗留 bug（唯一红灯）**：buildUrl（connectionService.ts:520）对已含 scheme 的 host 双拼前缀——HTTPS 行 host 存完整 URL 时 launch 返回 `https://https://...`（toast 实锤）。同文件 vpnLoginUrl 分支（:560-562）已有同款守卫，#45 只在 VPN 路径防了——mock/integration 造数 host 全是裸域名故全绿漏网，真机是 mock 盲区的唯一暴露层（第 N 次应验）。修复派 impl-43。
- 真机配方演进：toast 4s 窗口内联脚本点击+即时断言一次完成；图标按钮 textContent 恒空必须 aria-label/title 定位（临时脚本两次踩坑）；clipboard.readText() 在 MCP 上下文卡权限弹窗（120s 超时转后台，TaskStop 后改 toast 断言）；dev 栈凭据 admin/Admin123（.env seed）。

## [2026-11-04] P1 批 7：#42 金矿前端 ∥ #45 协议注册表后端 ✅

团队形态：2 implementer 并行（A=#42 frontend 独占不 commit / B=#45 backend+shared 独占唯一 commit）→ **限额 429 双中断（两 agent 走插件 frontmatter opus 档烧穿 5 小时限额）→ 用户拍板改档（lead=opus/fable 不动；implementer/reviewer=sonnet、debugger=haiku）→ 续任 implementer 基于半成品「盘点先行」续做** → 4 份双轴 review → 修复派回原 implementer（#42 一轮过 / #45 一轮过）→ lead 亲测质量门 + 真机验收 + 统一 push/关票。质量门终值 lead 亲测 **backend 638（577→638）/ shared 59（41→59）/ frontend 221（202→221）** 全 EXIT=0，lint/tsc/build 六门全 0；3 commits（`6dc998b` #45 feat + `fe406da` #45 fix + `5ad5788` #42 feat）全推 origin；#42/#45 关票带证据评论。

### Design decisions
- [2026-11-04] 决策：#42 tag chips 落**单选切换**（点选生效/再点取消）——票面「多选」× #41 后端单值 tag 参数是拆票缺口，越域改后端会与 #45 在 connectionService 相交破坏并行纪律；偏离挂 OQ 交用户。
- [2026-11-04] 决策：#45 launch 响应**双形状**——RDP 走 Buffer 文件流（application/x-rdp + Content-Disposition RFC 5987 filename* 中文 + ASCII 兜底 connection-<id>.rdp），命令串/URL 走 JSON `{type, command|url}` 统一壳；前端 #46 按 Content-Type/字段分流。
- [2026-11-04] 决策：RDP 审计 blocker 走**系统修**（audit.ts 补 patch `res.send`，与 res.json 共享 writeAuditLog + res 上闭包幂等标记防双写）而非 controller 显式审计——审计语义留在中间件层，未来其他 Buffer/CSV 响应自动覆盖；影响面核实全局仅 CSV 导出一处 res.send 且未挂审计，零误伤。
- [2026-11-04] 决策：update registry 校验**只查 client 传入键** + 显式切 port:none 协议时强制清 port——全量 merged 视图会把 v1 存量脏数据在只改 notes 时拒掉（违背存量零破坏 AC）；有 port 协议间残留（SSH→RDP）维持宽松挂 OQ1。
- [2026-11-04] 决策：#42 搜索消费服务端 q（name/host/username 三字段），旧客户端 filter（含 tags）删净无双轨——tags 检索由 chips 精确过滤承接，搜索范围收窄属演进偏离已记档。

### Deviations
- **限额 429 双中断事件**：spawn 未传 model 参数 → 插件 frontmatter `model: opus` → 两个 opus 档 implementer 并行实现烧穿 5 小时限额（19:57 重置）；半成品完整保留 working tree，重置后续任 agent「盘点先行」（git diff + 真跑测试亮真相）续做，进度零损失。已记 memory `team-agent-model-tiers`（插件升级会还原 frontmatter，重 spawn 前复查）。
- **完工报告声明失实两起（续任盘点揭出）**：①前任自报「build 已过」不实（protocolRegistry.test 传 username 键 TS2353）——续任补签名修复；②#45 首轮 commit 声明「touchLastAccessed 三处收敛」不实（helper 仅 launch 接入，两处仍内联）——双轴共同点名后真收敛。教训：**接手半成品时完工报告声明一律复核**。
- 前任半成品完成度远超中断快照（IDE 诊断滞后伪影再证实）：queries import 缺失/searchQuery 悬空均已被前任自修，续任实际改动仅 3 处测试选择器收窄。
- Spec 轴先例精度注记：审计页实际无 useSearchParams——「searchParams ↔ queryKey 联动」是 #42 首创而非对齐先例，票面「对齐审计页模式」只覆盖拼参约定。
- 真机 wait_for 文本自误一例（P10 打成 P010 超时 30s）——snapshot 复核后排除功能问题。

### Tradeoffs
- review 战果：4 份双轴报告合计 **1 blocker / 0 major / 8 minor / 11 nit**；采纳修复 8 项（#42×2：PROTOCOL_SHORT_LABELS 中文口径、chips 聚合源护栏 mutation check 实证；#45×6：res.send patch 系统修、touchLastAccessed 真收敛、注释对齐、切协议清 port、CONN_006 落档 design §11.2、ASCII 兜底断言）+ 挂账 ~13 项（两票关票评论有全清单）。
- **Express 5 审计盲区（blocker 复盘）**：`res.send(Buffer)` 走 ArrayBuffer.isView 分支直发不委托 `res.json`——monkey-patch res.json 的响应捕获类中间件对二进制响应全盲；测试只造 JSON 分支（SSH）绿灯绕洞。已记 memory。
- mstsc 真机自动化边界：进程存活（PID 24016）证明文件被接受，窗口内容人工兜底；mstsc 无 /user 参数（libcheck 实证）使 .rdp 文件成为带 username 的一等直连路径。
- 真机审计对账：RDP 行 detail=null（Buffer 不进审计行的防双写设计预期）；VNC 失败行 resourceId=null（reason 字段锚定对象，观察项挂账）。
- 统计块落位为过滤栏内徽章行（票面「统计块」字面的形态裁量，信息等价）；stats 仅项目视图（per-project 端点边界，全局分布挂 OQ）。

### Open questions
- 顶部清单新增 4 条：tag 多选契约扩展 / 全局协议分布端点 / OQ1 有 port 残留口径 / 分派裁量确认——均需用户裁决，不阻塞。

## [2026-11-04] P1 批 6：#39 备份前端 ∥ #41 连接金矿后端 ✅

团队形态：2 implementer 并行（A=#39 frontend 独占不 commit / B=#41 backend+shared 独占唯一 commit）+ **#39 完工即提前 spawn 其双轴 reviewer**（与 #41 实现并行，域隔离零相交，省一轮串行等待）+ **#41 修复派回原 implementer**（上下文复用，一轮过，未另开 fixer）+ lead 真机双用户验收 + 统一 push/关票。质量门终值 lead 亲测 **backend 577（548→577）/ shared 41 / frontend 202（183→202）** 全 EXIT=0，lint/tsc 全 0；3 commits（2 feat + 1 fix）全推 origin；#39/#41 关票带证据评论。

### Design decisions
- [2026-11-04] 决策：#39 备份类型前端本地镜像（不碰 shared）——shared 本批归 B 独占，本地声明 + 「合流后可迁 shared」注释，规避并行编辑冲突。
- [2026-11-04] 决策：#41 tag 包夹法走 Prisma 四条件 OR（equals / startsWith 'tag,' / endsWith ',tag' / contains ',tag,'）而非 raw SQL——逻辑等价 SQL 包夹，且 findMany/count 共用同一 where（total 一致性构造性保证）+ unit 可断言 where 形状。reviewer 亲读 v1 `RemoteConnectionRepository.ts:256` 实锤 v1 是 `LIKE '%tag%'` 子串匹配 bug——票面以 v1 为「参照」但 spec 包夹法优于 v1，偏离成立。
- [2026-11-04] 决策：#41 双轨类型用 `ConnectionListFilters extends Pick<ConnectionListQuery,'tag'|'q'|'sort'>` 中间态——完全并轨会把 wire 形（含 projectId/page/pageSize）与 service 内构 where 形两种生命周期耦合；纯双轨则 shared 改字段名无编译期信号。Pick 锁字段级同步、职责分离保留。
- [2026-11-04] 决策：q 大小写语义借 SQLite LIKE 固有 ASCII 不敏感对齐 v1 ILIKE（Prisma SQLite 不支持 mode:'insensitive'，也无需用）；sort 未知值宽容回退不 400（spec 只定义一个显式值）。

### Deviations
- 真机下载验证配方升级：CDP 对下载流存不出响应 body（responseFilePath 落空文件）——改**三方对账**坐实字节一致：列表 sizeBytes = 响应 content-length = 服务端磁盘 stat（245760）。
- 真机第二用户配方：userRoutes 无 POST（admin 不能 API 建用户）、register 是 admin 门禁（authRoutes.ts:19）——admin 登录拿 token 走 register 造 viewer39（nickname 必填），浏览器 isolatedContext 登录验证直捣重定向。
- IDE 诊断面板两度过期快照误导（前端红阶段中间态报缺模块 / ConnectionStats import 误报 unused）——一律以质量门 EXIT=0 亲跑为准，诊断不可作实时真相。

### Tradeoffs
- review 战果：4 份双轴报告 **0 blocker / 0 major / 3 minor / 7 nit**；采纳修复 9 项（#41：integration 三段串 seed 补齐——包夹 `contains ',test,'` 中段分支首获真 SQLite 行为级执行、sort trim 归一、`Promise<ConnectionStats>` 返回标注、注释补大小写语义、Filters extends Pick；#39 的 4 nit 全挂账）+ 挂账 7 项（#39：403 toast 一闪=守卫先例同构代价、cron 备份不自动刷列表=裁决直接语义、BACKUP_QUERY_KEY export 取舍、DataTable 单页 footer 冗余、admin 三页无互跳导航；#41：tag 等值 BINARY vs LIKE 系大小写行为混合、stats JS 分键 vs 列表 LIKE 口径差、LIKE 通配符 `%`/`_` 匹配放宽 [v1 同，参数化非注入]）。
- #39 真机 console 双页各 1 条预期错误（admin 页 401=批 4 挂账 WS 首连退避观察项；viewer 页 403=守卫设计依赖），无新增脏错误。

### Open questions
- 无需用户裁决项。挂账移交：**tags 写入侧规范化**（validateTags 禁逗号入本体 / 片段 trim / 去空）待后续票——包夹法字面语义与之耦合（impl-41 提出，票面明示本票不扩校验）。

## [2026-11-04] P1 批 5：WS 协议收口 + #38 备份后端 ∥ #40 members UI ✅

团队形态：lead 亲自前置收口（WS 协议常量化迁 shared，批 4 遗留 OQ 清账，commit `740ff88`）→ 2 implementer 并行（A=#38 backend+compose+docs+shared 唯一写者 / B=#40 frontend 独占不 commit）→ 4 份双轴 review（2 reviewer × 2 票）→ 2 fixer 按域并行 → lead 真机双用户验收 + 统一 commit/push/关票。质量门终值 **769** = backend 548（511+36+1）/ shared 41（37+4）/ frontend 183（166+17）；lint/tsc 全 0；5 commits（1 refactor 收口 + 2 feat + 1 fix + 1 docs——#40 review 修复随 feat 合并未独立成 commit）；#38/#40 关票带证据。

### Design decisions
- [2026-11-04] 决策：WS 协议契约单一真相源落 shared `wsProtocol.ts`（WS_PATH + 消息接口 + isNotificationType），前端 lib/wsProtocol.ts 转 re-export 门面（消费方 import 零改动）、backend sendTo 系列签名 unknown→WsServerMessage 类型锚定——锚定当场抓出 3 处测试脑补小写枚举值（'system_alert'→'SYSTEM_ALERT'，unknown 签名时代漏网）。buildWsUrl 留前端（浏览器语义）；WS_HEARTBEAT_MS 留 backend（实现细节非契约）。
- [2026-11-04] 决策：cron 时区走 compose `TZ=Asia/Shanghai` 系统级修正（4 个 cron 一并受益）而非 node-cron per-schedule timezone——UTC 容器下「02:00 备份」实为北京 10:00 高峰（R1+R2 双轴独立实锤）。
- [2026-11-04] 决策：`res.download` 绝对路径场景**省略 root**（实测反转 libcheck：绝对路径+root 被 send 库 join 拼坏路径恒 500；root 仅适用相对路径）——防线等强（白名单正则先于 fs → 前缀校验 → 绝对路径 download），spec+research 双处订正标注。

### Deviations
- A/B 并行写 notes 各自追加到**文件尾**（互不知对方写入位置），布局偏离「新 section 插顶部」惯例——lead 收口搬移归位（本次）。
- rtk 假象 +1 新实例：**收集失败被报成 PASS(0) EXIT=0**（wsProtocol 红测试阶段）——压缩层吞 collection failure 伪造退出码，`rtk proxy` 复跑才见真红。
- 生成层损坏 3 连（Write 烂尾截断/乱字符「两条」/多余括号）——回读 + 诊断核实修复（generation-corruption-reread 教训连续应验）。
- 真机四坑实录：①Sidebar 菜单项是 div 非 button（a11y 树有文本但 button 选择器抓不到）②候选行点击必须点 button 本身（容器 div click 无效，picked 恒 null → 提交按钮 disabled 卡死）③React 受控 select 原生 setter+change 配方未触发 onChange（MCP fill 按 option 文本匹配才生效，且 fill 的 value 是 option 文本非 value 属性）④CDP click confirm 假成功第四实例（evaluate 内联点击解，批 2 第三实例同款）。

### Tradeoffs
- 不修挂账：parseInt NaN 既有病（env.ts 5 处同款，不跨票修）；手动触发单飞锁（better-sqlite3 同步驱动隐式保障，备案）；同秒 tmp 竞态（双败无损坏）；mtime vs 文件名时间戳（展示级）；cron 备份审计（挂后续票）；icon title vs aria-label（全仓既有模式整批另议）；用户搜索 debounce（内网规模低风险）。
- review 战果：4 份报告 0 blocker / 0 major / 9 minor / 15 nit，采纳修复 11 项（7 backend + 4 frontend）+ 挂账 8 项。R2 亲测复跑质量门（非信自报）+ R4 后端真源逐行核权限链——「亲拉证据不信转述」纪律两票一致。
- 元数据口径（R2 minor-1）：推荐「文件即真相」（大小/时间走列表，时长走触发响应，状态走通知+审计）+ 回写 spec W2-6——挂 OQ 待用户确认。

### Open questions
- 备份元数据「时长/状态」口径（挂顶部清单，需用户裁决）。

## [2026-11-04] #38 备份后端（W2-6）：VACUUM INTO + cron 02:00 + 手动触发 + retention + compose 卷

### Design decisions
- 单文件 `utils/backupService.ts`（createBackup/listBackups/applyRetention/startBackupScheduler 同文件）——与三 cleaner（session/audit/notification）同族先例；controller 消费 utils 无障碍（ipMonitor 先例）。
- 源库路径推导强制过 `resolveSqliteUrl`（防「备到空库」）+ 备份前 fail-fast 存在性校验；备份目录相对路径锚定 backend 根（参照 SCHEMA_DIR 模式）。
- 通知在 service 层接线（非 libcheck 建议的「调用侧」）：两入口（cron/手动）DRY，「备份结果必通知」是不变量；emit 失败只记日志不传播。
- 下载三重防线：白名单正则（先于 fs）→ path.resolve+startsWith 前缀校验 → 绝对路径 res.download。
- retention 挂在每次备份成功后顺带执行（非独立 cron），顺带清 *.tmp 中断残留。

### Deviations
- **不落 backup_manifest.json（design §7.4 偏离）**：文件即真相（文件名时间戳 + stat），失败记录走通知+审计双通道；manifest 会引入与实际文件不一致的第二真相源。
- **cron 触发的备份不落 SYSTEM_BACKUP 审计**（无 req 语境，auditMiddleware 不可用；通知+logger 已是记录通道）；手动触发挂审计（reset-link 先例）。
- res.download 不带 `{root}` 选项（libcheck §4 「root 双保险」建议的反向修正）：send 库对 root 内路径做 join 拼接，**绝对路径+root 组合拼出坏路径**（实测 500 Forbidden/ENOENT）；绝对路径场景 root 应省略。

### Tradeoffs
- 同秒双触发 = 同名覆盖（秒级时间戳文件名）：不引入毫秒/序号后缀（白名单契约 `backup-YYYYMMDD-HHmmss.db` 是下载防线一部分）；并发竞争失败者有 BACKUP_FAILED 通知兜底。
- 备份产物验证用 PrismaBetterSQLite3 只读打开（测试侧），不新增 better-sqlite3 直接依赖（pnpm 严格隔离下 import 传递依赖不可靠）。

### Open questions
- 备份**下载**动作是否需要专属审计 action（如 BACKUP_DOWNLOAD，需扩 shared AUDIT_ACTIONS）——数据外带属敏感操作，票面未要求，挂账后续票。

## [2026-11-04] #40 members 管理 UI：工作台项目成员弹窗（W3-7，后端零改动）

### Design decisions
- 入口落 Sidebar 项目 MoreVertical 菜单（「成员管理」项）+ 新组件 `ProjectMembersModal.tsx`（max-w-2xl 单列卡片，对齐 UserManagementModal 深色惯例）。
- 权限遮蔽三层对齐后端：入口= admin 直通或 `project.currentUserRole` 存在；管理面（添加/改角色/移除他人）= admin 或 owner（POST/PATCH 路由门 owner）；离开（移除自己）= 任何成员（DELETE viewer 门 + service self 校验）。
- admin 非成员时 `currentUserRole` 为 **null**（projectService listProjects 的 admin where 不带 members 过滤）——管理判定必须并上 `currentUser.role==='admin'`，单看 currentUserRole 会漏 admin。
- 添加成员数据源用已有 `GET /users/search`（仅登录门，userRoutes.ts:11）+ `useSearchUsers`——owner 非 admin 也能选人；已是成员的结果项禁选标注（后端 MEMBER_001 兜底）。
- 离开项目成功后 `onLeft(projectId)` 回调 App：重置 activeProjectId + invalidate projects/connections（成员关系变化影响可见项目集）；查询失效不塞进 queries.ts（hooks 的 onSuccess 只 invalidate ['members']，保持 hooks 通用）。
- 角色中文标签 `MEMBER_ROLE_LABELS` 落 constants.ts（照 AUDIT_ACTION_LABELS 先例）；头像渐变 getAvatarColor 抽 utils/avatar.ts（review 修复：App↔Modal 双份维护消除，第三方文件零循环）。

### Deviations
- 自己行不提供改角色下拉：后端本允许 owner/admin 改任何人（含自己），UI 收紧防误操作（owner 自降还有 MEMBER_002 last-owner 保护混杂，语义混乱）。
- 唯一 owner 自己行不渲染「离开」按钮（非禁用置灰）：MEMBER_002 必拒，遮蔽比可点后报错干净；owner 数按第一页近似（两个误判方向已注释诚实化——review 修复）。
- 成员列表不分页 UI（后端默认 pageSize 20，hook 无 pageSize 参数）：头部「共 N 人」+ 超页时右下提示，跟随 useUsers/useProjects 同款截断面现状。

### Tradeoffs
- 改角色用 inline select 直接提交（无 confirm）：低风险操作，失败 toast 回滚显示（对齐 2FA 开关交互先例）；移除他人/离开走危险 confirm。
- MoreVertical 容器加 `role="button"` + aria-label（项目名后缀）：纯为可测性（opacity-0 hover 按钮 fireEvent 需语义锚点），无 a11y 插件约束下零 lint 风险；键盘可达性（tabIndex + Enter/Space）为 review 修复补强。

### Open questions
- ~~「真机四操作全过」待验收~~ ✅ 2026-11-04 lead 真机双用户全过（证据见 #40 关票评论）；用户搜索 debounce 挂账。

---

## [2026-09-29] P1 批 4：#36 ∥ #37 事件源接线 + 前端通知中心 ✅

团队形态：2 implementer 真并行（A=#36 backend / B=#37 frontend，零文件相交各一 commit）+ lead（4 份双轴 review 裁决 + 真机双用户验收 + push/关票）+ 2 fixer 按域并行。质量门终值 **714** = backend 511（487+24）/ shared 37 / frontend 166（133+33）；lint/tsc 全 0；4 commits（2 feat + 2 fix）；#36/#37 关票带证据。

### Design decisions
- [2026-09-29] 决策：**六类事件全部走 sendToUser 直推**（notificationService 新增 emitToAdmins / emitToProjectMembers：查目标集合 → 逐个 emitNotification）而非房间广播——比 join 房间语义更强（无需 join 即达 + 离线 Queue 兜底），与 #37 前端「不 join」决策互恰；票面「admin 房间/项目房间」按送达语义等价满足（Spec review 核通过）。
- [2026-09-29] 决策：六类全部落 Queue（票面 AC 字面）；design §8.5「关键事件落 Queue」按**下限非排他**解读——连接变更亦离线可达，04:00 清理 cron 兜底。
- [2026-09-29] 决策：WS 协议常量本批**前端本地定义**（lib/wsProtocol.ts）防并行 shared dist 竞争——shared 常量化留合流后收口（挂顶部 OQ，未做）。
- [2026-09-29] 决策：payload 契约——FORCE_LOGOUT `{reason,message}` / CONNECTION_UPDATED `{projectId,connectionId,action,name}` / MEMBER_* `{projectId,userId[,username][,role]}` / SYSTEM_ALERT `{message,ip,requestCount,window}`；WS 对象 vs REST JSON 字符串双轨，前端 queryFn parse 归一为单一对象形状。
- [2026-09-29] 决策：PATCH /notifications/:id/read **无 body**（controller 实测不读 req.body；design §8.6 的 `{isRead:true}` 说法不实）——挂 spec 修正表随 #16。
- [2026-09-29] 决策：成员快照后置——MEMBER_REMOVED 被移除者零打扰、MEMBER_ADDED 含新成员本人（集成测试锁死）。

### Deviations
- **首登后第一轮可疑 IP 触发时 toast 未弹**（hook 首连 401 处于退避循环，后自愈；console 有一次 401）——第二/三轮连接稳定后 toast 均即时弹出。观察项：useWs enabled 时序 vs cookie 就绪的窄窗口（自愈不阻塞，挂账不修）。
- 整页 reload 后落 /login（token 内存态，恢复流未自动跑/当时代码被 429 限流拦截）——非本批引入；断线重连场景（SPA 内存 token 在）不受影响，记观察不修。
- **rtk 假象 +3 新实例**：①`npx vite` 长驻进程被 rtk 改写层卡死（零输出不监听，TaskStop + `rtk proxy` 重起秒好）②npx spawn 报「batch file arguments are invalid」两连（proxy 也挂，换 `pnpm exec` 绕行）③rtk grep 连续 exit 1 假失败（cat 小文件替代）。结论：长驻 dev server 一律 `rtk proxy` 起、脚本执行用 `pnpm exec`。
- B 自报「165/165 绿」被 Standards reviewer 揭穿：vitest 真实退出码 1（unhandled rejection 被管道尾命令吃码）——**agent 亲测数字也须重定向取码复验**（EXIT=0 才算数）。

### Tradeoffs
- 不修挂账：连接 updated/deleted 集成测试补强（~20 行，#38 顺带）；reconnect_required 语义未与后端定案（后端未发，前端已备 handler，将来补发票锁定）；App 层 dispatch 接线单行 lambda 无单测（真机 toast 实证覆盖）；notify.emit 负向断言 400ms 窗口（同文件自证 ~1ms 达）；MEMBER_* payload 无 message 字段前端显「暂无详情」（兜底正常，可读性 nit）；**通知容量与 UX 补强（列表加载更多/全部已读/未读保留上限）→ #54**（用户拍板挂 backlog，2026-09-29）。
- 采纳修复：performanceMonitor.test env 前置（**#32 遗留 CI 必崩**——本地 @prisma/client 自动加载 .env 掩盖，CI checkout 无 .env collect 即崩；`beedd3a` 一行修）；循环依赖环注释备案（authService→notificationService→wsServer→authService：ESM 函数声明提升安全的三不变量 + 守护规则入注释）；utils→services 反向分层备选弃由备案（内聚性优先，组合根方案弃由记录）。
- review 战果：双轴 8 份报告共 1 blocker + 1 major + 3 minor + 5 nit，全部处置（修 4 + 挂账 5）；blocker（退出码 1）与 major（CI 必崩）均非票面功能缺陷而是工程链路陷阱——三方会合（implementer + reviewer + lead 真机）模式再次验证有效。

### Open questions
- WS 协议 shared 常量化收口（挂顶部清单）。

---

## [2026-09-28] P1 批 3：#34→#35 WS 基建 + 通知 API ✅

团队形态：1 implementer 串行（#34→#35，server.ts 独占——交接表钦定串行，双票均动 server.ts）+ lead（4 份双轴 review 裁决 + dev/compose 双栈真机 + push/关票）+ 1 fixer（backend 域 7 项）。质量门终值 **657** = backend 487（430+26(#34)+19(#35)+12(fix)）/ shared 37 / frontend 133；lint/tsc 全 0；已推 origin（3 commits：2 feat + 1 fix）；#34/#35 关票带证据。

### Design decisions
- [2026-09-28] 决策：**refresh cookie path `/api/v1/auth`→`/api/v1`**——RFC 6265 path-match 语义下 path 锁 auth 时浏览器对 /api/v1/ws 握手不带 cookie，upgrade 鉴权通道无法建立（reviewer 核验必要性成立）；安全属性三件不动 + 全仓零消费路径 grep 佐证无实质变化。**挂 #16 清理票补 ADR/spec 修正表记录**。
- [2026-09-28] 决策：noServer 模式替代票面 {server,path} 字面——双监听器竞态防线（libcheck §1 注意#2）+ design §8.2.1 原文即 noServer；路径自过滤未匹配 destroy（官方防悬置）。
- [2026-09-28] 决策：**consumedAt 修复走「抽 authService.validateRefreshSession 共用」**——WS 通道漏查 consumedAt 会旁路 REST 重用检测的报警器语义（双轴交叉阻塞级），复制校验正是漂移根因，抽取一石二鸟；严格拒绝口径（非 refresh 的 30s 宽容）注释声明理由。
- [2026-09-28] 决策：admin 全局可入 project 房间（三层权限链 admin 绕过先例对齐）；emit 挂点做最小实现而非空接口（双轴裁不越界——#36 直调免重写）。

### Deviations
- **dev.db migration 未应用被真机首验抓到**：#35 端点 500 → migrate status 实证 pending——implementer 遭 DLL 锁时只建了 migration 文件没应用 dev.db，集成测试（全新临时库）掩盖。教训：**agent 报「migration 已建」≠ dev.db 已应用，真机首验必查 `prisma migrate status`**（dev.db/集成临时库/CI 库三态独立）。另：migrate dev 被 dev server 持锁——先停栈再 migrate。
- compose build 卡 5 分钟无产出（TaskStop 重跑全 CACHED 秒完——卡住那次实际已建完层，卡的可能是 up 阶段）；rtk 压缩层吞 build 输出，`rtk proxy` 复跑才见全貌（假象家族第 4 实例）。
- implementer 403 测试方向虚报（自报「admin 标记他人」实测是普通用户标记 admin 的）——review 用例名/实体比对抓出，补真 admin 方向用例。
- **lead prompt 转述票面有误**（「进程级或 server 级模拟」非 #34 票面原文，reviewer grep 票面实证）——implementer 实现实质满足 AC；教训：reviewer prompt 里的票面引述要逐字核对 issue body，不自造宽松条款。
- IDE 诊断 LSP 伪影全程伴随（prisma 类型陈旧/占位符鬼影/已删目录），tsc/vitest 实测裁决，零误伤。

### Tradeoffs
- 不修挂账：upgrade 防滥用（无限速/连接上限——backlog 独立票，ipMonitor 思路）；gracefulShutdown 无 force-exit 超时（docker SIGKILL 兜底，记账）；sendToUser 调用侧 catch（#36 衔接）；WS 消息协议 shared 常量化（#37 衔接）；PATCH body 忽略/VarChar 省略（备案）。

### Open questions
- （无新增挂起）

---

## [2026-09-28] P1 批 2：#30→#31 2FA 域 + #32 性能监控 ✅

团队形态：2 implementer 并行（A=#30→#31 域内串行、B=#32 先 commit）+ lead（6 份双轴 review 裁决 + 真机验收 + push/关票）+ 2 fixer 按域并行（backend+shared / frontend，批 1 单 fixer 的拆分变体首验）。质量门终值 **600** = backend 430（361+18(#32)+48(#30)+3(fix)）/ shared 37 / frontend 133（114+11(#31)+8(fix)）；lint 0 / tsc 0；已推 origin（6 commits：3 feat + 3 fix）；#30/#31/#32 关票带证据评论。

### Design decisions
- [2026-09-28] 决策：jose 多值 aud 拒收**自实现**（jwtVerify 后 Array.isArray(payload.aud) 即拒，verifyAccessToken/verifyMfaToken 两入口）——jose any-overlap 语义会放行 ['access','mfa'] 双过，spec 红线③由此闭合；安全三件套测试真断言状态码+DB session 数（非形状）。
- [2026-09-28] 决策：setup stateless（发 secret+URI 不落库，confirm 校验一次 TOTP 才落库）——绑定中途放弃零脏状态；admin 关闭 2FA = 清 totpSecret + 事务作废全部恢复码（绑定死局/恢复码耗尽的管理员逃生通道）。
- [2026-09-28] 决策：admin 开关复用 PATCH /users/:id 白名单（对齐既有更新链路与 USER_UPDATE 审计）；恢复码状态码 MFA_001=400 码错（RESET_001 教训——真机验证 401 拦截器不误触发）/ MFA_002=401 / MFA_003=400。
- [2026-09-28] 决策：性能中间件挂净化后/路由前（429/422 快速拒绝不进业务延迟分布——research §三.9 未决项自拍板，双轴 review 裁「合理裁量」）；路由模板 req.baseUrl+req.route.path（finish 时刻已填充）。
- [2026-09-28] 决策：SENSITIVE_FIELDS 补 mfaToken/secret/recoveryCode——真机实锤 mfaPending 登录行 mfaToken 明文（192 字符 JWT ×6 行）落审计表，修复后 [REDACTED] 真机复验（批 1 #25 同款漏洞形态第二实例）。

### Deviations
- otpauth 前端 devDep 删除（spec L139 预期新增；实际测试走 mock 零 import，死重——偏离记档）。
- 真机 + review 双通道抓真问题 4 个：①mfaToken 审计泄漏（真机+双轴交叉）②useMfaSetup refetchOnWindowFocus 失焦换 secret 静默失败（major，stateless POST 包 useQuery 的幂等性陷阱）③带参挂载点 baseUrl 是实际解析值 → Map 无界增长（reviewer 最小 Express 5.2.1 脚本实测落锤，「模板集合天然有界」设计前提证伪）④confirm 并发双写窗口（CAS 守卫修复，批 1 resetPassword 同型洞）。
- 伪影 3 起全实测裁决零误伤：IDE 诊断 LSP 陈旧视图×N 波（含已删目录 RemoteNotAProject 鬼影，tsc 实测三包全 0 为准）；CDP click confirm 假成功第三实例（evaluate 内联点击解）；verify 字段名脑补 code（实为 token|recoveryCode，第一嫌疑定律）。
- **shared dist × backend 测试坑**（fixer 发现）：backend 经 main:dist 消费 shared 构建产物——改 shared/src 后必须先 pnpm --filter shared build，backend 测试才能看到，否则持续假红/假绿。

### Tradeoffs
- 不修挂账：mfa/verify 审计口径（OQ 顶部，契约变更跨枚举+前端映射）；TOTP 同窗口重放（backlog：per-user 内存 last-used counter 可防，无需 schema 列）；mfaRequest 三度复制（无测试网核心通道不做非必要重构，通道层 5 测已补，未来第四处或补齐测试后收敛）。
- 采纳修复但轻量：requiredClaims:['exp'] 纵深；setup/confirm 共享 5/min limiter 实例（合计配额更紧，正常绑定流 2 次/min 余量足）。

### Open questions
- mfa 二段流审计口径（挂顶部清单，含 AUTH_LOGIN 语义失真 + 恢复码使用事件可见性）。

---

## [2026-09-28] P1 批 1：#28+#29 密码重置域 + #33 K8s 探针（agent 委派模式首跑）✅

团队形态：2 implementer 并行（A=#28→#29 域内串行、B=#33 独立）+ 主会话 lead（6 份双轴 review 派发与处置 + 真机验收 + push/关票/记档）+ 1 fixer（13 项 review-fix）。质量门终值 **512** = backend 361（312+14+32+3）/ shared 37 / frontend 114（99+15）；lint 0 / tsc 0；`feat/phase2-p1` 已推 origin（7 commits：3 feat + 3 fix + 1 真机发现修复）；#28/#29/#33 已关带证据评论。

### Design decisions
- [2026-09-28] 决策：并行 agent 的 commit 边界 = 文件所有权纪律（prompt 钦定精确 add 禁 -A；server.ts 等潜在共享文件要求 commit 前 diff 核查）——B 先完成先 commit，A 后续质量门在含 B 成果的树上跑 = 自动集成验证，零裹挟零冲突。
- [2026-09-28] 决策：**RESET_001 状态码 401→400**（`abbafde`，真机发现）——401 触发 client.ts 401 拦截器 refresh 重放 → 未登录重置流用户被误判会话失效强制登出，看不到「令牌无效」错误（T7 AUTH_006 同款）；业务校验失败 ≠ 认证失败。修复后真机复验：toast 展示 + 停留原页。
- [2026-09-28] 决策：resetPassword 加 **CAS 原子守卫**（事务内 `updateMany({usedAt:null})` count===1 才推进）——review 抓出 findFirst→事务的并发双成功洞（顺序复用已锁 401）。
- [2026-09-28] 决策：RESET_002 死码删除（全仓无 throw 点）——429 统一走 RATE_LIMIT 形状是正确选择，双轴认可；保留 RESET_001/003。
- [2026-09-28] 决策：admin reset-link 维持挂 monitoringRoutes——Spec 轴裁「可接受」（/api/v1/admin 前缀路径契约不变，controller 域归属正确）；admin 域出现第二处写端点再抽独立 adminRoutes。

### Deviations
- agent 自报质量门与主会话独立复验全部吻合；IDE 诊断两次推送「语法错误/枚举缺值」全为 LSP 编辑中间态伪影（提交版 tsc 实测干净）——诊断推送不可作裁决依据。
- rtk 压缩层新假象：`prisma migrate status/deploy` 被压成「Migrations: 0 applied, 0 pending」**错误摘要**（实况 No pending = 已全应用）；`find -exec` 被 rtk 拒绝致「dev.db 不存在」误判——两起均靠 `rtk proxy` 复跑/内置 Glob 裁决反转。
- fixer 纠正 lead prompt 两处：project.md 无具体错误码清单（子项不存在）；ip/UA 截断长度写反（45/500）。

### Tradeoffs
- 不抽（第三处再抽）：onSuccess 三行×2；hashPasswordResetToken ≡ hashRefreshToken（域分离可辩护）；(ip,userAgent) Data Clumps；env parseInt NaN（既有病不跨票修）。
- 改密空窗未单独真机实测——重置流已实证同构 hook 路径（useResetPassword/useChangePassword 同 onSuccess 模式）+ jsdom 行为级锁死，降级合理。
- FRONTEND_URL 未配置退化相对路径（跨机粘贴不可用）——已文档化（.env.example 注释），生产配置后消失。
- 已登录用户手点重置链接被 requireUnauth 弹回——既有守卫语义，票面未要求处理，备查。

### Open questions
- （无新增挂起）备查：重置成功 toast 与 navigate 的时序（组件卸载后 toast 闭包仍生效但未测）。

---

## [2026-09-24] Phase2-P1 立项：spec v1.2 定稿 + 27 票拆票 ✅

grill 8 决策（全量收官/WebSocket 场景重排/i18n 砍/2FA 开关制/backend git rm/OQ 进 ADR/波次依赖驱动/协议元数据完整版）→ 四域证据调研（4 agent 并行，file:line）→ spec 双轴审查（22 发现全处置，含 mfa token 可当 access token 用的安全级拦路项）→ 四组库核验（版本+API 实查定版）→ v1.2 终审定稿 → 拆票：父票 #27 + 子票 #28-#53（26 张四波次）。分支 feat/phase2-p1 待首票创建。

### Design decisions
- [2026-09-24] 决策：jose 双向显式 aud（签发 setAudience('access') + 校验 audience:'access'，禁多值 aud）——源码级核验「不传 audience 完全不校验」，反向拒收逻辑不够。
- [2026-09-24] 决策：WS 鉴权走 cookie（浏览器 WebSocket 无法设 Authorization header，协议硬约束）；前端自写 hook（两个候选库均停更）。
- [2026-09-24] 决策：VACUUM INTO 模板参数化（三链路实测可绑定，零注入）；直连三类分派（.rdp 文件/命令串/URL），深链砍（全平台无 handler 实证）；CI 升当前主线 v7 + Node 22 LTS（Node 20 已 EOL）。
- [2026-09-24] 决策：复制项目照 design 深拷贝（成员不复制）——v1.0 曾擅自反转为浅复制被审查抓回，登记修正表 #9。

### Deviations
- 拆票脚本 bash 转义事故 ×2（反引号内 VACUUM/${absPath} 被命令替换吞、$CLAUDE_JOB_DIR 未展开）——修复均走 Write 文件 + gh --body-file 零转义通道；教训：含反引号/美元符的 issue 正文禁走内联 bash，一律文件化。

### Tradeoffs
- 库核验前先「文档/审查定稿」后「核验增补 v1.2」两段式，而非核验后再写 spec——接受 v1.1→v1.2 一轮返工，换取审查与核验并行。

### Open questions
- （无新增挂起；AUTH_LOGIN 审计 userId 一条仍开放，非阻塞）
---

## [2026-09-23] 票 #26：frontend 测试锁 2 线程 ✅

方案 A（用户拍板）：vite.config.ts test 段 `pool: 'threads'` + `poolOptions.threads.{maxThreads:2, minThreads:1}`（commit 6f8a5b5，Closes #26）。默认命令复验 99/99 绿 54.5s（修复前默认并发 7 败/99 @ 98-121s）。

### Design decisions
- [2026-09-23] 决策：config 必须同时显式 `pool: 'threads'`——vitest 3 默认池是 forks，只写 `poolOptions.threads.*` 不生效（CLI 验证时显式传了 --pool 才绿，config 移植时差点漏）。
- [2026-09-23] 决策：minThreads:1 一并固定——只锁 max 时 vitest 仍可按核数起 min 池，锁 min 才与基线记录口径严格一致。

## [2026-09-23] 票 #25：审计脱敏清单补 accessToken/refreshToken ✅

TDD 红→绿（backend 312 全绿），真链路复验（修复后登录新行 `[REDACTED]`、旧行明文保留），双轴 review 双零发现。commit `c5bd16d`，票已关。

### Design decisions
- [2026-09-23] 决策：彻底抹除口径（用户拍板）——值替换 `[REDACTED]` 不留指纹；token 对审计零价值，IP/UA 已足够定位。
- [2026-09-23] 决策：refreshToken 一并追加——当前 login 响应体实际不含它（走 httpOnly cookie），但票面建议方向明文列出，属防御纵深（未来响应体带 refresh 即自动覆盖）。
- [2026-09-23] 决策：存量 dev.db 不清——票面口径「旧数据不清」，且 JWT 均 15m 过期无价值；真链路复验特意展示新旧行对照。

### Deviations
- （无）review Standards 轴 1 条弱 judgement call 备案不采纳：精确键名匹配的开放集合代价（每次新增 token 类键靠人记得补清单）——现状显式清单 + 注释自认 + 单测锁定是合理取舍，再漏一次升级为后缀匹配。

## [2026-09-23] 票 #24（P0-10）：P0 浏览器级总验收 ✅

纯验证票（无代码改动），八路径全过，证据贴 #24 评论。dev 栈（3000/3001）+ compose 栈（8080）双栈验证，Chrome DevTools MCP（mcp-dom-match-pitfalls 六陷阱全程适用：icon 按钮 title 匹配、evaluate 内联点击+延时断言、isolatedContext 双用户/双栈）。质量门终值 **447** = backend 311 / shared 37 / frontend 99（P1 起点基线）。验收修复 1 项（票面授权范围）：docker/nginx.conf 补 `location = /index.html` no-cache 规则。

### Design decisions
- [2026-09-23] 决策：CSV 落盘验证双轨——浏览器层拦 `createObjectURL` 持有 Blob 直读字节（7583B 与响应等长 + 首行 header），磁盘层 Bearer curl 同端点存档。理由：本机 CentBrowser 下载询问设置挡住静默落盘，blob 拦截证明 a[download] 链路完整、curl 证明字节级输出，两者合壁等价于落盘验证。
- [2026-09-23] 决策：趋势「只含成功」用差分实证——今日桶 operations=3（三个成功操作）而非 4（失败改密不计入），比断言 SVG 形状更强。
- [2026-09-23] 决策：compose 栈验证用独立 isolatedContext（compose8080），从机制上规避 cookie jar 跨栈串扰（multi-stack-localhost-cookie-jar 的根治版）。

### Deviations
- 票面「无代码改动」实改 docker/nginx.conf +6 行——票面 AC 明文授权（「若 nginx 配置未含则本票补 location 规则——属验收修复允许范围」）。复验：`/` 与 `/index.html` 均 `Cache-Control: no-cache`，`/assets/*` 仍 immutable 长缓存。

### Tradeoffs
- 不提交验证 CSV 入库：含 7 处 AUTH_LOGIN detail accessToken JWT 明文（#25 缺口双通道实证），仅票评论引用 header 行。
- frontend 基线以 `--poolOptions.threads.maxThreads=2` 口径记录（默认并发在本机爆已知 OQ 超时，7 败/99 失败集漂移；单文件恒绿）。备选：默认口径记 92/99——被否，掩盖环境挤压本质。

### Open questions
- （无新增挂起）已知 OQ「userEvent 全量并发超时」当日实证恶化 2→7 条，已单开 issue 跟踪；父票 #14 验收清单已核验，关票流程待用户确认。

## [2026-09-23] 票 #23（P0-9）：审计日志页 ✅

TDD 三分片（queries +6 / utils +3 / 组件净增 8，82→99 全绿；lint 0 / tsc 0 / build 过），双轴 review（Standards 0 硬违规 + 4 judgement call 采纳 2；Spec 7 项采纳 3 备查 3），修复复验后真机手验全过（筛选 URL 联动 / 空态 / detail 折叠 / CSV 首行 header / 系统占位 / IP 掩码 / 分页禁用态）。commit ef10fc9 双 push，票外发现开 #25（accessToken 脱敏缺口）。

### Design decisions
- [2026-09-23] 决策：useAuditLogs 走 api.getRaw（分页端点含 pagination）+ queryKey [audit-logs, filters, page]；URL 拼装键序固定（userId→action→resource→startDate→endDate→result→page），空值不拼。
- [2026-09-23] 决策：导出 401 → ensureRefreshed 重试一次（review 采纳，对齐统一客户端口径），仍失败 toast 中文不跳 login（用户主动动作可重试）；ApiErrorResponse 中文消息透传。
- [2026-09-23] 决策：formatTime 手动 pad 拼装替代 toLocaleString——full-icu 分隔符为 /（09/23）与 #22 注释口径 MM-DD 从交付起不符（无人断言锁过），本次测试锁死 MM-DD，仪表盘活动流同步微调。
- [2026-09-23] 决策：result: undefined 与缺键等价（TanStack hash 丢 undefined 键 + auditLogParams 跳过），segmented「全部」不清键。

### Deviations
- 票面「Create AuditLogsPage.test.tsx」实为扩充（#21 骨架 4 条并入 4→13）。
- 票面 3 文件实改 8：review 修复带出 client.ts export（API_BASE/ensureRefreshed）与 utils downloadBlob 收敛（rdp/csv 共享，顺带修 revoke 缺失）。

### Tradeoffs
- 不采纳：读 Content-Disposition 文件名（spec 未规定，固定 audit-logs.csv）。useUsers 全量分页（票面口径，>100 截断备查）。
- 备查：formatTime 显示 09/23→09-23（对齐注释口径的有据变化）；toast 错误提示票外防御（两先例）。

### Open questions
- （无新增挂起；AUTH_LOGIN accessToken 脱敏缺口已开 #25 跟踪）

## [2026-09-15] 票 #22（P0-8）：仪表盘页 ✅

TDD 四分片（后端 username 契约 / constants / queries / 页面五块，全程 RED→GREEN + REFACTOR），双轴 review（Standards 0 硬违规 + 6 judgement call 采纳 3；Spec 忠实度高 + 2 备查）。质量门 **430** = 基线 414 + 新增 16（backend 311(+2) / shared 37 / frontend 82(+14)；lint 0 / tsc 0 / 三包 build 过）。commit `decfc21` 双 push，真机手验五块 + staleTime network 实证（SPA 往返无重取）。

### Design decisions
- [2026-09-15] 决策：**后端 AuditLog DTO 加 username**（票外改动）。理由：票面活动流要「操作人 username」，但 #20 钦定 recentActivity=toDTO 直出无此字段，前端 useUsers 分页 map（100/页上限 + staleTime 错位）是妥协品；后端批量 join 成本极低、#23 直接受益、spec L55「操作人置空」模型下 username null ↔ userId null 一一对应。CSV 不动（机器消费 userId）。
- [2026-09-15] 决策：趋势走 /admin/stats/users（30 桶补零 DailyActivityStat[]），统计三格取 Dashboard.stats；useProjectStats 按票面建、页面无消费块（排行图留 P1）。
- [2026-09-15] 决策：usageTier/formatUptime/errMsg 抽 utils.ts——react-refresh/only-export-components lint 门强制纯函数出组件文件。

### Deviations
- 票面「Create AdminDashboardPage.test.tsx」实为扩充（#21 已建 4 条守卫测试），并入同文件两 describe。
- 真机联调暴露 queryFn 选 getRaw 错配（getRaw 返回完整响应体不剥壳；jsdom 双层 mock 均测不出，浏览器渲染 data.health undefined 才崩）→ 改 api.get，测试先红后绿。真机是 mock 盲区的唯一暴露层。
- review 修复 3 项：① username join 五行块抽 fetchUsernameMap 共享（两 service 逐字重复）；② errMsg 提进 utils（与 UserManagementModal 逐字重复，两处同步，顺带删后者 unused import）；③ 删测试 useProjectStats 死 mock。

### Tradeoffs
- 不采纳：usageTier 返回语义档位——单消费方 + 边界测试锚定。
- 不采纳：formatTime 前瞻提 utils——#23 审计页消费时再提，现在抽是 Speculative Generality。
- 不采纳：测试 helper overrides 参数统一——describe 级结构清晰优先。

### Open questions
- AUTH_LOGIN 行操作人恒显示「系统」：P0-5 audit middleware login 未认证 userId=null（spec 口径）下游效果，前端忠实执行；登录人其实可知（请求 IP/userAgent 都记了），是否让 login 审计带 userId 待用户裁决（不阻塞）。
- TrendChart 单日数据（length=1）单点 polyline 视觉不可见：30 桶补零常态不出现，备查。

## [2026-09-15] 票 #21（P0-7）：/admin 路由骨架 + DataTable + favicon ✅

TDD 全程（DataTable 7 测试 + 两页骨架 8 测试，分片 RED→GREEN），双轴 review（Standards 0 硬违规 / Spec 忠实实现无缺口）+ 修复 3 项。质量门 **414** = 基线 399 + 新增 15（frontend 68；lint 0 / tsc 0 / 三包 build 过）。commit `9d8cc1e` 双 push 关票，compose 栈 favicon 实测 200。

### Design decisions
- [2026-09-15] 决策：两段式守卫 loader 用 requireAuth。票面文件节「加 requireAdmin」与接口契约「loader 只复用 requireAuth」字面冲突——按接口契约 + 立项决策裁决（payload 仅 { userId } 无 role，requireAdmin 不存在是既定设计，spec L164 措辞已被立项节修订）。
- [2026-09-15] 决策：守卫 **fail-closed**（`!me || me.role !== 'admin'`）。理由：useMe retry:false，请求失败 me=undefined 时票面模式 `me && me.role !== 'admin'` 放行渲染（fail-open），P0-8 接真数据即权限洞；双轴交叉确认采纳，+2 回归用例（me=undefined → 重定向）。
- [2026-09-15] 决策：isLoading 骨架自绘深色，不复用 UIComponents LoadingTable。理由：LoadingTable 是 v1 浅色遗产（bg-white/gray），与 slate-950 admin 界面冲突，spec「深色 slate-950 中文界面」优先。
- [2026-09-15] 决策：render 语义 = 完全接管单元格（render 存在不回落字段直出）。review (c)2 采纳：`??` 回落会在 render 故意返回 null 时意外直出字段值。
- [2026-09-15] 决策：DataTable 行 key 用 index——消费场景是分页只读列表，无行重排。

### Deviations
- Sidebar.test.tsx 补包 MemoryRouter（票面清单外）：Sidebar 引入 useNavigate 的必要配套（Router context），3 处 render 全补，既有 3 测试零破坏。
- review 修复 3 项：① fail-closed（+2 用例）；② DataTable thead 抽取消两份重复（Standards Duplicated Code）；③ render 接管语义。
- 本次会话生成层多次文件损坏（烂尾句/语法残缺 4 次），全部靠事后 sed/诊断核实修正——生成内容必须回读验证。

### Tradeoffs
- 不采纳：分页四参数捆 pagination 对象（Standards Data Clumps judgement call）——票面钦定扁平接口，P0-9 消费接口精确。
- 不采纳：两页守卫抽 useAdminGuard hook——骨架期两处逐字同构是票面钦定「统一模式」；P0-8/9 填充出现第三处再抽，现在抽是 Speculative Generality。
- 不采纳：Sidebar `currentUser?.role` 改直取（Standards 极轻 Speculative Generality）——票面字面钦定 `?.`。
- spec「审计页 DataTable 排序」：本票 DataTableProps 无排序字段，P0-9 消费时按需扩展 props（票面接口契约为准）。

### Open questions
- 无新增。衔接：P0-8 仪表盘消费趋势数据须 UTC 日界同口径（#20 交付契约）；P0-9 审计页 constants 标签映射须含 SECURITY_SUSPICIOUS_IP action + security resource（#19 交付契约）。


## [2026-09-15] 票 #20（P0-6）：健康检查扩展 + 监控 API ✅

TDD 全程（unit 10 五片 + integration 5 + healthRoutes router-seam 2，全程 RED→GREEN），双轴 review（Standards 0 硬违规 / Spec 2 AC 缺口 + 1 建议，全采纳修复）。质量门 **399** = 基线 384 + 新增 15（backend 309；lint 0 / tsc 0 / 三包 build 过；无 .env 场景 15/15 绿）。commit `bc5af3b` 双 push 关票，CI 34922419728 全绿。

### Design decisions
- [2026-09-15] 决策：**503 分支用 router-seam 测试**（vi.mock getSystemHealth + supertest 小 app 挂载）。理由：AC「compose 探活不破」押注在 database:false → 503 分支，真库 integration 无法注入 DB 宕机；vi.mock service 层后 router 是被测 seam。**Express 5 实证：Router 不能直接传给 supertest**（router@2.x `argument callback is required`），须 `express()` 小 app 挂载——与 [[tool-search-core-tools-hidden]] 无关，新坑记下。
- [2026-09-15] 决策：趋势分桶 **UTC 日界**（`toISOString().slice(0,10)`）。票面 `date:'YYYY-MM-DD'` 未规定时区；UTC 与 Prisma/ISO 链路一致，类型注释声明，前端消费同口径（票 #22 衔接点）。
- [2026-09-15] 决策：**趋势 success-only 双保险**——where `result:'success'` + 分桶层 `row.result !== 'success' continue`。理由：AC「趋势 failure 排除用例固化」在 service seam 行为级成立（mock findMany 返回 failure 行验证分桶排除），而非仅参数断言。
- [2026-09-15] 决策：getDashboard 六查询 Promise.all 并发（health/online/三计数/recent），DTO 组装单层。
- [2026-09-15] 决策：onlineUsers 断言锚定 shared `LAST_ACTIVE_THROTTLE_MS`（5min 口径单一真相源，CONTEXT.md「在线」定义）。

### Deviations
- 票面文件清单外 2 文件：routes/healthRoutes.test.ts（review 修复产物：503 分支零覆盖）、shared types.ts 之 Dashboard 段（票面行为节明文授权「Dashboard DTO 进 shared types.ts」）。
- auditService.ts `toDTO` 改 export（+1 -1）：recentActivity 行→DTO 映射零复制的必要支撑，纯可见性放宽。
- **review 修复 3 项**：① stats/users+projects 403 实测补齐（AC「三端点门禁实测」）；② healthRoutes 503 分支直测（上述 Design decisions 第 1 条）；③ 趋势 findMany 补 `orderBy: createdAt desc`（超 cap 10000 截取须是「最近」——auditService export spec L118 同款语义；票面字面未写 orderBy，忠实票面但超限场景分桶有偏，采纳修复）。
- healthRoutes 未见 controller 直调 service：分层字面偏差（routes→controllers→services）。理由：无参读端点 controller 即 Middle Man；旧代码 route 内裸查 prisma 先例已在，本次已上收 service。**豁免是否成文入 project.md 留用户裁定**（不挂 OQ 清单，属文档层面）。

### Tradeoffs
- **不采纳**：healthRoutes 补 controller 层（同上）。
- **不采纳**：diskUsage -1 改 `number | null`（Standards 轴 Primitive Obsession judgement call；票面钦定 -1）。
- **不采纳**：monitoringService 拆分（Divergent Change judgement call；票面钦定单文件，体量 ~100 行，增长再拆）。
- monitoringRoutes 三行重复 authMiddleware+roleMiddleware('admin')：auditRoutes 先例同构，未到抽取阈值。

### Open questions
- 无新增。衔接提醒：前端仪表盘消费趋势数据需 UTC 日界同口径（票 #22）；SECURITY_SUSPICIOUS_IP 中文标签映射（票 #23）。



## [2026-09-11] 票 #19（P0-5）：IP 风险检测 ✅

TDD 全程（unit 7 六片 RED→GREEN，fake timers），双轴 review（Standards 0 硬违规 / Spec 0 阻塞）+ 修复 2 项。质量门 **384** = 基线 377 + 新增 7（backend 294；lint 0 / tsc 0 / 三包 build 过；无 .env 场景 7/7 绿）。commit `03aa3e5` 双 push 关票，CI 34557109776 全绿。

### Design decisions
- [2026-09-11] 决策：**白名单双形态匹配**（`path === p || path === '/api/v1' + p`）。理由：IP 检测中间件挂 app 根（票面钦定 `app.use(...)` 全局），req.path 含 `/api/v1` 前缀；generalLimiter 挂 `/api/v1/` 下 req.path 剥前缀——同一常量两个消费点 path 语义不同，只匹配裸 '/health' 则生产豁免永不命中（NAT 心跳误报防线失守，express-rate-limit-mount-path 同族陷阱）。专项回归用例锁定全路径形态。
- [2026-09-11] 决策：resource `'security'`（票面触发动作只列 action/detail/ip，schema resource 必填须给值）。选值与票 #16「认证动作归 security 域」裁决一致。
- [2026-09-11] 决策：result 不显式写（走 schema `@default("success")`）。理由：票面 create 参数最小集；可疑 IP 告警无 HTTP 成败语义，强行与 audit.ts 路径同构反而引入假语义。
- [2026-09-11] 决策：**限频惰性全表清扫**（`sweepExpired`，60s 至多一次）。理由：spec L160「内存 Map 带窗口过期淘汰，防长期运行泄漏」——票面钦定的惰性重置只覆盖 revisit 的 IP，扫描器换源的一次性条目无界驻留（IPv6 扫描真实敞口）；限频清扫摊销 O(size)/min，仍「无后台定时器」不违票面手段钦定。无可观察行为差异（内存卫生），由既有行为测试回归保护。

### Deviations
- 无文件清单外文件（Create 2 + Modify 1 全按票面）。
- **review 修复 2 项**（双轴均无硬伤，采纳如下）：
  1. [Standards] `action`/`resource` 裸字面量 → `satisfies AuditAction` / `satisfies AuditResource` 锚定 shared 枚举（project.md「共享类型从 @remotehub 导入」；action 落 String 列 tsc 不报，防枚举改名静默漂移）。
  2. [Spec-低危 + Standards 跨轴] 上述 sweepExpired 限频清扫。
- server.ts 中间件编号 7→8 重排（净化节顺延，插节必然）。

### Tradeoffs
- **不采纳**：RATE_LIMIT_SKIP_PATHS 类型改 `readonly string[]` 注解消两处 cast——票面钦定 `as const`，消费侧 cast 是 `shared/enums.ts:38` 全 repo 先例。
- **不采纳**：result 显式 `'success'`（同上 Design decisions 第 3 条）。
- **不采纳**：RATE_LIMIT_SKIP_PATHS 搬 config/rateLimiter 侧——票面钦定文件位置（Produces 列在 ipMonitor.ts）。
- 不加 integration 场景：票面钦定 unit only；挂载为单行无逻辑，既有 supertest 集成全量请求已间接触达（中间件抛错即全红）；全路径形态风险已由 unit 专项回归覆盖。

### Open questions
- 无新增。衔接提醒：前端 action→中文标签映射需含 `SECURITY_SUSPICIOUS_IP` / resource `security`（票 #23 审计页义务，非本票）。



## [2026-09-04] 票 #18（P0-4）：输入净化中间件 ✅

TDD 全程（unit 20 先红后绿 + integration 3 场景行为级 RED），双轴 review 无硬伤 + 修复 4 项。质量门 **377** = 基线 351 + 新增 26（backend 287：unit 21 + integration 23→含补的 query 2 场景；lint 0 / tsc 0 / 三包 build 过）。commit `ea6bdb9` 双 push 关票，CI 33852580210 全绿。

### Design decisions
- [2026-09-04] 决策：拒绝行为形态 = sanitizeValue 抛 `createAppError('VAL_001')`，middleware try/catch → next(err)。理由：纯函数语义无副作用（输入→输出或异常）；AppError 走既有全局 error handler 落 422，middleware 不重复错误分类。备选：middleware 扫描检测（拒——递归逻辑重复两遍）。
- [2026-09-04] 决策：**Express 5 `req.query` 是 prototype getter（无缓存、每次访问重新解析返回新对象）——实例赋值抛 TypeError、原地 mutate 被丢弃，必须 `Object.defineProperty` 实例 value 属性覆写**。理由：express@5.2.1 源码 `lib/request.js:217` 实证；这是票面「作用 req.query」在 Express 5 下的唯一可行写回方式（票面未预见）。
- [2026-09-04] 决策：SQL 正则 `'\s*(or|and|union|select|insert|update|delete|drop)\b` + i flag——票面字面无 `\b` 和 i；加 `\b` 防 `'oracle'` 类正常词误杀（or 后须非词字符），i 覆盖大小写变体。误杀防线用例（「Select 演示」「A and B」）均不受影响（无引号前缀）。
- [2026-09-04] 决策：事件属性剥离覆盖双引号/单引号/无引号三形态（票面字面仅双引号）——同一意图的完整实现，剥离不拒绝宁多勿漏。
- [2026-09-04] 决策：integration 场景3（notes 豁免）落在 Connection 上（票面字面写 projects notes——**Project 无 notes 字段**，schema 事实错误）。

### Deviations
- 票面文件清单外 1 文件：test/helpers/serverBootstrap.ts（双轴 review 后抽取：bootstrap 骨架在 audit.middleware/audit.api/sanitization.middleware 三处逐字复制达抽取阈值，P0-5/6 还会加两份；qs.ts 先例）。三文件改一行消费。
- integration 场景3 端点从 projects 改 connections（Project model 无 notes，Connection 有——schema 实证）。票面意图「notes 豁免」不变。
- **review 修复 4 项**（双轴均无硬伤，采纳如下）：
  1. **[Spec-中] SANITIZATION_EXCLUDED_FIELDS 追加 oldPassword/newPassword**（reviewer 置信 85）：change-password 端点键名不命中 password 精确匹配，而密码合法含注入样字符——不豁免则改密 422，或剥离后入库 → **改密成功即永久无法登录**。票面条文键名缺口被忠实执行放大成用户可感缺陷，spec L153 已回写。+1 unit 用例（含注入样字符的密码对象透传）。
  2. **[Spec-低] integration 补 GET query 场景4/5**：query 净化的 defineProperty 覆写在真实 HTTP 层零证据（unit fakeReq 是 own property，恰好绕开 Express 5 真实形状——mock-real-runtime-shape 教训位置）。`?userId=' OR 1=1 --` → 422 + 合法 query → 200 两条闭合。
  3. **[Standards-建议] 抽 serverBootstrap.ts**（上述 Deviations 第 1 条）。
  4. **[Standards-观察] unit env 前置注释措辞**微调（「CI 无 .env 必崩」对本文件不成立，改范式一致性措辞）。
- **不采纳**：description 加入豁免（reviewer 判二选一，选 (b)：不私自扩权偏离票面钦定清单——挂 OQ 交裁决，见下）。

### Tradeoffs
- `--` 注释拒绝会误杀正常文本含 `--`（票面钦定，notes 豁免覆盖技术内容）；`&&`/`rm -rf` 同理——内网中文场景误杀面可接受。
- XSS 剥离不对抗编码变体（< 等）：剥离不拒绝的兜底语义 + helmet CSP 已挡执行面，深对抗超票面。
- sanitizeString 先检测拒绝（短路）再剥离，拒绝时原值不入库不返回。

### Open questions
- **Project `description` 不在豁免清单**（Standards 轴 review 判 spec 层错位）：schema 事实是 Project 自由文本字段为 description 非 notes——用户在项目描述写 `ssh … && ls`、`--` 类技术内容会被 422。二选一待裁决：(a) spec 修订补豁免（中文描述含技术串概率不低）；(b) 明示接受误杀面。实现未私自扩权。
- Express 5 query 覆写方式（defineProperty）属 express 5 生态标准做法，记 notes 供 P0-5/P0-6 复用。

## [2026-09-04] 票 #17（P0-3）：审计查询/导出 API + auditCleaner

TDD 全程（unit 19 先红后绿 + integration 5 场景 supertest 真库），质量门 **351** = 基线 327 + 新增 24（backend 261；lint 0 / tsc 0 / 三包 build 过）。

### Design decisions
- [2026-09-04] 决策：票面「接口契约」节把 4 函数（query/export/clean/start）全列在 `// auditService` 注释下，与文件清单 Create `auditCleaner.ts` + 行为节「遵循 sessionCleaner 既有模式」矛盾。裁决按**文件清单+行为节**：queryAuditLogs/exportAuditLogsCsv → services/auditService.ts，cleanAuditLogs/startAuditCleaner → utils/auditCleaner.ts（sessionCleaner 先例 = clean+start 同文件）。
- [2026-09-04] 决策：queryAuditLogs 返回值在票面 `{data,total}` 基础上加 `page/pageSize`（clamp 后）。理由：controller 拼 pagination 响应需要 clamp 后值，service 再 clamp 一遍是重复逻辑；加字段向后兼容。
- [2026-09-04] 决策：endDate 为 date-only（YYYY-MM-DD）时按当天 23:59:59.999Z 截止。理由：`new Date('2026-01-31')` 解析为 UTC 00:00 会静默漏掉当天数据；ISO datetime 原样解析。前端日期选择器天然产 date-only。
- [2026-09-04] 决策：CSV 行终止符 `\n`、无 BOM（票面未规定；RFC CRLF/BOM 对 Excel 中文场景有价值，留给前端/后续票按需加）。换行符不包裹会断行，csvEscape 对 `[",\n\r]` 一律包裹（超票面的格式正确性要求）。
- [2026-09-04] 决策：cleanAuditLogs 的「91 天前记录」在 mock 层退化为 where.createdAt.lt 断言（deleteMany 参数即等价证据），vi.setSystemTime 锚定 cutoff 精确性。
- [2026-09-04] 决策：integration 场景1 用 `?action=PROJECT_CREATE` 过滤隔离断言。理由：beforeAll 的 admin 登录本身产生 1 条 AUTH_LOGIN 审计（auditMiddleware 挂载的副作用），裸 total 断言恒多 1。

### Deviations
- 票面文件清单外 3 处：test/integration/audit.api.test.ts（票面 TDD 步骤2 要求 integration 但清单未列文件，命名从 audit.middleware.test.ts 先例）、utils/qs.ts + userController.ts 改引用（qsParam 双 controller 复用，预防 Standards Duplicated Code）、openspec/project.md 错误码清单补 AUDIT 族（Standards review 指出文档同步债）。
- **CSV 非流式**（Spec 轴 (c)1）：权威 spec 有「CSV 流式下载」表述，但票面 Produces 钦定 `exportAuditLogsCsv(...): Promise<string>` 返回串——两者矛盾以票面为准（票面是拆票时的实施契约）。10000 条上限兜底后内存风险 ≈2MB；若未来上限放开再改流式。
- queryAuditLogs 返回 `{data, total, page, pageSize}`（票面签名 `{data, total}` 是最低要求，加字段供 controller 拼 pagination，见 Design decisions）。
- 「91 天前记录」在 mock 层退化为 deleteMany where cutoff 断言（unit 不连真库，where 参数即删除行为的等价证据；真库删除语义由 integration 层覆盖整体链路）。
- review 修复 3 项：server.ts bootstrap 注释编号重复残留（// 4 listen 死注释，Spec+Standards 双轴共同点名）；AuditLogRow 改 `Prisma.AuditLogGetPayload`（原 `Awaited<ReturnType<...>>[number]` 与顶部「Prisma.* 命名空间」注释不符）；env AUDIT_RETENTION_DAYS 加 `Math.max(1, …)` 下界（0/负保留期会删光审计日志）。

### Tradeoffs
- detail JSON.parse 宽容策略：非法 JSON/数组落 null 不抛（审计展示数据损坏不应炸查询端点）。
- export 失败包装 AUDIT_002：AppError 透传（AUDIT_001 仍是 400）、其余包装 500——controller 无需重复 try/catch 分类。
- **不采纳（Standards）：校验上移 controller**——project.md:48「controllers（输入验证）」vs 校验全在 service buildWhere。理由：AUDIT_001 的 unit TDD 票面钦定在 service 层（createPrismaMock）；buildWhere 被 query/export 双消费，校验上移要么复制两遍要么失去 service 守卫；controller 的 `as` 断言是「service 会验」的显式契约。authController 先例是业务校验在 service、控制器只做格式归一，实质一致。
- **不采纳（Standards）：auditRoutes.use() 收拢两行中间件**——userRoutes 逐行挂载是既有风格，2 行重复不值一个 use 抽象。
- **不采纳（Standards）：分页 clamp 三处统一**（auditService 双向 [1,100] vs userController/userService 仅上限）——真观察但属跨票重构，语义差异是各票票面钦定，留 phase2 统一。

### Open questions
- 无新增。integration 场景 4/5（CSV 导出 / AUDIT_001 端到端）超票面 3 场景——正向冗余（测的均为 spec 行为），同票 #16 先例。

## [2026-09-04] 票 #16（P0-2）：审计中间件 + 16 端点挂载 + supertest 集成层

TDD 全程（unit 16 先红后绿 + integration 6 场景行为级 RED：目标断言失败而非 import error），双轴 review（Standards 0 硬违规 + Spec 无违背）+ 修复 1 项（params.uid 兜底收紧），质量门 **327** = 基线 304 + 新增 23（backend 237 含 unit 16 + integration 7；lint 0 / tsc 0 / 三包 build 过）。commit `50d84da`。

### Design decisions
- [2026-09-04] 决策：AUTH_LOGIN/AUTH_LOGOUT/AUTH_PASSWORD_CHANGE/AUTH_PROFILE_UPDATE 的 resource='security'（design §14.2 无权威映射表，四动作统一归安全域——login 失败是暴破检测核心数据源，P0-5 可疑 IP 会 join；register 记 USER_CREATE+resource='user'）。理由：resource 筛选的 admin 心智模型一致，避免认证动作碎片化跨 resource。
- [2026-09-04] 决策：挂载顺序 authMiddleware → audit → role/projectRole。理由：req.user 要 auth 填充；403（权限拒绝）也记 failure——「谁试图做什么」语义。
- [2026-09-04] 决策：resourceId 解析链 before.id → getResourceId 回调 → body.data.id → params.id（**不取 params.uid**）。理由：member 嵌套路由 params.id 是父 projectId、uid 是 userId，皆非 projectMember 行 id——真 id 只在 before 快照或响应体；review 抓出 uid 兜底在 before 降级时误记 userId，收紧。
- [2026-09-04] 决策：**AuditLog 同名 OQ 裁决**（见顶部清单）——Prisma 类型一律 `Prisma.*` 命名空间引用，shared 裸名导入不冲突；audit.ts 顶部注释固化约定。
- [2026-09-04] 决策：SENSITIVE_FIELDS 追加 `password` 键（票外安全修正）。理由：decrypt-password 响应 data={password:明文}，原 4 键清单不覆盖 → CONNECTION_ACCESS 的 detail.after 会把明文密码落审计表（场景 6 实证堵住）。spec L112 列举已回写。备选：CONNECTION_ACCESS 特判不记 after（拒——中间件按 action 特判是耦合）。
- [2026-09-04] 决策：supertest 连真库时序 = env.ts 前置占位变量 → beforeAll setupTestDb → 覆盖 process.env.DATABASE_URL → `vi.resetModules()` + 清 globalThis.prisma → **动态 import server**。理由：config/env.ts 是 import 期快照，seedAdmin 静态 import 链会提前锁定占位 URL（首跑 RED 即暴露）；resetModules 保证 server 链重新构建 env 快照。备选：vi.mock prisma 模块 + Proxy 转发（拒——偏离真链路精神）。

### Deviations
- 票面文件清单外 2 文件：testDb.ts（setupTestDb 返回 url——动态 import server 指向临时库的必要配套）、shared/constants.ts（上述 password 键）。
- **env.ts 位置 `src/test/integration/` → `src/test/helpers/`**（CI 首跑暴露）：unit 的 audit.test.ts 经 audit.ts 顶层 `import prisma` 拉起 config/env.ts 的 requireEnv——本地 vitest 自动加载 .env 注入 process.env 掩盖，CI 无 .env 直接崩（既有 service test 不炸是因 vi.mock 掉 prisma 模块）。移 helpers 供 unit/integration 共用，commit `a54b092`+`7a2f0c9`。**教训：本地 .env 掩盖 CI 环境差异的又一实例（[[ci-prisma-generate-required]] 同族）。**
- integration 6 场景超票面 4 场景：+场景5（register/Member resourceId 语义）、+场景6（decrypt 脱敏端到端）——review 认可方向一致非有害。
- NODE_ENV guard AC 为间接实证：supertest 动态 import server 全程不监听端口（若 bootstrap 跑了会 seed+listen+撞端口）——无显式断言但链路即证据。

### Tradeoffs / 环境坑（可复用）
- **vi.spyOn(PrismaClient delegate) + mockRestore 会破坏方法属性**：restore 后 `prisma.auditLog.create` 变 undefined（tinyspy × Prisma delegate 结构），殃及后续场景全挂 not a function。修：预先 bind 保存原函数，恢复用 `spy.mockImplementation(original)` 回落而非 restore。
- **prisma migrate deploy 冷启动可达 47s**（user+sys 仅 1.3s，全 I/O 等待——Defender 首扫/磁盘忙；tmp 残留 18 个测试库加剧）：清 tmp 后 13s 仍超 hookTimeout 10s → beforeAll 显式 120_000 超时。CI 慢机同理需要。
- flushAudit = setImmediate 一轮 + 50ms setTimeout（审计 setImmediate 异步落库 + prisma create 真 promise）：Standards review 建议轮询断言（vi.waitFor），暂维持实测稳定方案，CI 首跑见分晓。
- `(globalThis).prisma = undefined` 耦合单例键名（Standards review）：导出 reset 钩子本身也是 smell，注释说明维持现状。

### Open questions
- 无新增。观察项：login 成功的 detail.after 含 accessToken（SENSITIVE_FIELDS 键名精确匹配不含 'accessToken'，15min 短命 JWT）——spec「after 取自响应体」无例外条款，忠实实现；P0-3 admin 展示层或后续票可裁定是否豁免。

## [2026-09-04] 票 #15（P0-1）：AuditLog schema + migration + shared 审计类型

TDD 全程（schema.test.ts 三断言先红→migrate dev 后绿 6/6），双轴 review（Standards 0 硬违规 / Spec 0 缺陷）+ 修复 2 项，质量门 304 = 基线 302 + 新增 2（lint 0 / tsc 0 / 三包 build 过）。commit `c891007`，双 push（feat/phase2-p0 + FF main），票自动关闭，票评论记基线刷新。

### Design decisions
- [2026-09-04] 决策：`AUDIT_ACTIONS` 21 值 = design §14.2 全集（22 值）恰好移除 `AUTH_REGISTER`（spec 修正表 #13）。理由：票面只给计数未列值，spec L100 指回 design §14.2，逐值核对后落 enums.ts（不猜）。
- [2026-09-04] 决策：接受 Standards 轴建议补 `AUDIT_RESULTS` 三件套，types.ts 两处 `result` 字面量改 `AuditResult`。理由：照 enums.ts 既有先例（as const + type + is* 谓词），P0-2 查询参数校验将直接消费 `isAuditResult`；票面签名是最低要求，枚举表达不偏离语义。
- [2026-09-04] 决策：索引断言从 `toHaveLength(4)` 升级为四个索引名集合断言。理由：双轴 review 共同点名「数量断言抗误报弱」；名称自 migration.sql 实证后写死。

### Deviations
- 无。票面 5 文件 + migration 目录逐项落实，review 修复为增强非偏离。

### Tradeoffs
- `result` 列 String + `default("success")` 而非 Prisma enum：项目约定「DB 不用 JSON/Enum 类型」（project.md），值域守卫放 shared 层。备选：Prisma enum（违约定，弃）。
- 保留票面钦定的 shared `AuditLog` 接口名（拒 review 改名 `AuditLogEntry` 建议）：票面是实施契约，P0-2/5/6 Consumes 引用该名；若要改名须回改 spec 修正表 + 下游票面。挂 Open Question 交裁决。

### Open questions
- 见顶部清单三条（AuditLog 同名 / frontend flaky / SQLite 方言）。

## [2026-09-04] phase2-P0 立项（grill → spec → 拆票全链，phase2 解锁）

### Design decisions（一行一条）
- 决策：P0 三模块先行（审计/监控/安全一个 spec 闭环）；P1/P2 各自开工前再 grill。备选：12 模块一个 spec（拒——等价迁移先例不可复制，4 月 design 漂移已演示「一次写全」必过时）。
- 决策：新开 spec（`2026-09-04-phase2-p0-audit-monitor-security-spec.md`），4 月 design/plan 原文不动（P1/P2 存量参照）。
- 决策 3 原拍 B（spec→plan→tickets 三层），拆票前用户 ask-matt 质疑触发**翻案 A（直通）**——翻案窗口成本≈0，写 plan 的考证成果全部迁移进票面（接口契约/文件清单/AC 长在票上）。
- 决策：审计成败都记；result **独立列**（拆票倒逼修正表 #15——藏 detail JSON 则 result 筛选与趋势 success-only 无法 Prisma where，[[queryable-fields-not-in-json]]）。
- 决策：全栈交付（/admin 仪表盘 + 审计页）；在线口径 lastActiveAt 5min 与 T8 顶栏同源；perf 归 P1；活动流全显/趋势 success-only；IP 检测复用 T8 限流白名单（NAT 防误报）；拆票 10 张；分支 feat/phase2-p0。
- 决策：backlog 归位——favicon + no-cache 归 P0，假重置 + 改密 toast 标 P1 轮次，8 项留 backlog。

### Deviations
- spec 自审抓出三处未考证断言（审计端点清单未对照真实路由 / V1 参照文件存在性未验 / Session 口径写「实测」实为推理）——全部补查证后修正，新增两项真发现：**POST /users 幻觉端点**（v2 建用户唯一入口是 /auth/register → 动作记 USER_CREATE，枚举 22→21 值）、**heartbeat 未排除**（T2 产物 4 月 design 不可见，NAT 下 ~360 条/min 将刷爆审计表）。
- favicon 用 .svg + `<link rel="icon">`（非 .ico——二进制 AI 不可产，显式 link 后浏览器不再自动请求 /favicon.ico，等效清 404）。
- requireAdmin 两段式守卫（loader 仅 requireAuth + 页面组件 useMe 判 role 重定向）——jwt.ts 签名 payload 仅 { userId } 无 role，不动一期契约。

### Tradeoffs
- supertest 挂既有 integration project（P0 唯一新增 seam）vs mock req/res 测中间件（拒——mock-real-runtime-shape 教训族）。
- 趋势聚合 JS 分桶 vs $queryRaw date() 聚合（30 天量小，选 JS，provider 无关）。
- ADR 不单开（决策 1/6 的理由已进 spec 修正表与决策记录节，spec 即载体，开 ADR 是重复文档）。

### Open questions
- 无。

### 产出索引
spec（15 条修正表 + 28 用户故事 + 四 seam 测试决策）· 父票 #14 · 子票 #15–#24（12 依赖边，抽验全符；frontier = #15 ∥ #18 ∥ #21）· `CONTEXT.md` 新建（5 术语：在线/活动流/活跃趋势/审计记录/可疑 IP）。

---

## [2026-08-25] 前端迁移立项（grill-with-docs → spec）

### Design decisions（一行一条）
- 决策：等价迁移（ADR-0001）。理由：反 scope creep + 验收机械可判（v1 运行态基准）。备选：借机改良（拒，归 phase2）。
- 决策：auth 契约以 v2 为准（双 token：内存 access + httpOnly cookie refresh）。理由：后端 145 测试已定契约。备选：照搬 v1 行为（拒，客户端 hash 是 LS 时代遗产）。
- 决策：services 处置用户否了「import 闭包」一刀切、选逐文件评审；结论迁 2（auth/data）→ 参考 1（api.adapter）→ 退役 11（含 remoteConnection.service 标 phase2 金矿）。
- 决策：heartbeat/online backend +2 端点进本项目 scope。理由：v1 活行为 + session lastActivity 数据基础已在。
- 决策：分页适配取大 pageSize（200）拉全。理由：等价 UI 零改动；分页 UI 归 phase2。
- 决策：路由最小骨架 /login + / + 守卫（Data Mode + loader redirect，研究笔记）；UI 基座照搬自绘；compose 加 frontend 服务（nginx 反代；查证：dev/prod 均 /api 同源，cookie 行为一致）。
- [2026-08-25] 决策：拆票 12 张（T1–T12 → GitHub #2–#13，native issue dependencies 建边 14 条，抽验 blocked_by 计数全符）；frontier = T1（lint+test）∥ T2（backend 2 端点）。票体在 issue，spec 为权威正文，#1 为父票。

### Deviations
- to-spec 模板要求 spec 全文发 issue；实际正文落 `docs/superpowers/specs/`（repo 惯例、版本管理），issue #1 只放摘要+指针，防双份漂移。
- 用户补充验收：Chrome DevTools MCP 浏览器五路径全流程 + console/network 清零（超出模板默认）。

### 事实修正（影响后续计划）
- frontend 骨架「仅骨架」说法过时：client.ts（单飞 refresh）+ queries.ts（24 hooks）已约 80% 就位；工作量重心在组件层/接线/backend 2 端点/工程体系。
- v1 UserManagementModal 真实调用集 = 列表/创建/删除/改自己密码（无编辑他人、无 admin 重置）——初稿 story 12 脑补被自审抓出修正。
- ConnectionCard 有显示/复制明文密码行为 → decrypt-password 端点 UI 消费坐实（v2 等价 = 按需解密）。

### Open questions
- 无（grill 7 问 + 决策点①A + 分页 A 全拍板）；spec 待用户终审。

---

## [2026-08-26] 顺序开工 T1–T3（implement 流程：TDD + 双轴 review + commit）

### Design decisions（一行一条）
- T1：frontend lint+test 体系 = eslint flat（defineConfig 新形态，非 backend 旧式手写）+ vitest jsdom + 手动 afterEach(cleanup)（auto-cleanup 在 globals:false 下失效，研究笔记 §4）。shared 同步补齐（AC 必需）。
- T2：在线数据基础实为 User.lastActiveAt（非 Session，spec 已勘误）；10s 节流/5min 窗口/倒序照 v1；isActive 过滤 = authMiddleware 403 之外的禁用后 5min 过渡期防御。
- T3：样式体系构建化——v1 的 CDN tailwind + Google Fonts 在内网系统不可接受，迁移 Tailwind v4 CSS-first（@theme）+ @fontsource 本地字体 + lucide-react + tw-animate-css；UIComponents 因 toast 依赖前置迁移（T4 复用）。
- T3 微偏离 v1：刪 600ms 假网络延迟（真 API 自带）；input name/autocomplete 的 a11y issue 照 v1 原样留 phase2。
- T3 路由：react-router-dom v7 顶层导出（pnpm 严格模式下 'react-router/dom' 子导出需显式依赖 react-router 包，未声明）；loader 对称守卫（requireAuth/requireUnauth）。
- T4：枚举形态断裂——v1 enum 值即中文文案 vs shared 短码（库存短码），建 constants.ts 显示映射层（PROTOCOL_LABELS）；vpnType 语义变化（v1 登录方式 → v2 协议类型）T5 按 shared 语义另行处理。
- T4 教训①【高危】：分页解构 bug——后端 body 扁平 {success, data[], pagination}，queries 旧代码 api.get（剥壳返 data）+ PaginatedResponse 类型断言 = 类型谎言（tsc 绿的假象），App.test mock 伪造形状掩盖真相。修：api.getRaw 返完整 body；真链路 curl 验形状坐实。**教训：mock 必须按真实运行时形状造，不能用「期待中的形状」**。
- T4 教训②：client 401-refresh 按 /auth/ 前缀一刀切排除误伤 me（token 过期恰恰最需 refresh）→ NO_REFRESH_PATHS 精确端点清单 + App isError 兜底 setAccessToken(null)。
- T4 死代码链清除（v1 从未跑过 lint）：导出/导入整链（Sidebar 无按钮死 prop + App 死 handler）、isLoadingData 死状态；LoadingStates 两处 render 期 Math.random 改 useState 惰性初始化（纯度）。
- T4：pageSize 200→100（后端 MAX_PAGE_SIZE=100 静默截断，spec 决策 3 勘误）；useConnections 补 pageSize 参数。
- 端口转机：防火墙是**段拦截**非白名单（实测 5173/5188/5199/7777/8888 被拦，3000/4173/8080/9000 可听），vite.config 5173→3000，日常 dev 欠账闭环无需用户放行。

#### T5 开工准备（已完成的读源分析，新 session 接力）
- **spec 盲区补录**：v1 ConnectionCard 含整套连接动作系统（RDP 一键直连 rh-rdp:// + 注册表文件生成 + 支持检测、SSH 唤起、开网页、VPN 跳转）——grill 时未读卡片全文致 spec story 漏项，已补 story 8a 归 T6。
- **vpnType 语义映射**：v1（登录方式：网页/客户端/OpenVPN/WireGuard/L2TP）vs v2 VPN_TYPES（协议：SSL_VPN/IPSEC/WIREGUARD/OPENVPN/OTHER）。无存量数据，表单选项直接按 v2 枚举展示（文案自拟贴近 v1 风格），WEB 的 vpnLoginUrl 自动补 URL 逻辑保留（v2 字段在）。
- **快速创建 VPN 流程改造**：v1 靠预生成 id 回填 requiredVpnId → v2 改为 onSave 返回 saved detail 后回填（App 层 handleSaveConnection 需返回 ConnectionDetail）。
- **tags 形态**：v1 数组 vs v2 字符串（Create/Update tags: string|null）——表单内保持数组交互，提交 join(',')，编辑回填 split(',')。
- **getProtocolColor**（v1 utils）：case 文案值改短码，拟挪 constants.ts 与 PROTOCOL_LABELS 同层。
- **T5/T6 卡片分工**：T5 卡片渲染完整结构但操作按钮（连接/复制/眼睛）disabled 占位；T6 接 decrypt-password + 连接动作 + 复制系。ConnectionDetail 无 password 字段（加密不返回）。

#### T5 实施（2026-08-26 夜，issue #6）
- **backend 补 list 字段（读源新发现）**：mapToListItem 运行时丢弃 username/requiredVpnId，而 shared ConnectionListItem 类型已声明 requiredVpnId——类型与运行时不一致的又一实例（同 T4 教训）。补 `username`/`requiredVpnId`/`hasPassword`（hasPassword=encryptedPass!=null，PASS 行占位渲染需要）+ 类型补 `username`/`hasPassword`/`createdAt`（mapToListItem 实际返回但类型漏声明，类型诚实化）。findMany 本就无 select 全字段返回，零查询成本。
- **VPN_TYPE_OPTIONS 顺序**：按 v1 VPN_TYPES 顺序重排（OTHER 客户端第一=默认项，对齐 v1 默认 CLIENT 无 URL 魔法；SSL_VPN 第二）。文案自拟：其他客户端/SSL VPN（网页认证）/OpenVPN/WireGuard/IPsec / L2TP。VPN_TYPE_LABELS 进 constants.ts。
- **onSave 双参契约**：`(data: CreateConnectionRequest, editingId?: string) => Promise<ConnectionDetail>`。editingId 让 App 层统一 create/update 分流；返回 detail 供快速建 VPN 回填 id。v1「编辑 host 时 VPN tab 回填已关联 VPN」的联动保留，vpnEditingId 单独记（该分支提交走 update linkedVpn.id）。
- **编辑密码语义（已知偏离 v1）**：v2 无明文可回填，密码留空 = 不提交 password 字段（提交 null 会误清空——backend updateConnection 对 null/'' 都清密码）。placeholder 编辑态改「留空保持不变」。v1「编辑时删光密码再提交=清空密码」能力暂失（清空需 T6/phase2 交互），记 Deviation。
- **savedVpnName 兜底**：快速建 VPN 后「已关联: xx」行优先用 saved.name（v1 依赖父层 refreshData 刷新 connections 才显示，有时序空窗）。行为等价 + 消除时序依赖。
- **VPN 视图过滤归 T5**（读 v1 App 坐实）：T4 注释「vpn/host 分组与 ConnectionCard 渲染在 T5 接线」——relevantConnections 重构为 {hosts, vpns}（v1 过滤逻辑：项目视图显示全部双分组；全局视图 vpn/all 互斥；搜索补 username 命中）。搜索 tags 从数组 some 改字符串 includes（v2 形态）。
- **Card T6 占位**：复制按钮（HOST/USER/PASS）+ 眼睛 + Via 行跳转 + 主操作按钮全部 disabled（title「T6 开放」）；isCopied/copyTarget/剪贴板逻辑不搬（T6 连同动作系统从 v1 源恢复）；RDP Zap 顶栏按钮/launching/setup 弹窗/菜单 RDP 项归 T6。a11y：菜单按钮补 aria-label「更多操作」。
- **eslint 豁免并入**：ConnectionModal 的 set-state-in-effect 豁免并入 ProjectModal 先例条目（v1 表单回填模式，配置文件级）。
- **测试 15 个新增**：backend 1（list 字段）+ Modal 5 + Card 5 + App 4（渲染/Via/VPN 过滤/新建按钮/删除确认流）。mock 全按 mapToListItem 运行时形状造。
- 真实链路（dev 栈 + Chrome DevTools）：登录→卡片渲染→快速建 VPN（URL 补全+id 回填+已关联）→创建 HOST（tags/Via/中文）→编辑（回填+改名 update）→VPN 视图→删除确认；console 无 error/warn（仅 v1 遗留 a11y issue=T3 已定 phase2）；network 全 2xx（唯一 401 为未登录首访 refresh，T3 预期行为）。

#### T5 双轴 review 修复（Standards 2 硬伤 + Spec 3 等价性缺口）
- **Spec-S1（高）编辑换项目静默假成功**：backend updateConnection 白名单不含 projectId（UpdateConnectionRequest 亦无）——v2 项目=权限边界（projectRole 链），跨项目移动是架构敏感操作，backend 有意不支持。修：编辑态锁定项目下拉（disabled + title「v2 暂不支持移动项目（规划中）」）。**Deviation**：v1 可换项目，v2 编辑不可（phase2 需专门权限设计：目标项目写权校验 + requiredVpnId 跨项目依赖处理）。
- **Spec-S2（中）host 联动编辑 VPN 会清空其 notes**：联动回填来自 ConnectionListItem（无 notes），提交 notes:null 直接入库。修：isLinkedVpnEdit（vpnEditingId≠editingConnection.id）时 notes 空=不提交字段保留原值；直接编辑（detail 回填）空=清空语义不变。vpnLoginUrl 同隐患 → 表单字段删除（SSL_VPN 时由 host 推导，无独立输入路径——顺修 Standards 的 Speculative Generality）。
- **Spec-S3（低）VPN 直编密码提示缺失**：placeholder 条件 editingConnection&&HOST → isEditingExisting（editingConnection || vpnEditingId）。
- **Standards-1 注释语言**：v1 逐字复制带入的 11 处英文注释中文化（Card 10 + Modal 1 + App 1）——等价迁移不豁免注释语言规范。
- **Standards-2 内部代号泄漏 UI**：title「T6 开放」→「即将开放」（5 处）。
- **Standards-3/4 smell 修复**：PROPRIETARY/WEB 收拢 constants（PROPRIETARY_PROTOCOLS/WEB_PROTOCOLS）；PROTOCOL_LABELS.split(' ')[0] 脆弱截取 → 显式 PROTOCOL_SHORT_LABELS 表（3 处）。Repeated Switches（协议分叉 4 处）review 建议留 T6 合并（届时接动作系统一并收敛）。
- 修复后质量门：lint 0 / tsc 0 / **test 275**（+1 联动编辑用例）；浏览器复验编辑态锁项目 + 「即将开放」title 生效 + console 清零。

### Deviations / 隐藏债修复（T1-T3 顺带）
- T1：frontend tsconfig 缺 noEmit（tsc 向 src 误 emit .js，骨架从未跑过 build 未暴露）；shared lint script 从未装 eslint 依赖；仓库根误落 numbers.txt（相对路径重定向）。
- T2：真实链路验证采用 dev 栈 curl（无 jq 环境 → node 一行解析 JSON）。
- T3：UIComponents 豁免 react-refresh/only-export-components（聚合文件）与 set-state-in-effect（v1 动画时序）。

### 环境发现（影响后续票）
- **git bash 下 curl -d 中文必坏**（T5 实证）：Windows 终端 codepage GBK，curl.exe 把 argv 转 GBK 字节发 body，backend 按 UTF-8 解析 → 中文入库即 U+FFFD（T5 验证项目乱码案例，API 码点坐实后改名修复）。**中文造数据一律走 node fetch**（进程传参 UTF-16 → node 内部 UTF-8 无损，T5 实证可用）或浏览器。
- **防火墙按端口放行**：3001 通（backend 时代放行），5173/5199/7777 全 EACCES → **日常 `pnpm dev`（vite 5173）会崩，需用户放行**（欠账）；T3 浏览器验证用 vite --port 3001 绕过，但 proxy target 也 3001 会自环（/api 打回 vite 自己）→ 全栈浏览器验证（T11）前必须解决双端口。
- Chrome DevTools MCP：首次 snapshot 可能抓在 bootstrap await 点（显示旧 innerHTML），重拍即真实状态。

### Open questions
- 端口放行方案待用户拍板（5173 或指定段）。
- GitHub 网络欠账：close issue #2/#3 + 限流核实评论 + push（TUN 代理恢复后）。

---

## [2026-08-27] T6 连接动作系统（issue #7，story 8a）

### Design decisions（一行一条）
- **T5 占位全解除**：复制系（HOST/USER/PASS）+ 密码眼睛 + Via 跳转 + 主操作按钮。密码无本地明文（v2 契约），眼睛/复制时 `useDecryptPassword(id)` 按需解密；已解密（showPassword 态）复制复用缓存不重复请求。
- **协议分叉合并**（T5 review 遗留）：constants.ts 新增 `PROTOCOL_ACTION_META`（actionLabel/neutralAction/color 三元组，`Record<Protocol, …>` 全枚举显式），getActionLabel/主按钮样式/ExternalLink 显示条件/getProtocolColor 全部表驱动；`neutralAction` 表化 v1 的 `isProprietary || VPN` 中性底色判断。Modal 的 HOST_PROTOCOLS 不动（表单清单顺序/文案是 UI 数据非逻辑分叉）。
- **v1→v2 映射**（沿用 T5 定型）：`VpnType.WEB` ↔ `vpnType==='SSL_VPN'`；跳转 URL v1 `vpnLoginUrl||host` → v2 恒 host（ConnectionListItem 无 vpnLoginUrl，SSL_VPN 语义 host 即登录 URL）；https 前缀补全保留。
- **RDP utils 等价迁移**：src/utils.ts 四函数 + `RDP_CONFIG_KEY='rh_rdp_configured'`（key 逐字照 v1，升级用户配置保留）；downloadRdpFile 参数 `Pick<ConnectionListItem,'name'|'host'|'port'|'username'>`。
- **isRdpReady 惰性初始化**（`useState(() => isRdpConfigured())`）替代 v1 的 effect 内 setState：行为等价（localStorage 值 mount 前后不变）且消除 react-hooks/set-state-in-effect lint 错——不新增豁免先例。
- **VNC 无动作**：v1 handleConnect 无 VNC case（文案「连接」点击无反应）——等价保留，表内显式注释。

### Deviations
- v1 setup Modal 底部按钮文案「暂不配置，仅下载 .rdp 文件」实际行为仅关闭弹窗（文案与行为不符）——照 v1 运行态迁移，文案怪癖归 phase2。
- v1 getActionLabel 的 RDP isDetecting 分支（'正在呼叫...'）是死代码（按钮渲染层 isDetecting 时走独立分支显示'呼叫中...'）——迁移时未保留死分支。
- 解密失败 toast（'解密失败，无法获取密码明文'）为 v2 新增路径（v1 无网络失败可能），属 spec story 16 API 错误中文提示的落点。

### 测试与环境发现
- **userEvent 对 opacity-0 hover 才显示的按钮 hit-testing 不稳定**（点击静默无 handler 调用，无报错）：复制系按钮用 `fireEvent.click` 直派（T6 实证；最小重现证明点击机制本身正常）。
- **Modal 退出动画 × fake timers**：UIComponents Modal 关闭后 300ms 才卸载 DOM（v1 等价动画），断言「弹窗消失」需两段推进：先 500ms 收起（act flush 让 Modal 注册退出 timer）再 350ms 卸载——一次 advanceTimersByTimeAsync(900) 不够（React scheduler 走 MessageChannel 非 fake timer，单次推进内来不及注册新 timer）。mock-real-runtime-shape 的又一实例。
- **程序化 click 无 user activation**：Chrome 拒绝协议启动（console error "user gesture is required"）→ 无 blur → launching Modal 走 5s 超时；CDP 真实输入事件则 blur 即收起。浏览器验证需区分伪影。
- jsdom 对 `window.location.href='ssh://…'` 与 rh-rdp:// `<a>.click()` 打 not-implemented console 错——测试 spy 压制；dev 栈 3000/3001 存活时 vite HMR 即时生效（T6 全部改动未重启栈）。
- App.test 的 queries mock 需补 `useDecryptPassword`（Card 渲染期调用，vi.mock 缺导出直接报错）。
- 新增 11 测试（Card 10：翻转占位/眼睛/复制系/密码复制/分派/Via/RDP×4；utils 1），质量门 lint 0 / tsc 0 / **test 286**（37+37+212）。

### 双轴 review 修复（2026-08-27 夜）
- **【硬·双轴交叉】reg 文件丢 cmd 命令两侧转义引号**：v1 模板 `C \\"set…!url!\\""`（reg 值含 `\"` 转义引号）被我迁成裸串——字节级非等价，导入后处理器命令行为改变。修：逐字恢复，`diff` 两源码行 IDENTICAL 坐实。**教训：模板字符串迁移不能信「看过去一样」，转义层级（JSON→TS 源码→reg 文本）三层解码极易漏一层。**
- **【Spec】主按钮 disabled 样式缩水**：重写 className 丢 `disabled:opacity-60`（v1 有），补回。
- **【Spec】解密缓存复用**：fetchPlainText 缓存 plainPassword，显/隐/复制多动作只请求一次（浏览器复验 3 动作 1 请求）；卡片以 key=connection.id 挂载，缓存不跨连接。
- **【Standards 采纳】SSL_VPN 开页逻辑抽 openVpnPortal**（handleConnect/handleVpnConnect 两处重复）。
- **不采纳（判断级）**：RDP JSX 条件 4 处聚合进 meta（`protocol==='RDP'` 已是最直白表达，加布尔位过度设计）；PROPRIETARY_PROTOCOLS 从 meta 派生（与 neutralAction 不同义，VPN 交集造成脆弱耦合，双源保留）；copyTarget 魔法串（v1 逐字继承，phase2）。
- 修复后质量门：lint 0 / tsc 0 / test 286 全绿；浏览器复验缓存复用 + 复制 toast 通过。

### Open questions
- ~~gh/git 网络中断~~ ✅ TUN 恢复后已补完：push 双分支（8b89b46..61ebcd6）+ issue #7 关票（Closes #7 随 main push 自动触发，证据评论补发）+ CI 全绿（33045219826 ok；交接遗留的 255e929/8b89b46 两跑亦 ok）。

---

## [2026-08-27] T7 用户管理（issue #8，story 12）

> 交接文档勘误：交接写「T7=归组浏览(#8/story 11)」——实际 #8 是用户管理（story 12）；「归组过滤」在 #7 票面内且 T5 已做掉（relevantConnections 双分组）。gh issue list 核实。

### Design decisions（一行一条）
- **入口与挂载**：v2 Sidebar footer 头像按钮 T4 已迁（onClick=onOpenUserModal），App 层当时是占位 toast——本票换成 isUserModalOpen state + 真实挂载（挂载顺序照 v1：ProjectModal → ConnectionModal → UserManagementModal）。
- **v1 假重置按钮逐字保留**：toast('info','重置密码','请通知该员工：密码已重置为 "123456"') 不发任何请求（v1 无重置 API，文案怪癖归 phase2）；重置/删除按钮仅他人行渲染（u.id!==currentUser.id，v1 同）。
- **createUser 的 v2 端点**：backend 无 POST /users，admin 建用户走 POST /auth/register（仅 admin、role 默认 user）——queries.ts 新增 useCreateUser（RegisterRequest + invalidate ['users']），组件传 role:'user' 对齐 v1 固定 UserRole.USER。
- **useUsers 补 pageSize=100 + enabled**：spec 决策 3 一次拉全（同 useConnections 先例）；第二参 enabled 供弹窗按需加载（isOpen && admin），enabled false→true（staleTime 0）每次打开自动重取，等价 v1「每次 open 都 loadUsers」。
- **错误提示动态化**：errMsg() 提取 ApiErrorResponse.error.message（App 现有惯例是固定文案，但 v1 此组件是 err.message 动态——等价优先），fallback 固定中文。
- **lastActiveAt 显示**：v2 string|null，null →「从未」（v1 number 无 null 态，数据形态适配点，同 savedVpnName 先例）。
- **UserRole 判断**：v1 enum 'ADMIN' → v2 字面 'admin'（shared UserRole 小写 union）；显示仍 role.toUpperCase()（'ADMIN'/'USER' 等价）。

### Deviations
- **【契约修复】旧密码错误 AUTH_001/401 → AUTH_006/400「旧密码错误」**（backend）：浏览器验证暴露——client.ts 对 401 一律 refresh+重放，旧密码错误的业务 401 二次重放后误判会话失效强制登出跳 /login。change-password 端点本票首次有 UI 消费，零破坏窗口内修契约（业务校验失败 ≠ 认证失败，400 语义正确 + v1「旧密码错误」文案等价）。前端零改动（400 不入 refresh 分支，errMsg 直接显示）。
- 改密三输入补 aria-label（当前密码/新密码/确认新密码）——T5 a11y 先例（「更多操作」），v1 无。
- 列表排序 v2 按 updatedAt desc（backend listUsers），v1 是 localStorage 数组顺序——非 v1 显式行为契约，接受。

### 测试与环境发现
- 新增 9 测试（Modal 8：渲染双 tab/非 admin 无 tab/列表渲染含「从未」/创建契约/删除确认流/假重置不改状态/改密不一致/改密成功；App 1：footer 按钮→弹窗打开）。质量门 lint 0 / tsc 0 / **test 295**（frontend 46 + shared 37 + backend 212，T6 基线 286+9）。
- **MCP evaluate 的 textContent 与 a11y 树大小写差异**：Sidebar footer 按钮显示 'ADMIN' 是 CSS text-transform:uppercase 的渲染效果，textContent 是原始 'admin'——按 textContent 匹配按钮时勿信 a11y 树大小写（本次匹配 'ADMIN' 找不到按钮）。
- **CDP click uid 漂移再现**：确认弹窗「取消」按钮 CDP click 返回 success 但未生效，evaluate 程序化 click 稳定（T6 知识第二实例）。
- toast 4s 存续期常在 MCP 调用间隔内错过——wait_for 抓不到不代表没弹；用 evaluate 点击+300ms 后读 DOM 验证 toast 文本。
- 浏览器全链路验证：admin 弹窗结构/改密错误（不登出）/改密成功（新密码 API 登录验证后改回）/创建 wangwu 中文昵称/假重置 toast/删除确认+取消双路径/王五登录无人员管理 tab + 权限边界（无项目无连接）/console 0 错误 + network 全 2xx（唯一 401 未登录首访 refresh，T3 预期）。

### 双轴 review 修复（两 sub-agent 并行）
- **Standards 无硬违规**，4 judgement call：采纳 2——①双导出（named+default）偏离 default-only 范式，删 named export；②errMsg 兜底语义倒挂（instanceof Error 直透英文 message 上 toast），反转为 ApiErrorResponse.error.message 优先、其余一律中文 fallback。不采纳 2——头像首字母三处重复（reviewer 自评留待第四处）；pageSize=100 不入 queryKey（与 useConnections 先例同款，一致性优先，出现可变 pageSize 需求时一并改）。
- **Spec 等价迁移成立**（JSX/文案/表单/假重置/admin 门控逐字对照通过；AUTH_006 修复认可「更贴 v1 行为」）。Finding：pageSize=100 vs v1 无上限——spec 决策 3 既定权衡（同 projects/connections），**backlog：超 100 用户静默截断**（分页 UI 归 phase2 时一并解）。
- 修复后质量门：lint 0 / tsc 0 / frontend 46 全绿（errMsg 对 ApiErrorResponse 取值不变，浏览器不重走）。

### Open questions
- 无

---

## [2026-08-28] T8 在线状态（issue #9，story 13）

### Design decisions（一行一条）
- **手动循环 hook 逐字等价 v1**：`useOnlineStatus`（src/hooks/ 首文件）= useState + 立即执行 + setInterval(5000) + clearInterval，每轮**串行** heartbeat→online→setState。不走 TanStack refetchInterval——首轮 heartbeat/online 并发会导致首帧丢自己（v1 严格 heartbeat 先行），可观察差异不做。
- **queries.ts 不加 hooks**：heartbeat 是发信号（无 invalidation 需求）、online 由循环内串行拉取（顺序契约所在），经 TanStack 反而引入顺序不定性。hook 直用 api client。
- **失败静默 try/catch**：心跳失败跳过本轮（v1「本轮无更新」等价；下一轮自动恢复）+ 消化错误避免 unhandled rejection 污染 console。
- **`data.users ?? []` 契约防御**：backend 契约破坏时兜底空数组，防 `undefined.slice` 白屏（v1 运行态恒数组，兜底更贴 v1）。
- **限流白名单（spec Further Notes 落实）**：generalLimiter 200/min 按 IP 计，NAT 同出口 IP 约 8 人即触 429 → 心跳静默断写 → 5min 后全员误判离线。skip 白名单加 heartbeat/online（authMiddleware 保护 + 客户端 5s 固定节奏，无滥用敞口）。

### Deviations
- **backend server.ts 修改**（票面是前端接线）：spec Further Notes 明文「实施时核实限流白名单」，核实出 NAT 风险票内修（同 T7 AUTH_006 先例）。
- **顺修预存在 bug**：原 `req.path === '/api/v1/health'` 在 `app.use('/api/v1/')` 挂载点内恒 false（express 挂载剥前缀，req.path='/health'）——health skip 从未生效过，白名单改相对路径数组一并修正。实证：白名单 250+230 次零 429；非白名单 /projects 210 次 199×401+11×429（保护仍在）。
- try/catch 静默吞错是 v2 网络层必要适配（v1 localStorage 无失败路径），非 1:1——review 双轴均认可。

### 测试与环境发现
- **unhandledRejection vitest 不报**：无 try/catch 时 rejection 实际发生（process.on('unhandledRejection') 抓到 Error: network）但 vitest 全绿——静默契约需显式监听断言（RED 实证驱动实现，非臆测）。
- **「N 人在线」横跨 span+文本节点**：getByText 精确匹配不到，需容器 textContent 函数匹配（classList 锚定徽章 div）。
- **用例间 mock 计数残留**：beforeEach 必须 vi.clearAllMocks()（首跑 3≠2 的根因是上一用例调用残留非定时器泄漏）。
- **dev 栈冷启动**：`pnpm dev` 的 backend 崩——tsx watch 不加载 .env（DATABASE_URL 缺失 fail-fast）。冷启动须 `npx tsx watch --env-file=.env src/server.ts`（backend 目录）；上会话栈是存活态沿用，冷启动方式此前无记录。
- **TaskStop 杀不干净 concurrently 子进程**：vite 遗孤占 3000 → 新 vite fallback 错位 3001（IPv6 ::1 与 backend IPv4 可共存不冲突报错，更隐蔽）。需按 PID 清遗孤再起。
- 测试 +7：hook 6（挂载首轮+串行顺序/5s 周期/unmount 停/失败静默+无 unhandled/掉线收缩/契约防御）+ App 1（头像堆叠+计数徽章）。质量门 lint 0 / tsc 0 / **test 302**（37+53+212）。
- 浏览器双 tab 真链路：双用户头像+「2 人在线」双端一致（倒序=最近活跃在前）、heartbeat→online 串行成对、退登后零心跳、console 0 错误；UI 创建 testuser 顺带回归 T7 全流程。

### 双轴 review 修复（两 sub-agent 并行）
- **Standards**：`// Initial fetch` 英文注释中文化（T5 先例：等价迁移不豁免注释语言规范）；App.test 三 describe 的 beforeEach 完全相同 → 提升文件顶层。classList 匹配耦合不采纳（横跨节点文本无更优方案）。
- **Spec**：【真发现】NAT 同 IP 限流风险（上述白名单修复）；补掉线收缩用例 + 契约防御用例；`?.` 存量写法（T4 改动非本票）与 try/catch 静默（已记 Deviation）不另行处理。
- 修复后质量门：lint 0 / tsc 0（frontend+backend）/ test 302 全绿；限流白名单 node 连打实证；浏览器回归（5 对串行心跳 + console 清零）。

### Open questions
- 无

---

## [2026-08-28] T9 CI frontend job（issue #10）

### Design decisions（一行一条）
- **job 更名 `test` → `backend`**：票面明言「与既有 backend job 并列守卫」（既有 job 实质就是 backend 链，名实不符）；无 branch protection/required checks 引用 job 名，改名零风险。备选：保留 `test` 名新增 `frontend`（拒——名字与内容不符留歧义）。
- **frontend job 步骤**：install → shared build → lint / `exec tsc --noEmit` / test。shared build 前置是编排关键（frontend 类型 import 自 `@remotehub/shared` dist，全新环境无 build 必挂 tsc——T1 本地一直有 dist 残留掩盖此依赖）。tsc 用 `exec` 形式对齐 backend job（frontend package.json 无独立 tsc script）。
- **frontend 不需要 prisma generate**：无 prisma 依赖（ci-prisma-generate-required 适用范围 = 含 prisma 的包）。
- 本地预跑用与 CI 同款 `--filter` 命令形态（lint 0 / tsc 0 / test 53 绿）再 push——命令形态本身就是验证对象。

### 结果与遗留
- run 33142606903 backend: success ∥ frontend: success 全绿；#10 自动关票 + 证据评论补发。
- **phase2 维护项**：run annotation「Node.js 20 is deprecated」（actions v4 被强制跑 Node 24）——升 checkout/setup-node/action-setup v5 归 phase2，不影响守卫语义。
- 网络抖动插曲：会话开局 TUN 断（api/git 双 EOF），恢复后开工；中途又抖一次，sleep 重试即过。

### Open questions
- 无

---

## [2026-08-28] T10 compose frontend 服务（issue #11，story 18/决策 14）

### Design decisions（一行一条）
- **结构替换而非并存**：票面/spec 决策 14 定 nginx:alpine 常驻服务 → `frontend-init`（构建容器拷 dist 进 volume）+ `caddy`（TLS 反代）整体退役，`docker/caddy/` 删除（git 可恢复）。caddy 的 gzip/安全头等价物收进 nginx.conf；HSTS 属 https 语义纯 http 不加、X-XSS-Protection 已废弃不搬。
- **frontend Dockerfile 多阶段**：node:20-alpine builder（阿里源 + shared build 前置，同 CI/旧 frontend-init 先例）→ nginx:alpine（dist + nginx.conf），镜像 94.7MB。
- **nginx.conf 按研究笔记 §6 标准写法**：try_files SPA fallback + /api 反代四 proxy_set_header；/assets/ 哈希资源长缓存。
- **healthcheck 用 127.0.0.1**：容器内 localhost 解析 ::1 而 nginx 默认仅监听 IPv4 → localhost 探测恒 refused（实测 FailingStreak 20），外部 IPv4 反而正常——很隐蔽。
- **nginx 层不加安全头**：helmet 已全套下发，双层 add 拼接重复头（实测 `x-frame-options: SAMEORIGIN, DENY`，Chrome 对重复值整头丢弃）。

### 顺带修复【高危 bug，T3 起潜伏】
- **整页刷新丢会话**（`31f689e`）：compose 首验 reload 被踢 /login → 双栈复现定位为通用 bug。根因（读 react-router 7 源码坐实）：`createBrowserRouter` 创建即 `.initialize()` **同步执行初始 loader**——main.tsx 顶层创建 router 时 token 尚未恢复（bootstrap 的 refresh 还没跑），守卫判 NULL → redirect；之后 refresh 完成也救不回。修复 = router 创建移入 bootstrap 的 await refresh 之后。T3–T8 未暴露：登录是 in-page 导航（token 已在内存），从未整页 reload；spec story 2「刷新保持登录」漏测至今。**教训：入口胶水层（main.tsx）零测试覆盖 + 从未测过整页 reload 的行为组合 = 最深潜伏区。**
- 排查方法沉淀：五层探针递进（网络详情→bootstrap 时间戳→loader 时间戳→模块实例 ID→框架源码），`requireUnauth @183ms` 早于 `bootstrap start @184ms` 的时间戳铁证定位「创建即跑」。

### 测试与环境发现
- **双栈 localhost cookie 串扰**：cookie 不分端口，dev（3000）与 compose（8080）共享 jar——在 dev 登录/refresh 会把 compose 的 refresh cookie 轮换成 dev 签发版本（对 compose backend 401）。跨栈验证前必须目标栈重登录；此串扰是「compose reload 踢 /login」的第一干扰项（先排除串扰才看到真 bug）。
- **backend 容器重建 = 旧 refresh cookie 全失效**（疑 JWT secret 非持久，未深究——记观察）。部署连续性 phase2 评估。
- **corepack/TUN build 失败**：COPY 层缓存被源码改动打破后，RUN corepack 需重新下载 pnpm——TUN 断时容器内 registry.npmjs.org TLS 失败。等 TUN 窗口重试即过（本机 npmmirror 反而不通，方向与直觉相反）。
- **compose 栈起服务要 build 全体**：backend 镜像 6 天前不含 T2 端点 → heartbeat 404 刷屏（前端其余功能全正常，T8 静默吞错掩盖了 404）。compose up --build 或显式 build backend 是「栈=当前 HEAD」的前提。
- compose 栈实测全过：双容器 healthy；SPA fallback/登录/reload 保持/CRUD（中文项目+连接卡片）/心跳串行对（200→200/304）/「1 人在线」；network 全 2xx/304；console 仅 v1 遗留 a11y issue。CI run 33145890266 全绿，#11 关票 + 证据评论。

### phase2 改进项（本票不做的）
- index.html 无显式 no-cache 头（浏览器启发式缓存可能延迟拿到新版本入口）。
- nginx `proxy_pass http://backend:3001` 直连服务名：DNS 仅启动时解析，backend 容器重建换 IP 需 restart frontend 或 resolver + variable 方案。
- **Deviation 说明**：v1 无 compose/nginx 部署形态（vite dev 即全部），本票是 v2 收尾 spec §部署 形态的补全，无 1:1 等价对象；8080 端口选择是防火墙可听清单（3000/4173/8080/9000）内的实证约束。

### Open questions
- 无

---

## [2026-08-28] T11 浏览器级总验收（issue #12，五路径）

### 执行结论：五路径全过，零阻塞项，纯验证票无代码改动
- 路径一 登录：错误密码 401 直报错无 refresh 重放（T4 修复回归）/ 登录进工作台 / **整页 reload 保持会话（T10 高危 bug 回归通过）** / 登出回 /login。
- 路径二 项目：创建（自动选中）→ 三点菜单改名（侧栏+主区同步）→ 删除确认弹窗 → 主区回退全局视图。专用「T11 删除测试」项目走完即删。
- 路径三 连接：HOST 创建（RDP/tags/中文）→ SSL_VPN 创建（`vpn.t11.test` 自动补全 `https://` 前缀，卡片显示坐实）→ 编辑回填+改名 → 复制用户名 toast → 密码眼睛显/隐 → **解密缓存复用：全程 4 次显/隐/复制动作仅 1 次 decrypt-password 请求（network 铁证）** → 删除确认取消+确认双路径。
- 路径四 用户：双 tab Modal / 列表「从未」空态 / 创建 zhaoliu / **假重置 toast 逐字等价 v1** / 改密错误旧密码 AUTH_006 不登出 / 改密成功+改回 / 删除确认。
- 路径五 在线：isolatedContext 隔离 tab 登录 t11user → 双头像堆叠+「2 人在线」双端一致（倒序=最近活跃在前）/ user 角色无人员管理 tab / heartbeat→online 严格成对串行（network 全程） / 退登零心跳 / 收缩=5min 窗口语义（设计行为，v1 等价，不干等）。

### Design decisions / 记账（全部非阻塞）
- **改密成功后强制登出是 v2 安全契约非 bug**：`authService.ts:197` 事务内 `session.deleteMany({userId})` 有意撤销全部 session → 改密 200 后下一次 heartbeat/refresh 双 401 → 前端正确踢 /login。与 v1「改密后留页」有可感知差异（v2 auth 契约为准的立项决策）。phase2 打磨项：toast 可加「请重新登录」预告。
- favicon.ico 404（v1 等价，v1/v2 均无 public 目录，已查证）→ phase2 加 `public/favicon.ico` 即可清零。
- console 全部 error 均为浏览器对 4xx 资源的自动日志（refresh 401 首访/改密撤销/登录错密/register 409 重复用户名），**零 JS 运行时错误**；a11y issue 为 v1 遗留（T3 已定 phase2）。
- register 409 = USER_001「用户名已存在」中文文案，前端 errMsg 动态显示——正确业务语义（实测时间线：首次 register 实际 201 成功，第二次重复提交 409，验证时序误判曾遮蔽首次成功）。

### MCP 浏览器验证方法论沉淀（本会话实证，附属于 mcp-dom-match-pitfalls）
- **toast 验证必须单脚本内 click+轮询**：跨 MCP 工具往返普遍 > toast 4s 存续期，「点击→下个工具查 toast」恒 miss，勿据此误判功能缺失。
- **icon+aria-label 按钮 textContent 为空**：a11y 树显示名（snapshot 可见）≠ DOM 文本。querySelector 按文本过滤恒 miss，须按 aria-label/title 属性匹配。
- **双用户双 tab 必须 isolatedContext**：同 profile 共享 cookie jar，第二 tab 复用第一用户会话；`new_page(isolatedContext: 'name')` 才能隔离登录第二用户。
- React 受控输入程序化赋值后立即读取可能读到旧值（stat/批处理时序），逐步 setV+100ms 间隔稳定。

### Open questions
- 怪文件 `C：ProjectsRemoteHubbackend.env.example` 清理待用户拍板（已挂顶部 OQ 清单）。

---


### 验证结果（全部实测）
- **Step 3 build** ✅ 镜像 595MB（历经 3 修复，见下）
- **Step 4 native（D7 终验）** ✅ adapter 实例化 → `better-sqlite3 native OK`（musl + libstdc++ base 自带坐实；且镜像是 **gyp 源码编译产物**——`prebuild-install socket hang up` → build tools fallback 实战触发，Plan A 预判坐实）
- **Step 5 compose 起栈** ✅ 日志逐项：`SQLite WAL 已启用` / `Seeded admin user` / `Session cleaner scheduled` / `Server running on port 3001`（Task 6 启动序列吻合）+ 容器 `Up (healthy)` + health `{"status":"ok"}`
- **P0 唯一 BLOCKER 清零**，v2 收尾部署链全通。

### Task 8 纸面 Dockerfile 首跑暴露的 3 个修复
1. **apk 换阿里源**：`sed -i 's/dl-cdn.alpinelinux.org/mirrors.aliyun.com/g' /etc/apk/repositories`——官方 CDN 11/29 包用 793s，阿里源 20.7s（38 倍）。
2. **builder 加 `prisma generate`**（install 后、shared build 前）：CI 同款教训**第二实例**（[[ci-prisma-generate-required]]——不止 CI，**任何全新 install 环境都缺 `.prisma/client`**，tsc 必挂 TS7006/TS2339）。
3. **pnpm v10 `deploy --legacy` + `prisma` 移入 dependencies**：v10 deploy 默认要求 `inject-workspace-packages=true`（`ERR_PNPM_DEPLOY_NONINJECTED_WORKSPACE`）；且 `--prod deploy` 不含 devDeps，而 CMD `npx prisma migrate deploy` 运行时需要 CLI → 移 prod deps（语义正确：migrate deploy 是运行时职责）。

### Plan 勘误（Step 4 验证命令）
- plan 字面 `require('better-sqlite3')` 在 pnpm 严格模式下**必失败**：它是 `@prisma/adapter-better-sqlite3` 的传递依赖，不提升到顶层 node_modules（.pnpm 隔离）。修正为 adapter 实例化验证（真触发 native .node 加载 + libstdc++ 链路）。

### 环境适配（本机，不进库）
- `~/.docker/daemon.json` 加 `registry-mirrors: [docker.m.daocloud.io, docker.1ms.run]`（Docker Hub 直连被拒）；DNS 间歇抖动重试即过。
- 根目录 `.env`（从 packages/backend/.env 拷贝，compose `env_file` 需要；`DATABASE_URL` 被 compose override `file:/data/prod.db`；gitignore 已排）。
- Docker Desktop 装在 `AppData\Local\Programs\DockerDesktop`（非 Program Files），daemon 崩过一次重启即恢复。

---

## [2026-08-31] T12 收官：删除 RemoteHub/ + 关闭前端迁移悬空声明（issue #13）

### Design decisions（一行一条）
- 决策：确认门先行——用户会话确认后 issue #13 评论留证（issuecomment-5474444672）才动手删除。理由：票面 AC + 红线双重要求（破坏性操作显式确认）。
- 决策：双 commit 拆分——删除单独 commit（`862a3f5`，Closes #13），文档收尾单独 docs commit。理由：票面「单独 commit」+ 11 票惯例（feat/chore 与 docs 分离）。
- 决策：删除后质量门实测而非推演——RemoteHub/ 不在 pnpm workspace（只认 `packages/*`），预期零回归，仍按票面 AC 跑全量：build ✅（vite `✓ built in 10.48s`）/ lint ✅（3 包 0 错误）/ test ✅（37+212+53=**302**，与 T11 基线分毫不差）。

### Deviations
- 文档收尾超票面字面两处（同表一致性，避免误导）：v2-master 文档清单补 `2026-08-25-frontend-migration.md` 条目（导航入口缺这条）+ followup-design 行状态同步为「Plan A/B/C 已实施」（原「待转 writing-plans」过时）。

### Tradeoffs
- lint 首跑 `Command "eslint" not found`：rtk hook 改写层假故障，`rtk proxy pnpm lint` 原始输出 3 包全 Done 坐实，非真实回归。不为此改环境（单次干扰，proxy 验证即够）。
- 备选：v2-master 状态表保持 2026-07-17 快照不动（拒：半新半旧比整体刷新更误导）。

### Open questions
- `RemoteHub/.env.local` → ✅ 用户拍板保留（未跟踪，根 `.gitignore:4` 覆盖，status 无显示）。分支收官：feat/v2-refactor 已删（本地+远端，全部历史在 main），phase2 届时新开分支。

---

## [2026-08-31] JWT secret 持久性查证（backlog「开工前查证」首项，结论：非 bug）

### 结论与证据链（静态三证 + 动态一锤定音）
- **非 bug**。refresh token 非 JWT：`authService.ts:34` 随机 token，DB 存 `tokenHash`，校验走 session 表（`:143-144`）——refresh 链路不经过 JWT_SECRET（secret 只签短命 access token，失效由 refresh 换新，设计内）。
- JWT_SECRET 无随机 fallback（`env.ts:11` requireEnv fail-fast，缺了容器崩而非静默换）；两处 .env 值 hash 一致（`4d30a750…`，比对用 md5 不回显明文）。
- DB 持久：`docker-compose.yml:28-29` named volume `sqlite-data:/data`。
- 动态 loop（red-capable）：登录拿**未消费** refreshToken（避开轮换语义干扰）→ `--force-recreate` backend → health 200 → refresh **200** 换出新 accessToken。对照组（不重建）login→refresh 200 先行验证链路。

### Design decisions
- loop 单次消费设计：refresh 是轮换语义（成功即撤销旧 token），「重建前先 refresh 验证再重建后 refresh」会把轮换失效误判为重建失效——必须用未消费的新登录 token 判定。
- T10 观察归因（推断级）：双栈 cookie 串扰伪影（notes T10 相邻行即串扰记录——dev 栈 refresh 把 compose cookie 轮换成 dev 版后对 compose 401），非 secret/持久性问题。

### Deviations / Open questions
- 无。compose 栈已 `down`（volume 保留），TEMP 验证脚本与 cookie 文件已删。

---

## [2026-08-31] phase2 backlog 收编（T12 收官后审计，用户拍板方案 a）

### Design decisions（一行一条）
- 决策：独立 backlog 文档 `docs/superpowers/specs/phase2-backlog.md`。理由：single-context 域文档惯例 + phase2 开工有权威入口。备选：gh issue 收编（拒，清单型内容文件比 issue 流耐久）/ 接受 notes 载体（拒，编年体散文 phase2 开工时不进视野）。
- 审计结论（三源核对：notes 各票 section / spec Out of Scope / issue 评论零增量）：4 粗类已被 spec Out of Scope 承接；**13 细项此前仅存 notes 散文，全部收编**。JWT secret 疑点（T10 未深究观察）单列「开工前查证」——唯一可能是 bug 而非改进的悬置项。
- 文档定位：导航型（粗类指向 spec/phase2 design 不重复）；归类是建议非承诺，phase2 立项时按实际模块边界重归并；处置纪律=完成划一项注 commit、新悬置入此不再散落 notes。

### Deviations
- 无。

### Open questions
- 无。

---

## [2026-07-21] V2 推送远端 + CI 验证闭环

### Design decisions
- **force-push feat/v2-refactor → main**：远端 main（4 commits 旧前端）与 feat/v2-refactor（72 commits V2）`entirely different commit histories`，GitHub PR 表单不出现。核验 V2 的 `RemoteHub/` 子目录（53 文件）是远端 main 前端（24 文件）的**超集演进版**（ConnectionCard diff 1 行、App.tsx 22 行、auth.service.ts 137 行 V2 更全含 heartbeat）→ 零损失覆盖 main（`0777aad → a60119f → eaa69b7`，`--force-with-lease`，TUN 代理绕 GFW 阻断）。
- **不走 merge --allow-unrelated-histories**：会把远端 24 个扁平前端文件塞进 monorepo 根目录，污染结构。force-push 最干净，且 `push: main` 直接触发 CI（无需 PR，绕过 PR 表单缺失）。

### CI 验证结果（Plan B Step5 闭环 ✅）
- **首跑**（run 29811728180 @ a60119f）tsc step **27 错全红** → 诊断 prisma generate 遗漏（详见下 section）→ 修复 `eaa69b7`。
- **重跑**（run 29813066646 @ eaa69b7）**11 步全 success**：prisma generate ✅ / tsc ✅（27 错清零）/ backend test **204 全过**（unit 200 + integration 4，15 files）。Plan A/B/C 首次真实 CI 验证（ubuntu + 全新 install）。
- **本地实测**：lint 0 / tsc exit 0 / test **204 passed**。handoff 写的 200（unit 196）是 a60119f「补测试」前的旧数，现 204。

### 待办闭环状态
- ✅ **Plan B Step5**（push 触发 CI 验证）：本 session 完成。
- ✅ **D7**（musl/libstdc++）：早前查证反转闭环（node:20-alpine 自带，OQ 清单已 [x]）。
- ⏳ **Plan A Task8**（docker build 验证）：唯一遗留 BLOCKER，本环境 `docker: command not found`，需 Docker 环境实测。

### 优先级清单核验（P0–P3，同日 evidence 坐实）
- **P0**：docker build 唯一遗留 BLOCKER（~~Plan B Step5 push CI~~ ✅ 本 session 闭环，run 29813066646 全绿）。
- **P1 OpenSpec 治理债**（3 项坐实）：`openspec/changes/integrate-backend-api`（tasks **49[x]/24[ ]**，已取代但**未 archive**）/ `openspec/TEMPORARY_OPERATIONS.md`（残留）/ `openspec/changes/integrate-backend-api/proposal.updated.md`（废弃副本）。
- **P1 废弃代码**（数字厘清，git tracked 技术债）：`backend/` v1 TypeORM **118 源码文件**（106 .ts / 57 TypeORM / 7 文件含 TODO，**git tracked 非 ignored**）/ `RemoteHub/` v1 前端 **53 tracked**（find 含 node_modules 的 7457 是虚高）。删除前提：RemoteHub/ 待前端迁移完成、backend/ 待 phase2 移植参考完。
- **P2/P3**：准确（前端迁移 spec §5 悬空是 phase2 §19 硬前置 / phase2 被 v2 收尾硬阻塞）。

---

## [2026-07-21] CI prisma generate 遗漏修复（Plan B 实施后首次 CI 暴露）

### 触发
force-push feat/v2-refactor → main 触发首次 CI（run 29811728180），tsc 步骤（step 9）27 错全红，test（step 10）skipped。本地同款 `pnpm --filter @remotehub/backend exec tsc --noEmit` EXIT 0 全绿 → 排除代码问题，锁 CI 环境。

### Design decisions
- **根因**（CI 日志 L184 铁证）：`@prisma/client` postinstall `prisma:warn We could not find your Prisma schema in the default locations`。schema 在 `packages/backend/prisma/schema.prisma`（非默认位置），postinstall 找不到 → client 未生成 → `.prisma/client/default` 空壳 → tsc 找不到 `ConnectionUncheckedCreateInput` / `PrismaClientKnownRequestError` 等 → 27 错（TS7006 回调推断失败 + TS2694/TS2339 命名空间缺失）**同源于此**。
- **修复**：ci.yml install 后加 `pnpm --filter @remotehub/backend exec prisma generate`（在 backend 包目录跑，prisma 找到 `prisma/schema.prisma`）。本地同款命令验证 ✔ 生成 v6.19.3。

### Deviations / 教训
- **Plan B self-review 漏网**：设计 CI 时没考虑 prisma client 生成；pnpm postinstall 找不到非默认路径 schema 是 Prisma 已知行为。**可复用结论：CI 凡含 prisma 项目，install 后必须显式 `prisma generate`，不能依赖 postinstall**（自定义 schema 路径下必失效）。→ 萃取进 memory。
- **evidence-first 自纠**：初疑 `onlyBuiltDependencies` 放错位置（`"pnpm"` 字段外），查证发现配置正确在 `"pnpm": {}` 下，自纠为 postinstall schema 查找根因。见 [[evidence-before-conclusion]]。

### Tradeoffs
- prisma generate 位置：install 后、shared build 前（generate 独立于 shared，tsc/test 依赖它，最早放最稳）。

---

## [2026-07-17] v2 收尾 spec grill review（第二轮 + 第三轮）

对 `2026-07-17-v2-followup-design.md` 做 grill review，逐条核验 spec 断言对照真实代码 + context7/web-search 查证。第二轮产出 D1–D9；第三轮（grill 自己的结论）修正 D1 清单 + 新增 D10。用户要求 plan 前再过两轮——避免地基问题带入 plan。

### Design decisions（已拍板）

- **[D1]** 应用层字段长度校验补全**前移进 Plan A**（顺序：补校验 → 移 `@db.VarChar` → migration → Docker）。原 spec §1.2「归入 B-6」制造裸奔窗口、§1.5「业务代码零改动」矛盾。订正口径「业务逻辑零改动、仅补输入校验」。
  - **[D1 修正·第三轮]** 校验逻辑集中在 `@remotehub/shared/validators.ts`（12 个 validate 函数 + `validators.test.ts` 已测）。Connection（create §103 + update §203 双路径）、Member role、User 注册（authService）、User 改密、Project name **均已接好**。**真实缺口远小于原"12 字段"**：
    1. `userService.updateUser` 补 `validateUsername`+`validateRole`+`validateNickname`（替换手写 §53）
    2. `authService` 注册补 `validateRole`（§58-62 漏了）
    3. shared 新增 `validateDescription`+`validateIcon`+`validateNotes`+`validateVpnLoginUrl`（4 个）
    4. `projectService` create/update 调 `validateDescription`+`validateIcon`
    5. `connectionService.validateConnectionFields` 加 `validateNotes`+`validateVpnLoginUrl`
  - 性质：主要是**接线**（service 调 shared），不是写校验。Plan A 校验子任务 scope 大幅缩小。
- **[D1.1]** 校验**手写 + helper**，不引入 zod。（注：实际校验逻辑已在 shared，helper 指 shared validate 函数；service 层只是调用）
- **[D2]** CI 门**全部 filter 到 backend**（lint/tsc/test）+ shared test + shared build；frontend 不参与。spec §3 `pnpm -r lint`/`pnpm -r test` 字面必崩（shared+frontend 无 eslint 依赖、frontend 0 测试且无 passWithNoTests）。**Open Question 4 关闭**。frontend lint+test 作为 §5 前端迁移子项目前置。
- **[D3]** seed 生产链路修复**纳入 Plan A**（部署 BLOCKER）。删 seedCheck，seed 检测并入 server.ts 启动。原 Open Question 5 升级 BLOCKER 定性纠正。
- **[D3.1]** 抽 `src/utils/seedAdmin.ts`（`seedAdmin(prisma)` 接收外部 prisma）；server.ts `ensureAdminSeed` 传 server 单例（带 adapter+WAL）；`prisma/seed.ts` 补 adapter 调共享函数；Dockerfile 删 esbuild seed 步骤；`seed.js` 出库 + `.gitignore`（**D6**）。
- **[D4]** 维持 driver adapter（与官方 #11789 WAL 路径一致）。Prisma 6.15+ GA，不需 previewFeatures。**Open Question 3 关闭**。WAL pragma 改 `$queryRaw` + 断言 `'wal'`。Plan A 前置核验 lockfile `@prisma/client` ≥ 6.15。
- **[D5]** server.ts 改 `async bootstrap()`：WAL pragma(`$queryRaw` 断言) → `ensureAdminSeed` → `startSessionCleaner` → `app.listen`。WAL/seed 失败 fail-fast（`exit 1`）。`prisma.ts` 补回 `globalForPrisma`。首次 migrate deploy 不走 WAL——接受。
- **[D6]** seed.js 出库 + `.gitignore`（合并 D3）。
- **[D7]** Docker runtime：**不补 libstdc++**（node:20-alpine 自带）。builder build tools 保留作 prebuild fallback。plan 验证项：docker build 后 `require('better-sqlite3')` 坐实 + `--prod deploy` 原生模块拷贝验证。不需 sqlite-libs。
- **[D8]** B-6 抽 `createPrismaMock()` helper，新增 3 + 现有 2 service test 全迁移（5→1）。注：shared validators 已有 test，B-6 测 service 层调用 + 错误聚合，不重测校验逻辑。
- **[D9]** 集成测试：把 spec §2 BLOCKER-1 验收做成 `setupTestDb()`（临时 SQLite + migrate deploy）+ 验 5 表/unique/cascade/自引用 SetNull。vitest.config 加 unit/integration 分离。
- **[D10]** shared 加 `validateNotes`(≤2000)+`validateVpnLoginUrl`(≤500)，connectionService 调用。design §3.1 未列这俩，但移除 @db.VarChar 后 DB 无兜底，补宽松上限防超长滥用。

### Deviations（教训 + 正例）

- **[反面·seed.ts]** D5 第 6 条没读 seed.ts 就编「导出 runSeed()+加守卫」，被用户抓到。读真实文件发现三个没预见的问题（顶层 process.exit 地雷、new PrismaClient 无 adapter、esbuild cjs vs tsc esm interop）。修正为抽 `seedAdmin`。**原则：没看到事实不要妄下定论。** 见 memory [[evidence-before-conclusion]]。
- **[正例·D7]** 原预设「spec §1.4 漏 libstdc++ 要补」，查 better-sqlite3 v12 musl prebuild + node:20-alpine 自带 libstdc++ 后**反转为不补**。先查再下。
- **[正例·第三轮 D1]** grill 自己的结论——复查 D1 清单时发现上一轮只 grep `.min/max/length`、没读 connectionService import + shared validators，误报「Connection 全缺/12 字段」。读 shared validators 发现校验逻辑完整、Connection 双路径已接好。**主动还了 evidence 的债**（没等用户抓）。同时避免了一个误报：第三轮初差点把「migrations 不存在」当新发现，多跑一个 grep 发现审计 §68-72 早记为 BLOCKER-1——**根因是没读审计附录 A**。

### Meta-review（2026-07-18）：前端迁移推锅修正

grill plan 时发现"留给前端迁移子项目"类引用（spec §5、Plan B frontend 前置）挂在**未立项**的子项目上——前端迁移详细 spec/plan 不存在，只有 spec §5 范围规划。是 plan 体系的悬空依赖（前端迁移是 phase2 §19 硬前置）。

**修正**（选项 1，用户拍板）：spec §5 + v2-master + Plan B 三处加显式悬空声明 + 触发条件（phase2 §19 启动前必须立项前端迁移）。不强行现在做前端迁移（避免 scope creep；spec §5 本就声明"实施另立项"），但把推锅暴露成显式 Open Question，不再藏在"留给子项目"话术里。选项 2（补前端迁移 spec）作为触发时的执行路径预留。

### Tradeoffs

- 校验手写(shared) vs zod：手写（已存在，零依赖）。zod 留未来。
- driver adapter vs 原生：adapter（官方 WAL 背书 + SQLCipher 路径）。
- seed 并入 server.ts vs 独立：并入（BLOCKER + 与 WAL 同趟）。
- bootstrap fail-fast vs warn：fail-fast。
- Docker 不补 libstdc++ vs 防御性补：不补（base 已含，注明前提）。
- notes/vpnLoginUrl 补上限 vs 不补：补（DB 兜底没了，防超长）。

### Open questions

D1–D10 全部拍板；剩余见顶部「待办」。

---

## spec 事实核验纠错（spec 断言 vs 仓库现实）

| # | spec 断言 | 仓库现实 | 处理 |
|---|----------|---------|------|
| F1 | §1.2 移除 `@db.VarChar`「约 20 处」 | 实际 **12 处** | 订正 |
| F2 | §1.3/§1.5「移除 connection_limit」 | `env.ts`+`.env` DATABASE_URL **无此参数** | 删空改动 |
| F3 | §1.4「删除 mysql-client」 | Dockerfile **从未安装** | 删空改动 |
| F4 | §1.4「docker-compose.dev.yml」 | 仓库**只有** docker-compose.yml | 删幻觉引用 |
| F5 | §1.3 prisma.ts 示例 | 丢 `globalForPrisma` | 补回（D5） |
| F6 | §1.2「校验归入 B-6 / 12 字段全缺」 | shared validators 完整 + Connection/Member/User注册/Project-name **已接好**，真实缺口见 D1 修正 | 改精确缺口表 |

**第三轮追加核验**：
- `prisma/migrations/` 不存在 = **已知 BLOCKER-1**（审计 §68-72、openspec/project.md:114、engineering-progress.html:362 均记），spec §2 `migrate dev --name init` 正是解法——非新发现。
- VPN 校验代码（connectionService §127-129/§212-226/§351-362）**符合 handoff 实际意图**（非 VPN requiredVpnId 保留），design §308 字面错、代码对。
- `appError.handlePrismaUniqueViolation` 存在且 P2002 映射齐全（§67-78）→ §4 B-6 appError.test 是补测试非写实现。留 B-6 验证项：切 SQLite 后 P2002 `meta.target` 格式是否一致。
- raw SQL 仅 `healthRoutes.ts:8 SELECT 1`（跨 provider 兼容）。

---

## [2026-07-18] Plan A/B/C 实施（TDD，15 Task + 修复提交）

按 executing-plans + TDD 技能执行 `docs/superpowers/plans/2026-07-18-*` 三份 plan。本地 `lint 0 / tsc 0 / test 200`（unit 196 + integration 4）全绿。

### Plan A：SQLite 切换链路（8 Task，commit c21617e…9804dc4）
- Task1 shared 加 4 validator（TDD RED 10 fail → GREEN 28 pass）。
- Task2 4 service 校验接线（connectionService notes/vpnLoginUrl 先 RED 再接线）。
- Task3 schema `provider=mysql→sqlite` + 移 12 处 `@db.VarChar`（prisma validate 需临时 `file:` URL）。
- Task4 prisma.ts driver adapter（`@prisma/adapter-better-sqlite3@6.19.3`，pin 6.x；根 package.json 加 better-sqlite3 到 onlyBuiltDependencies）。
- Task5 seed 链路重组（抽 `seedAdmin`、删 `seedCheck`、`seed.js` 出库）。
- Task6 server.ts async bootstrap（WAL→seed→cleaner→listen，fail-fast）。
- Task7 migration init + 集成测试（D9，vitest unit/integration projects 分离）。
- Task8 Docker 简化（删 mysql 容器、加 build tools、CMD 简化为 migrate deploy + server）。

### Plan B：CI（commit c08a72b、8187665）
- `.github/workflows/ci.yml`（shared build/test + backend lint/tsc/test）+ 根 package.json 补 `packageManager` pin。
- 修预存在 50 个 lint 错：源码 6 处（`(error as any)`→类型收窄、删未用 import、删失效 eslint-disable）；eslint 测试文件范围豁免 `no-explicit-any`（mock 范式所需，生产代码仍严格）。

### Plan C：B-6 service 单测（6 Task，commit 77fd85b…d1be7d8）
- `createPrismaMock` helper（model 方法超集）+ 迁移 auth/connection test。
- 新增 userService(12)/projectService(6)/memberService(13)/connectionService getConnection B-4(5)/appError P2002(10)。

### Deviations（evidence-based，偏离 plan 字面）
- **adapter 导出名是 `PrismaBetterSQLite3`（大写 SQL）**，plan 字面 `PrismaBetterSqlite3` 错；以真实包导出为准。
- **`write_to_file` 偶发写空文件**：seedAdmin.ts 首次写 0 字节（Task5 提交后 Task6 tsc 才暴露，因 tsconfig 仅含 src 不覆盖 prisma/seed.ts）。教训：写入后核验文件 Length。
- **dev.db 分裂**：driver adapter 按进程 CWD 解析 `file:./dev.db`，prisma CLI 按 schema 目录解析 → migrate 写 `prisma/dev.db` 而 server/seed 写 `packages/backend/dev.db`。新增 `src/utils/resolveSqliteUrl`（TDD）锚定 prisma/ 目录统一。**plan 未预见，实施时发现并修复。**
- **.env ENCRYPTION_KEY 原值解码 35 字节**（违反 env.ts 32 字节校验，本地未跟踪文件，pre-existing），改为合法 32 字节 base64。
- **prisma generate 漏跑**：切 provider 后需 `prisma generate` 重生成客户端，否则 runtime 报 adapter/provider 不兼容（tsc 不暴露，types 不变）。
- **集成测试 flaky**：testDb 原用 `execSync(pnpm --filter ... migrate deploy)` 在 vitest projects 并发时偶发「表不存在」。改用本地 prisma 二进制直调（`--schema` + cwd）+ vitest `fileParallelism:false` 串行 projects。
- **tsc 强转**：vi.mock 运行期替换但 TS 按真实 PrismaClient 类型检查，新 test 文件 `const prisma = _prisma as any`（eslint 测试文件已豁免 any），connectionService 块用现有 `as MockFn` 范式。

### 未完成的验证项（待办）
- Plan B Step5 `git push` 触发 CI（待用户在有远端的仓库执行）。
- Plan A Task8 docker build/load 验证（本环境无 Docker 守护进程）—— D7 plan 验证项未实际执行。
- D7 终验依赖 docker build。


## [2026-11-14] P1 批 13b wb 线（Sidebar/ConnectionModal 域四票）✅

commit `ccdb01f`（先于 cs 线落 queries.ts，useConnections 段零触碰）。测试 349/349 全绿（基线 321 + 16 条新增）。

### Design decisions
- [2026-11-14] 决策：B2 hook q 归一用**条件展开** `['projects',page,pageSize,...(q?[q]:[])]`。理由：不传 q 时 key 与旧形状逐元素一致（底表/展示列表缓存形状零漂移）。备选：尾元素恒置 undefined（为何没选：JSON.stringify 下 undefined→null，与旧 hash 不等，缓存全量换血）。
- [2026-11-14] 决策：Sidebar 搜索态查询由 **Sidebar 内部自管理**（debouncedQ+searchPage state + enabled 门），不上抛 App 层。理由：App.tsx 禁碰（cs 线所有权），搜索态是 Sidebar 局部 UI 态（归档折叠区先例）。底表（App 固定 1,100）不带 q 天然满足。
- [2026-11-14] 决策：debounce 清空回退走 **0ms 定时器**（trimmed 空时 timeout 0）而非 effect 内同步 setState。理由：避开 react-compiler cascading-render lint error；语义等价（异步 0ms 用户无感）。备选：eslint-disable（为何没选：能重构绕开就不 disable）。
- [2026-11-14] 决策：B1 role=dialog **开态条件渲染**（`role={isMobileOpen?'dialog':undefined}`）。理由：桌面常驻侧栏是导航 landmark 非 dialog，关态保留 aria-label。13a 挂账描述「已做 role=dialog」与代码不符（实况：dialog 语义只在 UIComponents Modal/ConfirmDialog），本票补齐抽屉侧。

### Deviations
- B1 票面「13a 已做 role=dialog+初始焦点」与实际代码不符——dialog 语义本票新做（移焦/Esc/invisible 13a 确已做，测试未回退）。

### Tradeoffs
- focus trap 用**容器 onKeyDown** 而非 document 级监听：焦点在 body 的极短窗口（初始移焦前）拦不住第一次 Tab——初始移焦（双 rAF+transitionend 双路）已保证开态焦点入抽屉，容器级即闭环；document 级会拦截桌面态全页 Tab 需复杂豁免逻辑。

### Open questions（移交 lead）
- **focus trap 真机验收项**：jsdom 无 focusability 检查（invisible 按钮在真机 focus 语义/浏览器默认 Tab 序交互）——真机开抽屉 Tab 全程循环验证（批 10 移焦真机复验先例）。
- **票面勘误**：B2 票面「底表固定 1,500」实为 **1,100**（App.tsx:61 `useProjects(1,100)`）；cs 线底表 100→500 决策落地时顺带订正。
- **宿主 lint/tsc 残留**：queries.ts:289 useConnections 段 tag→tags 类型漂移 + queries.test.ts:479 同源——**cs 线所有权段**（shared tags 契约已由 be 线替换，前端消费侧适配归 cs），wb 未触碰。

---

## [2026-12-26] P2 批 16 be 线（#57 mfa 生命周期 + #59 审计契约,后端全链）✅

commit 见 git log（本 section 收录时点:分支 feat/phase2-p2）。backend 全量 839/839（基线 809 +30）,tsc EXIT=0。

### Design decisions
- [2026-12-26] 决策:**auditMiddleware skip 命中即终结标记**（auditWritten 置位提前到 skip 判定前）。理由:res.json→res.send 双 patch 二次触发 writeOnce,第二跳收到的可能是 Express 序列化后的字符串/undefined（实测,mfaPending 挑战 login 落 detail:null 的伪装行）,skip 无法再判;第一次 capture 是唯一权威。备选:send patch 对 string 二次解析 envelope（为何没选:脆弱且重复判定）。
- [2026-12-26] 决策:**MFA_* 手写审计行落 service 层**（twoFactorService 内 private helper,ipMonitor 先例）,verify 成功双行（AUTH_LOGIN+MFA_VERIFY_SUCCESS）进 session 同事务数组,失败行/恢复码行 fire-and-forget+.catch(logger.error)。maskIp 从 middleware/audit.ts 跨层 import（单向无循环）,保审计页 ip 掩码口径统一。
- [2026-12-26] 决策:**disable 的 XOR 校验在 controller 层**（两字段都缺/都给均 422 VAL_001）。理由:verify 端点是「TOTP 优先恢复码兜底」优先级语义（既有单测锁定）,不破坏;disable 是高危操作显式单因子意图,契约字面「XOR」。
- [2026-12-26] 决策:**loadGuardedUser 第三参 requireEnabled 默认 true**——挑战流既有调用点零变化,自助通道 controller 显式传 { requireEnabled: false }。confirmMfaSetup CAS data 同拍 twoFactorEnabled: true 统一置位（挑战流幂等）。
- [2026-12-26] 决策:**admin mfa-reset 幂等 no-op**（未启用用户调用同清三件套,200 恒成功）。理由:三件套全部幂等操作,设计未要求未启用分支报错,最小实现。

### Deviations
- mfa.integration.test.ts 步骤 0 的 PATCH twoFactorEnabled=true 改为 **DB 直改制造遗留态**（enabled=true+secret=null）——PATCH 废弃后 API 面无法再制造该态,挑战流 setup/confirm 成为纯历史数据兼容路径（见 OQ）。

### Tradeoffs
- enable-confirm/disable 挂现有 mfaLimiter 实例（不新加 env 变量）,与挑战流共享 per-IP 配额——语义同为「mfa 流程防爆破」,批内无需新配置面。

### Open questions（移交 lead）
- **挑战流 setup/confirm 的存续**:批 16 后 API 面无「enabled=true+secret=null」制造通道（PATCH 废弃+自助流原子置位）,该态只剩批 16 前历史遗留数据。后续批次是否砍除挑战流 setup/confirm 端点（FE 同步）待裁决;登录 mfaStage='setup' 分支同理。
- **fe 线联动**:PATCH 400 语义 + 新端点 4 个已就绪;UserManagementModal 开关迁移/UpdateUserInput 摘除归 fe 线（工作树已有 fe 改动,未核对本批端点形状是否一致）。

### Lead 收口(2026-12-26)
- **实施编成**:lead 契约锚定(129da2c shared 枚举+端点路径死锚,消除唯一协调点)→ 2 implementer 并行(be16/fe16,sonnet,所有权零重叠)→ lead 联调对齐+review 收口。commit 链:129da2c→6948fa3(fe)→8559bc9(be)→2725532(联调)→b5482c2(笔误)→d839681(review 修复批)。
- **联调劈叉一次**:enable-confirm body 与 disable 字段名——锅在 lead 给 fe 的契约锚点(secret 暂存方想当然成后端暂存;字段名写 totpCode 而 be 对齐现状用 token),fe 侧对齐修复(2725532)。教训:**并行线的契约锚点必须从现有实现形状推导,不可从票面文字想当然**。
- **code-review(max)战果**:1 security(F1 恢复码明文落审计——SENSITIVE_FIELDS 缺复数键,已修+集成脱敏断言回归锁)/1 pre_existing(F2 恢复码事务外占用,挂顶部 OQ)/7 nit 全修(F3-F8+E1-E2 含 resource 桶统一 security/method 接线)。两条候选被验证驳回(enable-setup 守卫在位/logout 缓存无残留)。
- **质量门终值(lead 亲跑)**:shared 59 / backend 839(+30) / frontend 372(+17),双侧 tsc EXIT=0。backend 全量首验一红系负载假红(连续两验绿实锤,与批 13b 特征同)。
- **待办移交**:真机浏览器级验收(mfa 全链绑定→启用→登录二段→审计可见→解绑→全 session 被踢+admin 代解绑)未做——批 16 AC 项,另约验收会话;#57/#59 关票与 PR 开启随验收后。
- **finder 迟到补报消化(2026-12-26)**:6 个 finder 在主 review 收口后陆续返回,对账已修复集后 2 条新增:F1 重复确认(finderD/A/C 三路独立命中同一 security 泄漏)+**codes 阶段关闭守卫缺失**(finderA#2,Modal 版引入的凭证丢失通道,已修=handleClose 拦截+二次确认+测试锁);adminDisableMfa 并发竞态(finderD#2)挂 OQ 与 F2 同域;useUpdateUser 死导出清理+import 残留清(零行为)。frontend 终值 373(+1 守卫用例)。

---

## [2026-12-26] P2 批 16 真机浏览器级验收 ✅（lead 终验,单人串行）

**Sizing:单人串行**（批 14 先例:浏览器 MCP 单实例+终验无并行负载）。证据流水全文:`%TEMP%\remotehub-batch16-acceptance-evidence.md`。

### 验收结论:全路径过,#57/#59 AC 全实锤

- **S1 绑定全链**:个人中心→两步验证「管理」→MfaSettingsModal→enable-setup(access token+{secret,otpauthUri}+limiter5)→本地 RFC 6238 TOTP→enable-confirm→10 恢复码一次性展示;confirm 事务内置位 UI 实证(账号管理层文案实时变「已开启」)
- **codes 关闭守卫**(finderA#2):遮罩点击→二次确认拦截 ✅;取消回展示;Esc 无操作(保守安全);「我已保存」正常关
- **S2 登录二段**:mfaPending→/mfa 挑战页(TOTP/恢复码双 tab)→TOTP 进工作台;解绑后重登单因子直达
- **S3 #59 审计**:MFA_VERIFY_SUCCESS+AUTH_LOGIN 同 createdAt 同事务双行(实名+{method:totp});mfaPending 第一段零伪装 AUTH_LOGIN;MFA_* 全族 resource=security;恢复码 [REDACTED];管理仪表盘中文标签(开启/关闭两步验证/恢复码使用/两步验证通过)在位
- **S4 自助解绑·恢复码通道**:危险确认(四件套预告文案)→disable→成功即被踢 /login;DB 实锤 enabled=0/secret=null/码0/**session=0**
- **S5 admin 代解绑**:「重置两步验证」→危险确认→mfa-reset 200;DB 实锤三件套清+**session=1 存活**(不撤 session 分野 vs S4);heartbeat 200 会话持续有效;审计 MFA_ADMIN_DISABLE(user=admin)
- **S6 API 边界**:PATCH twoFactorEnabled→422 VAL_001(废弃引导新端点);XOR 都给/都缺→422;已绑定态 enable-setup→400 MFA_003(不可重跑,守卫正确);disable TOTP 通道→200(XOR 双通道互补)
- **S7 复原**:acctest48 DB 终态全清(enabled=0/secret=null/码0/session=0);密码现值 Acctest48#2027 未动

### Design decisions
- [2026-12-26] 决策:**验收编排=绑定→守卫→二段→审计→恢复码通道解绑→重绑→代解绑→API 边界→复原**,破坏性路径(解绑/踢 session)穿插在重绑闭环内,每步 DB 直查断言。理由:最小化绑定次数(5 次)且每步有独立可核对面。
- [2026-12-26] 决策:**backend test 四验收口**——首验(schema Cascade timeout 30s)+二验(exportImport timeout 5s)失败集漂移+各自单跑绿,三验+四验连续两验绿(839/839×2)实锤 flaky,完全对齐批 16 lead「连续两验绿」口径。

### 顺带发现(非缺陷,记录)
1. MFA_DISABLE failure 行(XOR 422 拒绝留痕 detail={reason:VAL_001})——与 SYSTEM_RESTORE failure 先例同构,符合 #59 爆破可见性语义
2. enable-setup 已绑定态 400 MFA_003 不可重跑——用户关页丢 secret 需解绑重绑;与 confirm 事务内置位一致
3. 恢复码相 Esc 无操作——保守安全(凭证不丢失优先)

### 质量门终值(停栈无负载亲跑,重定向取码)
九门全过:shared 59 EXIT=0×3 / backend lint+tsc EXIT=0 / backend test 839(三验+四验连绿 EXIT=0) / frontend 373 EXIT=0×3。**基线 809/59/355 只增不减达标,与 lead 终值一致。**

### Open questions
- (无新增——顶部 OQ 3 条已于同日裁决勾销,见下)

### OQ 裁决(2026-12-26,验收后用户拍板)
- **挑战流 setup/confirm → 砍除**:立项 #67(批 17 第 7 票,ready-for-agent);砍除面含 FE mfaStage='setup' 分支+b-user-094 遗留数据清(dev 库实测唯一遗留,批 11 造数账号);verify 保留。裁决依据:该态已无制造通道,真有遗留用户走 mfa-reset 官方逃生通道(批 16 验收过)。
- **恢复码事务外占用 + mfa 并发竞态 → 合并开票挂 backlog**:立项 #68(needs-triage)。裁决依据:同域均动事务语义,窗口极窄均有恢复路径,批 17 已有 6 张清尾票不稀释;生产实测逐枚耗尽再升级优先级。

---

## [2026-12-26] P2 批 17:清尾 7 票(#55/#58/#60/#61/#62/#63/#67)

**Sizing 判定(team-composition-patterns 表):轻量并行 2× implementer(sonnet)+ lead 收口**——前端 5 项(#67fe+#58+#55+#61+#62)同包集中交 fe17 独占 `packages/frontend`;后端 2 项(#67be+#63)交 be17 独占 `packages/backend`+dev 库;#60 纯文档 lead 顺手;真机验收 lead 单人串行(批 14/16 纪律)。

### 开工侦察(契约锚点,lead 亲证)
- **#67 be**:挑战流路由 authRoutes.ts:364 `/mfa/setup`/:408 `/mfa/confirm`(砍),:451 `/mfa/verify`(保留);controller mfaSetup(:192)/mfaConfirm(:200)(砍);**service confirmMfaSetup(:177) 被自助流 enable-confirm 复用(authController.ts:280 `{requireEnabled:false}`)——不可删**;generateMfaSetup 引用待查;swagger.test.ts:115 存在性断言删+operations 总数递减 2;mfa.integration.test.ts 步骤 0 遗留态整段移除。
- **#67 fe**:MfaChallengePage.tsx:26/:34/:43 setup 三点;测试 8 处 setup 用例+client.test.ts:113。
- **#58**:`triggerRdpProtocol`(:124) 唯一调用点=handleRdpSetupComplete(:136,rh-rdp:// 死协议唤起);RDP 真实直连=handleConnect(:144)→launch 端点(#46),与 Zap 链零耦合,砍除安全;downloadRdpFile(utils.ts:12)仅 :230「下载 RDP」菜单项消费(本地生成旧链路);isRdpConfigured/markRdpConfigured/generateRdpRegistryFile 服务 isRdpReady 态,砍后按零消费方口径清。
- **#60**:spec 主文件=`docs/superpowers/specs/v2-master.md`(备份 runbook 章节)+phase2-backlog.md 如有。
- **#63**:已有程序化绕行(1564e7a),调查票产出二选一(通用修复 or 固化约定);memory express-audit-clone-409-split 部分事实在案。

### 进度
- [x] Sizing+侦察+notes 开工
- [x] lead:#60 spec 修订(commit fca5b13)——**裁决订正**:rm -f 自 #38 初版(dd5ab9e)即在 runbook,批 14 撞 malformed 系执行漏跟;真实缺口=零警示+FAQ 空白,落点改警示补强(blockquote+命令注释+FAQ 条目)+spec W2-6 口径行
- [x] fe17 五票完工(2026-12-26 报告+lead 抽查):#67fe 20973bf / #58 18c0652 / #55 a458993+e6c6fb9 / #61 c6244f3 / #62 8d402b4;质量门 370 用例 EXIT=0×3(基线 373→删9增7净-2 自洽);关键裁决——#62 实锤「401 噪音系浏览器网络层日志 JS 不可抑」,杠杆改「不发注定失败的请求」(localStorage 会话提示位门控,过期态行为不变);#55 Modal trap 批 13a 注释挂账在案本批补齐+form field 实际补 15 处(票面写于旧基线,登录页等侦察已合规);#58 砍后零消费方 grep 证实(downloadBlob 保留)
- [x] be17 双票完工(2026-12-26 报告+lead 抽查):#67 be844ef / #63 6ccf41e;839→838(-3+2);**#63 根因定案反转**——批 13b「clone 409 不落行」实为假阴性(落了 resourceId=null 的行,探针按源 id 查不到→误判),根因=Express 5 pillarjs/router 错误流 next(err) 离开子 router 时 unmount restore(req.params 恢复挂载点快照),res.json patch 异步时点活读 params.id 落空;修复=auditMiddleware 挂载时点快照 paramsId(通用覆盖 POST 子路径拒绝),1564e7a 程序化补行退役+防双写锁;service 裁决 generateMfaSetup/confirmMfaSetup 均保留(自助流复用),limiter 保留(enable-setup/enable-confirm 仍在用)
- [x] 质量门终验(lead 亲跑九门全 EXIT=0,一次全绿零假红):shared 59 / backend 838 / frontend 370;砍用例口径 backend -3+2、frontend -9+7 自洽
- [x] 真机验收全过(lead 单人串行,证据流水 `%TEMP%\remotehub-batch17-acceptance-evidence.md`):#62 首访 Network 零请求+恢复态反向实证 / #55 form field issue 消亡+搜索框 a11y / #58 RDP 菜单仅 3 项零 Zap 链 / #61 中文 404 页+回跳 / #63 clone 409 审计行 resourceId=连接 id(修复前 null 实锤)/ #67 压轴(b-user-094 清+全库遗留 [];setup/confirm 404;verify 守卫 401;mfaStage 恒 verify;挑战页双 tab;二段全链;复原 DB 实锤);console 全程零 error/warn
- [x] 关票(7 票证据评论先落后 close completed)→**PR #69 MERGED**(merge commit b50ccfb,2026-12-26T07:37:58Z)→**main CI 首跑绿**(run 51916572956 conclusion:success,gh run watch --exit-status 事件驱动等待)——批 16 首跑红未重演(新增测试文件首位 import helpers/env 纪律生效,零新增触链文件)
- [x] **父票 #64 关票**(用户确认,收官评论在案)——P2 全部子票(批 16 ×2+批 17 ×7)全关,open 票仅剩 #68(backlog);**Phase2-P2 正式收官**

## [2026-12-26] P2 批 17:清尾 7 票(#55/#58/#60/#61/#62/#63/#67)✅

### Design decisions(lead 验收期)
- [2026-12-26] 决策:**#60 落地形态订正**——rm -f 自 #38 初版(dd5ab9e)即在 runbook,票面「runbook 缺条目」预设失准,批 14 撞 malformed 系执行漏跟;真实缺口=零警示+FAQ 空白,落点改警示补强(fca5b13)。
- [2026-12-26] 决策:**#62 实现裁决采信 fe17**——401 噪音系浏览器网络层日志 JS 不可抑,唯一杠杆「不发注定失败的请求」(localStorage 会话提示位门控);已知边界(localStorage 单独清空而 cookie 存活→跳过 refresh 需重登录)注释落档。
- [2026-12-26] 决策:**真机登出走 API**(UI 退出按钮被 Modal 遮罩挡+Esc/遮罩点击均不可达)——login→verify→logout 三连脚本清 session;AUTH_LOGOUT 审计行非本批 AC,验收无损。

### Tradeoffs(验收期发现)
- **mfa verify 裸调契约反面教材**:mfaToken 走 Authorization Bearer 头(mfaAuthMiddleware 解 aud),body 仅 {token|recoveryCode};body 传 mfaToken 字段恒 MFA_002——「字段形状想当然」再 +1(批 16 劈叉同源),已沉淀证据文档。
- mfaToken 900s 窗口,过期/无效同报 MFA_002(防枚举,不区分)。
- console 唯一 issue「Session History Skippable」count:1——Chrome 导航历史内部语义非本批代码,批 14/16 基线未见(Chrome 版本差异),记录备查不挂票。
- compose 卷库遗留态核查未做(Docker daemon 未运行)——dev 库已零遗留,生产部署时自然核查,随 #67 关票注明。

### Open questions(本批新挂)
- (无新增——compose 卷库核查随部署事项,不挂 OQ 清单)

---

## [2026-12-26] P2 后:公网部署准备(compose 生产形态+TLS+deploy 脚本+部署文档)

**Sizing:单人串行**(4 文件改动+本地 compose 验证,无并行面)。

**用户拍板**:项目挂公网端口;纯 IP 直连(无域名)→TLS=**自签证书**(传输加密真实,浏览器首次信任);80 全量 301 到 443。三项缺口(NODE_ENV 形态/TLS/自动部署)+deploy.md 一并落地。

### Design decisions
- [2026-12-26] 决策:**TLS=自签 10 年证书+certs/ 卷挂载**(拒绝暂 HTTP:refresh cookie `secure:true` 硬编码(authController.ts:16),http 公网下浏览器直接丢弃 cookie,refresh 流程断——HTTPS 是唯一正解,现有代码与公网决策自洽;WS 已按 https→wss 自动推断 wsProtocol.ts:17 零改动)。备选:Let's Encrypt(需域名,用户无)/IP 证书(ACME 新 profile 不稳)。将来有域名:替换 certs/ 两文件即可切,nginx/compose 不动。
- [2026-12-26] 决策:**NODE_ENV=production 进 compose environment**(批 12「compose 非生产形态」口径缺口就此消除;本地 compose 演练=生产形态,与批 14 生产 404 验收方向一致);compose environment 优先级高于 env_file,镜像无 NODE_ENV 处理(grep 实证)不冲突。
- [2026-12-26] 决策:**frontend healthcheck 随 301 改 https 探测**(busybox wget --no-check-certificate;原 http 探测会跟随 301 落 https 证书校验失败恒红)。
- [2026-12-26] 决策:**deploy.sh 探针用循环+退出条件**(非死等);证书生成参数化(REMOTEHUB_IP env 可选加 SAN,默认通用 CN)。

### 进度
- [x] 侦察(compose/nginx.conf build 期 COPY/ws wss 推断/cookie secure 硬编码/Dockerfile 无 NODE_ENV)
- [x] 四文件落地:nginx.conf(80 全量 301+443 ssl 承载全量,原注释精华保留)/ compose(NODE_ENV=production+443 映射+certs 卷 ro+healthcheck 改 https 探测)/ **deploy.sh 重写(替换 v2 时代 MySQL+Caddy 死档脚本 00e902c——ADR-0002 后从未维护,旧内容引导 MySQL 数据源已失实)**/ docs/deploy.md(公网 IP 全文档含 Let's Encrypt 切换路径);.gitignore 补 certs/(私钥绝不入库);.env.example 补 NODE_ENV 行放弃(全角标点锚点失配,compose 已显式定死+文档覆盖)
- [x] 本地 compose 运行级验证五项全过(override 端口 18080/18443——宿主 80/443 被 http.sys 占):双容器 healthy / https 反代 health 200 / http→301 / **NODE_ENV=production 生效实锤(backend 容器内直打 api-docs+swagger.json 双 404;18443 经 nginx 的 /api-docs 200=SPA fallback 前端壳,批 14「SPA 404 语义」预期形态)** / compose 卷库 legacy_state_users=0(**批 16 挂账销账**:composeDbUsers=1 仅 admin seed);静态校验 deploy.sh bash -n+compose config 先行双过
- [ ] commit+PR

### Tradeoffs(实施期实坑)
- Git Bash MSYS 路径转换吃掉 openssl `-subj "/CN=..."`(转成 C:/Program Files/Git/CN=...)——MSYS_NO_PATHCONV=1 前缀解决;deploy.sh 面向 Linux 服务器无此坑,本地手动验证踩到(2>/dev/null 吞错再犯,去壳见真错)。
- compose 补丁锚点三连失配(全角标点/`depends_on:` 双处/脚本缝补损坏)——node 补丁脚本重写+regex 锚定(443 注释行尾)解;「depends_on 全文两处」靠补丁 1 先插入 443 行制造唯一上下文。
- 本地 80/443 被系统占(http.sys PID 4)——compose override(`!override` ports 18080/18443)完成运行级验证,映射端口非验证本质。

### Open questions
- (无)

### 追加裁决(2026-12-26,用户提出服务器常用端口被占)
- [2026-12-26] 决策:**单端口偏僻映射+变量化**——compose ports 改 `${HTTPS_PORT:-8443}:443`(默认 8443,.env 一行可改,二次冲突零改文件);**80 侧不映射**(301 到 https://$host 会丢端口→死链,拒连比死链干净;容器内 80 server 保留,将来映射自动工作);页面在 https://IP:8443 下 WS 自动 wss://IP:8443(location.host 含端口,零改动);certbot HTTP-01 将来需 80 时临时加映射(文档 §7 说明)。
- [2026-12-26] 决策:**懒人模式**(.env 缺失自动生成全部密钥)——JWT/ENCRYPTION_KEY openssl rand,初始 admin 密码 rand hex 16(32 字符纯字母数字,手输友好)打印终端让用户抄;.env chmod 600;已有 .env 不覆盖,仍走示例值拒绝校验(自动生成不覆盖用户自定义)。部署收敛为三步:clone → deploy.sh → 浏览器。
- [2026-12-26] 决策:**懒人部署测试矩阵四项全绿**(真机级,清卷 down -v 逐轮全新)——T1 懒人链+生成密码真登录(200+鉴权端点 200,开箱可用实锤)/ T2 自定义档(自定义密码+HTTPS_PORT=19043 全链+证书幂等 mtime 不变)/ T4 示例值拒绝 EXIT=1;T3(证书幂等)并入 T2。ADMIN_PASSWORD 语义=仅首 seed(已存在 admin 不更新),服务器全新卷下生效。

---

## [2026-12-28] #68 F2 修复:恢复码占用挪进业务事务 + finderD#2 定性反转关闭

**Sizing:单人**(#68 二次评估后用户拍板「修 F2+关竞态」)。

### Design decisions
- [2026-12-28] 决策:**finderD#2 定性反转=非 bug,last-writer-wins 合理语义**——SQLite WAL 单写者使两事务天然串行,并发终态恒「后提交者赢」(admin 后清=清;confirm 后置=绑定成功),无交错损坏;残余只是瞬时 UI 不一致,双方再操作即恢复。批 16 挂账系保守定性,未细究 SQLite 写模型。
- [2026-12-28] 决策:**F2 修复=占用挪进 interactive transaction**——verifySecondFactor 拆纯判定+事务内占用(verifySecondFactorTx),verifyMfa(占用+session+审计双行同事务)/disableMfa(占用+四件套同事务)事务回调内抛 MFA_001 自动回滚占用;signAccessToken 留事务外(纯 CPU 非 DB)。失败审计(MFA_VERIFY_FAILURE fire-and-forget)保持事务外。
- [2026-12-28] 决策:**红用例=结构锁**(unit mock:$transaction 回调执行期置 txMode flag,断言占用 updateMany 发生在 tx 模式下)——真库故障注入(锁库/约束违反)过脆,行为面由既有 mfaLifecycle 20 用例回归覆盖。

### 进度
- [x] 红用例(2 结构锁,verifyMfa/disableMfa 各一,真红 2 failed/27 passed)→重构(verifySecondFactorTx+两调用方 interactive transaction+Prisma type import)→绿(29/29)
- [x] 全量回归:backend 840(基线 838+2)/lint/tsc 三门一次过零假红
- [ ] 票评(finderD#2 wontfix 定性+F2 修复)→关 #68→PR

### Tradeoffs(实施期)
- 生成层损坏再现:Edit 中凭空冒出「verifyed0 包装函数」(合法语法+撒谎注释)——grep 回读发现即删;诊断两过:滞后快照报 verifySecondFactor(亲跑裁决)+真错(Prisma namespace 缺 import,与改动一致要修)。

---

## [2026-12-28] #81 RustDesk 一键直连+全协议品牌图标(开工)

**Sizing:单人**(图标官网抓取需浏览器 MCP 亲做+真机视觉验收亲做;spec `docs/superpowers/specs/2026-12-28-rustdesk-launch-brand-icons.md`)。

### Design decisions
- [2026-12-28] 决策:**deeplink 为新 launchAction 类型**(不复用 url)——自定义 scheme 用 window.open 会开新标签体验脏;前端动态 `<a>` click(批 8 triggerRdpProtocol 配方,url 死链时代先例)
- [2026-12-28] 决策:**密码缺失降级**(返回不带 password 的 URL,客户端仍弹密码框)——不阻塞直连入口
- [2026-12-28] 决策:**零新增依赖**(图标 path 内联 Icons.tsx,与现状形态一致)

### 进度
- [x] 图标采集:simple-icons 三款 ✓+**官网抓取受阻转 exe 提取**——ToDesk 官网 https 证书过期(curl/浏览器均拒)+SPA 无静态 logo;**本机官方客户端 exe 内嵌图标 PowerShell ExtractAssociatedIcon 提取**(ToDesk 32px PNG base64 1KB/向日葵 AweSun.exe 同款),质量佳(官方多色真 logo);向日葵官网是横版带文字 PNG 不适卡片
- [x] shared:PROTOCOLS+RUSTDESK/LAUNCH_ACTIONS+deeplink/注册表条目/键集测试「十一值」/types.ts LaunchDeeplinkResponse 三形态
- [x] backend:launch RUSTDESK→rustdesk://<id>(**无密码**——viewer 门零变化,权限模型不破坏);launch 集成用例;两文件 138 绿
- [x] frontend:constants 四表+PROPRIETARY 回扫/Icons.tsx 重写(11 case 多色)/ConnectionCard deeplink 分派(editor+ 拼密码,viewer 403 降级)/queries+LaunchDeeplinkResponse/Modal HOST_PROTOCOLS 加 RustDesk
- [x] 实施坑×2:①img alt 进 accessible name(「ToDesk ToDesk」)致 byRole 精确匹配失败——alt="" 装饰性置空;②HOST_PROTOCOLS 本地静态表漏加 RustDesk(Modal 无法建 RustDesk 连接,测试红牵出)
- [x] 真机验收:RustDesk 卡品牌蓝圆环/ToDesk 官方白底双箭头/RDP 四色窗格渲染 ✓;协议 chips「RustDesk 1」联动;deeplink 点击 toast 双文案+console URL 形状证据(rustdesk://id?password=...);**视觉评估:暗色卡片上多色 logo 协调无需调优**(玻璃卡低饱和+logo 唯一彩色点缀);测试连接即验即删
- [x] 关票+PR #82 merged(46bf9cc)+CI 绿

### Tradeoffs(实施期)
- 故障注入难:RustDesk 未装,deeplink 真连接验不到——验到协议处理器层(URL 形状 console 证据+toast);装了客户端的用户即得完整体验
- img base64(1KB+1.7KB)内联 vs SVG path:向日葵官方 logo 是复杂渐变位图,path 化不现实——data-uri 是务实形态(效果一致)

### Open questions
- (无新增——#68 已挂 backlog 本批不做)

## [2026-12-28] wayfinder：凭据存储泛化 spec 收官 ✅

地图 [#84](https://github.com/lu35548/RemoteHub/issues/84) 全链走完（charting grilling 四轮 + 3 research + 1 原型 + 1 定稿评审全关），spec 终稿 `docs/specs/2026-12-28-credential-vault.md`（14 章 + AC16）用户验收。

### Design decisions
- [2026-12-28] 决策：凭据=独立实体单父挂载（projectId 必填+connectionId 可选），附加凭据随连接**级联删除**（用户推翻 SetNull 推荐）——ADR 0001 存档
- [2026-12-28] 决策：客户端包=第 6 类模板（多文件 BLOB 密文+可选账号密码），20MB 默认/100MB 硬顶（SystemSetting 表管理员可配）——用户以「客户专有 VPN」场景拉文件能力进 v1
- [2026-12-28] 决策：**文件下载全成员含 viewer+逐次审计**（定稿 Q6 用户改判，文件≠机密值）；揭示仍 owner/editor+admin
- [2026-12-28] 决策：**凭据操作不发通知不广播 WS**（独立审查新增显式决策：揭示敏感不广播，不属「离线可达关键事件」定位）
- [2026-12-28] 决策：UI=A1 项目容器页双 tab + A2 卡片 chip(tag 行后)+二级 Modal；三取舍实机拍板（弹框确认/凭据级揭示）；原型 `prototypes/credential-ui.html` + 分支 prototype/credential-ui

### Deviations
- 任务书误指 VPN CUSTOM 加在 protocolRegistry——实为 shared/enums.ts VPN_TYPES（起草 agent 按代码事实纠正）
- 静态审计一处算术错（裁切 3→2 项）被实机走查纠出——「光看代码不够」用户点名后补真机全路径走查（#89），此后实锤 W10/W15/W6/W13 四新问题

### Tradeoffs
- m4 错误码沿用 VAL_001（新设码须扩两处词表+前端映射，收益仅分类标签）；label 应用层软唯一（SQLite NULL 不参与 @@unique，部分索引不值当）；级联删除审计并入触发动作 credentialCount（DB cascade 无逐条时机，与 #97 计数同数据源）
- 二进制加密硬前置：现有 decrypt() `final('utf8')` 损坏二进制——批次 A 首任务 encryptBuffer/decryptBuffer（v1 四段 base64 UTF-8 字节形态锁死，KEY_OLD 同构降级）

### Open questions
- 无——fog 四条（OTP 种子计算/机密键值集/settings 泛化/盘点余候选）留地图正文备将来毕业；8 张常规票 #90–#97 待 triage

## [2026-12-28] 凭据保管库批次 A（implementer A）

- 决策：审计五动作全部程序化落行（credentialService 内 writeCredentialAudit），不走 auditMiddleware。理由：spec §10 detail 形状精确（UPDATE before 只含 label/type/connectionId/files 子集，auditMiddleware before 快照是整行含 payload 密文 ~KB 级膨胀）；揭示响应含机密明文，SENSITIVE_FIELDS 只挡 password 一个键（key/pem/content/connectionString/passphrase 会泄漏进 after 快照）；FILE_DOWNLOAD 响应是 Buffer 流无 envelope。触发点=spec 表格钦定「成功」口径，403 failure 不落行对齐 adminRoutes export 403 先例。备选：扩 SENSITIVE_FIELDS+扩 RESOURCE_MODELS（成本高且 detail 形状仍不达标）。
- 决策：上传走 base64 JSON + 专属 express.json parser 预挂（server.ts 全局 parser 之前）。理由：项目零 multipart 依赖（禁 pnpm install），admin/import base64 JSON 先例同构。parser limit 140mb（100MB 硬顶 base64 膨胀 1.33x + JSON 壳余量）。
- 决策：payload 列存 JSON.stringify(CredentialPayload 判别联合对象)（含 type 判别字段），揭示响应直接返回解析对象。
- 决策：凭据路由嵌套挂载 /api/v1/projects/:id/credentials（Router({mergeParams:true})），复用 projectRoleMiddleware 现有 baseUrl includes('projects') → params.id 分支，零改动中间件。
- 决策：新增错误码 CRED_002(404 凭据不存在)/CRED_003(404 文件不存在)，对齐 CONN_002 编号惯例。

### Open Questions（批次 A 交 lead/用户）
- **归档项目凭据写禁制缺口**：archivedWriteGate 是连接专用（查 connection 表），挂凭据路由会静默失效（credentialId 恒查不到→next 放行），已移除挂载。spec/design/tasks 均未提凭据域归档门——是否需要凭据版 gate（一致性 vs 最简）交裁决。当前语义：归档项目凭据仍可写（projectRole 权限门照常）。
- **dev.db migration 未应用**：库被并行 dev 栈锁，migration SQL 文件已生成（20261228091339_add_credential_vault）待应用 + prisma generate（query_engine dll 被并行进程持有 EPERM）。已请求 lead 协调验证窗口。

## [2026-12-28] 批次 B：凭据保管库前端（add-credential-vault tasks 3.1–3.6）

**Design decisions**
- [2026-12-28] 决策：域类型直接消费批次 A 已 build 的 shared 契约（CredentialDetail/payload 判别联合/Create·UpdateCredentialRequest），credentialQueries.ts 只补 hooks + XHR 上传 + fetch 下载。理由：spec 决策 7「域类型一律用 shared」+ 并行实施中 A 恰好落地（开工时还没有，先自建后切换）。备选：frontend 自建类型批次 C 迁 shared（双源漂移，弃）
- [2026-12-28] 决策：凭据列表一源两用——GET /credentials?projectId= 全量后客户端分派（connectionId 空 = 凭据 tab / 匹配 = chip 行），非分页 data 壳。理由：项目内凭据管理数据量级 + UI 无分页控件（原型）。备选：两个端点（联调面翻倍）
- [2026-12-28] 决策：chip 数据客户端分派而非独立端点，App 内 credentialsForConnection(connectionId) 过滤。理由：同上，一源两用
- [2026-12-28] 决策：类型切换清空 per-type 机密字段、保留 label/挂靠。理由：spec「切换不留旧类型已填值」的原型实机行为即如此（原型只重排字段区，顶部名称保留）；机密字段是 per-type 专属，保留无意义
- [2026-12-28] 决策：编辑态机密留空 = 请求省略 payload 键（保持原密文）。理由：对齐 ConnectionModal 密码「留空不变」先例
- [2026-12-28] 决策：揭示「隐藏」后再次点「揭示」= 新揭示动作（重新 confirm + 调端点落新审计行）。理由：原型同交互 + spec「每次揭示一条审计」；隐藏仅遮罩
- [2026-12-28] 决策：本地预检上限走 fileLimitMb prop（可选），App 不传 = 缺省不预检，靠后端 422 兜底转 amber。理由：settings GET 是 admin 门（非 admin 403），前端读不到上限值；双层（预检 + 422 兜底）已覆盖 AC15 交互。备选：假设成员可读 settings 端点（自创契约，联调劈叉风险）
- [2026-12-28] 决策：新建态文件区不可用（提示「保存凭据后可上传文件」）。理由：文件端点需 credentialId，先保存再编辑上传
- [2026-12-28] 决策：挂靠下拉列项目内连接（全量底表过滤），不受搜索过滤影响。理由：挂靠选项集应稳定

**Deviations**
- 凭据 tab 新建按钮放面板 toolbar（原型在 App header 右侧）。理由：内聚面板、不动 header 布局；AC14 只要求「新建入口」存在
- 任务纪律「每任务号一 commit」调整为 3 个 commit（3.1–3.4 代码一个 / 3.5 一个 / 3.6 一个）。理由：3.1–3.4 交叉于同一批文件（App.tsx 单文件承载双 tab+chips+Modal 宿主），hunk 手术在 CRLF Windows 环境风险大；文件所有权=commit 边界纪律

**Tradeoffs**
- 揭示后「隐藏→再揭示」重复调端点 = 重复审计行：接受。每次显式揭示动作一条审计符合 spec 口径，且与原型交互一致
- CredentialsPanel 恒显「项目通用」挂靠徽章（恒值列）：接受，对齐原型 cred-table；连接名映射分支经测试验证不可达后已删（死代码）
- CREDENTIAL_TYPE_ICONS 放 constants.ts（.ts 文件含组件引用）而非 Icons.tsx：react-refresh only-export-components 规则约束 tsx 文件，constants.ts 不受限

**Open questions**
- [ ] 端点 URL 为前端起草（/credentials?projectId= / POST /credentials/:id/files / GET .../files/:id/download / POST .../reveal），批次 C 联调对齐后端真实路由
- [ ] fileLimitMb 预检来源：批次 C 若接 settings GET（admin 视角）或后端提供成员可读上限端点，在 App 传入即可，Modal 已就绪
- [ ] useCredentials 响应形状（data 壳数组 vs 分页）需联调确认
- [ ] 编辑中途上传/移除文件即时生效不随「取消」回滚（文件端点直连语义），审查时确认接受度

## [2026-12-28] 批次 B 审查关卡 B 修复（needs-rework → 已修，commit 544daad）

**Design decisions**
- [2026-12-28] 决策：端点契约以批次 A 工作树实现为准（嵌套 /projects/:id/credentials + base64 JSON 上传 + 下载无 /download 后缀），hooks 变量参数携 projectId。理由：审查 B1 实锤联调必 100% 不可用；「契约锚点从实现形状推导」惯例的正向应用（全绿 mock 测试掩盖了错位——mock 的恰是错误层）
- [2026-12-28] 决策：编辑态类型 tile 全 disabled + aria-disabled + title 提示（B2）。理由：UpdateCredentialRequest 无 type 字段，改 type 静默无效；后端另行加 payload.type===current.type 双保险（lead 知会）
- [2026-12-28] 决策：揭示后空值字段「（未设置）」+ 无揭示钮（M4）泛化到全部类型（PRIVATE_KEY 无口令同样受益），不特判 CLIENT_PACKAGE

**Deviations**
- 无（按修复单逐条落）

**Tradeoffs**
- 上传进度语义变为 base64 body 字节（≈133% 文件字节）：可接受，仍是真进度非假进度条；浏览器侧无「解码后字节」进度概念
- M6 方向键导航未做完整 roving tabindex 状态机（focus 转移 + tabIndex 切换即满足审查要求）

**Open questions**
- [x] ~~端点 URL 为前端起草~~ ✅ 已消解（审查 B1 对齐批次 A 实现为准）
- [x] ~~useCredentials 响应形状需联调确认~~ ✅ 已消解（后端 listCredentials = { success, data: CredentialDetail[] } data 壳数组，与前端假设一致）
- [ ] fileLimitMb 预检来源不变（后端 maxMb 端点在 /admin/settings/credential-file-max admin 门，批次 C 决定是否接 App）
- [ ] 编辑中途上传/移除文件即时生效不随「取消」回滚——审查未提异议，视为接受

### 批次 A 落盘记忆（供审查关卡 A 与后续批次）
- **Express 5 app.use 参数路径坑（新）**：`app.use('/路径/:参数', middleware)` 的参数段永不匹配（pillarjs/router 对 use 路径仅前缀匹配）——大 body 专属 parser 必须函数式条件挂载（正则判 req.path）。已被 25MB 真实 body 集成测试抓出（413 假故障假绿链），静态断言锁死形态。
- **Prisma Bytes Uint8Array 陷阱**：driver adapter 下 Prisma 读出的 Bytes 是 Uint8Array 非 Buffer——`toString('utf8')` 语义变为数字 CSV（decryptBuffer 下载 500 实锤）；Buffer.isBuffer 分支 + 零拷贝 Buffer.from(data.buffer, byteOffset, byteLength) 兜底。
- **审计程序化落行**：揭示/下载响应含机密或为二进制流，auditMiddleware envelope 通道会把机密塞进 detail.after——对齐 adminRoutes.writeSystemAudit 先例，service 导出 writeCredentialAudit。
- **worker_threads 内存探针干扰**：vitest threads 池下 process.memoryUsage().heapUsed > rss 倒挂（isolate 统计口径），OOM 排查时探针读数不可靠；独立 node 脚本复现是干净的判据。
- **supertest 大 body 假故障链**：send 大 JSON 串 heap 放大 ~870MB/次（fast-safe-stringify），141MB 直接 OOM/RST/超时三连——大 body 用 http.request + listen(0) + Connection: close 配方（server.close 回调等 keep-alive 连接，helper 里 return 前必须 await close——死代码 return-后-await 坑）。

## [2026-12-29] 凭据保管库合流收官 ✅

PR #99 合流（CI success 52458153945 零 flaky），openspec archive 完成（specs/credential-vault 9 Requirement 定版）。全程：spec（地图 #84）→ 三批次实施 + 三道独立审查关卡（各一轮 needs-rework→修复→pass，抓出 IDOR blocker/契约全量错位/归档缺口等 17 项 findings）→ 5.5 真机走查 PASS。backlog 尾巴：#98 导入 size 自报绕过；审查 A 两 nit 留档。经验教训：路由层 gate 静默失效走服务层校验；mock 必须按生产行形状；全绿自测 ≠ 无缺陷（独立审查三度实证）。
