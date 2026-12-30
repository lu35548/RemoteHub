# Phase2 Backlog（前端迁移期悬置项收编）

**创建**: 2026-08-31（T12 收官后对 #1–#13 执行期遗留 OQ 的审计产物）
**作用**: 前端迁移（等价迁移纪律，ADR-0001）期间显式推迟的功能缺口/UI 怪癖/工程项的集中归档，**phase2 开工输入**。来源为 `implementation-notes.md` 各票 section（编年体散文，不再作权威载体）。
**粗粒度 4 类不在此重复**：members 管理 UI / 高级连接功能金矿（clone/tag 过滤/统计/最近访问/协议元数据）/ 分页 UI·移动端·国际化 / `backend/` 目录处置——见 `2026-08-25-frontend-migration.md` Out of Scope 与 phase2 design 对应章节。

## 开工前查证（P0 之前，半小时级）

- [x] ~~**JWT secret 持久性**（T10 观察）~~ ✅ 已查证**非 bug**（2026-08-31，diagnosing-bugs 流程）：refresh token 非 JWT（随机 token + hash 查 session 表，`authService.ts:34,143-144`），refresh 链路不经过 JWT_SECRET；两处 `.env` secret hash 一致且 `requireEnv` fail-fast 无随机 fallback；DB named volume 持久。动态判定：登录拿未消费 token → `--force-recreate` backend → health 恢复后 refresh **200**。T10 观察系双栈 cookie 串扰伪影（refresh 轮换撤销旧 token 被误记为重建失效，notes T10 上一行即串扰记录）。

## 按承接位置归类（13 项）

### §19 前端——用户可感知缺口

> **2026-12-30 划账**：本节 12 项经 #87 全域盘点逐项实证已完成（9 项直接落地 + Zap 链路经 #58 演进消解），双源漂移就此清账。逐项证据见下。

- [x] ~~编辑换项目（跨项目移动连接）~~ ✅ **#44** 落地（目标项目写权校验在案，connectionService.ts:57 注释锚点；requiredVpnId 跨项目处理由提交时警示兜底演进为 #90 独立票跟踪过滤缺口）
- [x] ~~编辑密码清空交互~~ ✅ **#44** 同票落地
- [x] ~~假重置按钮换真~~ ✅ **#29** 密码重置域落地（批 1 #28+#29 合流）
- [x] ~~用户列表超 100 静默截断~~ ✅ **#49** 分页落地
- [x] ~~改密后 toast 加「请重新登录」预告~~ ✅ **#29** 同票落地（改密撤 session 契约不变）
- [x] ~~input name/autocomplete a11y issue~~ ✅ **#55** 落地
- [x] ~~setup Modal「暂不配置」文案与行为不符~~ ✅ **#58** 连带砍除（frontend src 已无 RdpSetup/showRdpSetup 残留，#87 实证）
- [x] ~~copyTarget 魔法串重构~~ ✅ **#52** 收敛（constants.ts:48 注释在案）
- [x] ~~favicon.ico 404~~ ✅ P0-7 以 `favicon.svg` 解决（页面 link 声明，浏览器不再请求 .ico，#24 路径 6 复验 console 零 404；commit 9d8cc1e）

### 安全/审计（批 13a OQ 大裁决立项，2026-11-13）
- [x] ~~**mfa 二段流审计口径**~~ ✅ **#59** 落地（2FA 爆破可见性 + mfaPending 语义修正，批 13a 立项 → #59 兑现）
- [x] ~~**Zap「配置直连」引导链路砍除**~~ ✅ **经 #58 演进消解**（2026-12-30 核验）：链路三个特征符号 triggerRdpProtocol/isRdpReady/showRdpSetup 全库零残留；`downloadRdpFile` 经 #58 迁移为真实下载路径在用（批 8 修正文案 → 下载成为真行为，矛盾不再存在——「砍除」的前提已消失）。grep 复核 packages/frontend/src 零命中。

### 部署/工程
- [x] ~~nginx index.html 显式 no-cache 头~~ ✅ #24 验收修复补 `location = /index.html` 规则（commit 00901e5，`/` 与 `/index.html` 双命中，assets immutable 不变）
- [x] ~~nginx `proxy_pass` DNS resolver 方案~~ ✅ **#52** 落地（docker/nginx.conf:32 resolver 配置在案，#87 实证）
- [x] ~~CI actions v4 → v5 升级~~ ✅ **#52** 落地（actions 浮动 @v7，#87 实证）

## 处置纪律

- 完成一项划一项并注 commit；此后新悬置项入此清单，不再散落 notes。
- 归类是建议非承诺——phase2 立项时按实际模块边界重新归并。
