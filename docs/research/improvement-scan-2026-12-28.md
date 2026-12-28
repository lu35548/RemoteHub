# 全域改进点盘点（研究票 #87 findings）

- **日期**：2026-12-28
- **票**：lu35548/RemoteHub#87（wayfinder:research，Part of #84 地图次级主线）
- **范围**：凭据存储泛化主线**之外**的全域改进候选（凭据泛化本身已由 #84 决策基线立项，本文不重复提案）
- **方法**：三源扫描——①GitHub issues（open 全量 4 张均为 wayfinder 票 #84–#87，closed 近 50 张核对避免重复提案）；②仓库根 `implementation-notes.md`（顶部活跃 OQ 清单 + 各批次 section 未勾项）与 `docs/`（deploy.md、phase2-backlog.md、runbook）；③代码坏味道（TODO/FIXME/HACK 全量 grep、测试覆盖面比对、批 13b 挂账 nit 抽查）。

---

## 一、UX 组

| # | 候选 | 证据 | 优先级 | 理由 |
|---|------|------|--------|------|
| 1 | **VPN 下拉未按目标项目过滤**（编辑连接时可见其他项目的 VPN 选项，选错靠 #44 提交时警示兜底） | notes 批 9 section OQ（无后续裁决标注）；批 9 真机复现实录「T11 编辑可见 P010 的 VPN 选项，警示兜底设计正是为此」 | **高** | 唯一真机复现的用户可感知缺口；顺序耦合（先选项目再拉选项）是已知实现阻力，需一次裁决 |
| 2 | **保存失败 toast 细粒度错误码消息未透传** | `packages/frontend/src/App.tsx:232`（「无法写入项目数据」）与 `:322`（「无法写入连接数据」）为 App 层统一文案；同文件 `:284/:299/:310` 归档/恢复/复制路径已用 `errMsg(err, …)` 透传——半改进状态 | 中 | CONN_004/VAL_001/PROJ_002 细节丢失，用户无法区分「名重复」与「项目归档」；同文件已有 helper，补齐成本低 |
| 3 | **VPN 被依赖侧 CONN_004 提交前无预检警示**（依赖侧有 alert 预检，被依赖侧保存后才 409） | notes 批 9 section OQ「与依赖侧不对称；前端列表项无 dependents 数据」 | 中 | 双向不对称的交互债；需 dependents 数据进列表 API 或接受现状，先裁决再动手 |

## 二、安全组

| # | 候选 | 证据 | 优先级 | 理由 |
|---|------|------|--------|------|
| 4 | **compose 栈卷库遗留 2FA 用户核查**（批 16 前版本可能制造过 enabled+secret=null 用户） | notes 批 17 section 唯一未勾 OQ：「compose 栈卷库（sqlite-data 卷）有否同态遗留用户：本机 Docker daemon 未运行无法核查」；批 17 决策自述该态「若被当单因子放行……安全语义更危险」 | **高** | 一次性核查任务（admin mfa-reset 或按同语义直改），成本低、拖久风险是部署环境静默带着已知危险态 |
| 5 | **ENCRYPTION_KEY 无轮换机制**（「一次性设定后永不可换」） | `docs/deploy.md:28` §2 表格明示；无旧 key→新 key 重加密迁移脚本 | 中 | key 疑似泄露时只能弃库重建；#84 凭据泛化落地后机密资产面放大，但本候选独立成立（存量 `Connection.encryptedPass` 同在其覆盖面），属 #84 邻接不重叠 |

## 三、运维 / 部署组

| # | 候选 | 证据 | 优先级 | 理由 |
|---|------|------|--------|------|
| 6 | **backend 发版 API 中断数十秒**（单实例无零停机更新） | `docs/deploy.md:56` §5 自述「backend 重启期间 API 短暂中断数十秒」 | 中 | 内网自用可容忍但每次发版全量瞬断；候选=nginx upstream 双实例 health-gated 摘流，或先接受现状挂票备案 |
| 7 | **备份同宿主单卷，无异地副本自动化** | compose `backup-data` 卷保留 30 份与主库同宿主（`docs/deploy.md:61` §6）；灾难恢复链已有 runbook（`docs/backup-restore-runbook.md`，#60 已修订 WAL 清理） | 中低 | 宿主机盘损 = 主库与 30 份备份全灭；runbook 手动下载是现有人工兜底，增强=rclone/S3 定期外送或发版后提醒人工带走 |

## 四、性能组

（最薄的一组——无实测热点，如实呈现）

| # | 候选 | 证据 | 优先级 | 理由 |
|---|------|------|--------|------|
| 8 | **useGlobalConnectionStats 项目视图恒查**（非全局视图也发请求） | `packages/frontend/src/App.tsx:165` 无条件调用，`:555` 才按 `activeProjectId` 分流消费；批 13b 挂账「useGlobalConnectionStats 项目视图恒查——随下批顺手」未还 | 低 | react-query staleTime 5 分钟缓冲 + 内网量级，收益小；顺手票级 |

**正面事实（不立项，记录备查）**：`prisma/schema.prisma` 17 处 `@@index` 覆盖全部外键/action/createdAt/resource 查询面；`/admin/stats/performance` 性能监控端点已有——无实测热点前不做预防性优化。

## 五、架构 / 工程卫生组

| # | 候选 | 证据 | 优先级 | 理由 |
|---|------|------|--------|------|
| 9 | **phase2-backlog.md 划账（双源漂移已实锤）** | `docs/superpowers/specs/phase2-backlog.md` 13 项中 ≥9 项已完成未划：编辑换项目/密码清空→#44、假重置换真+改密 toast→#29、用户列表截断→#49、a11y→#55、setup Modal→#58 连带砍除（frontend src 已无 RdpSetup/showRdpSetup 残留）、mfa 审计→#59、copyTarget→`constants.ts:48`（#52 收敛注释在案）、nginx resolver→`docker/nginx.conf:32`、CI actions→浮动 @v7（#52） | **高** | 违反自家 backlog 对账纪律（批 13a「两源漂 3 个月」memory 在案——OQ 勾销≠开票的反向：票做了 backlog 没划）；半小时级文档卫生，防旧账被误当未做 |
| 10 | **updateConnection 前置检查 TOCTOU 无事务** | notes 批 9 OQ「窗口毫秒级，$transaction 包裹属热路径结构改动，回归面大于收益」——挂账原样，无裁决 | 低 | SQLite 单写者串行兜底，最坏后果是中间态错误消息不精确；维持现状也该补一条裁决标注 |
| 11 | **WS 单实例内存态房间**（多副本扩容需 adapter 改造） | wsServer 进程内房间管理（批 4 WS 管道基建形态，`packages/backend/src/ws/`） | 低 | 当前单机 compose 形态非痛点；扩容信号（多副本需求）出现再立项 |
| 12 | **frontend 测试稀疏点：`api/mfaPending.ts` 无测试** | frontend 32 个测试文件覆盖下，无测试源文件多为纯展示件（Icons/LoadingStates/ProjectIcons）；唯一关键路径缺口是 `api/mfaPending.ts`（登录二段流 mfaStage 暂存） | 中低 | 登录关键路径，改动时无回归网；补一个暂存/清除契约小测即可 |
| 13 | **批 13b 挂账 nit 清理包** | `packages/frontend/src/pages/AdminProjectsPage.tsx:11` 局部 `PAGE_SIZE = 100` 与 shared MAX_PAGE_SIZE 同值异源；ProjectMenuItem 函数体内定义（批 13b 挂账清单） | 低 | 零行为风险顺手项，随任一下一批次带掉 |

## 正面事实：代码坏味道扫描近乎全绿

- **TODO/FIXME/HACK 全量 grep 零真实债务**：`packages/` 下唯一命中是测试文件里作为非法枚举值的字符串 `'HACK'`（auditService.test.ts:99/:184、audit.api.test.ts:105）与 MFA 验证码 placeholder `XXXXX-XXXXX`——无一处真实技术债注释。
- 测试面密度高：backend 58 个测试文件（单测+集成全覆盖），frontend 32 个。

## 排除与边界说明

- 凭据存储泛化本体（Credential 实体/加密边界/揭示权限/BLOB/settings 表）→ #84 决策基线，不在本清单。
- ENCRYPTION_KEY 轮换（候选 5）与 #84 相邻（凭据资产面放大）但机制独立，标注入清单备用户裁决。
- notes 行 344/1660/1689 的未勾 `- [ ]` 经核对为历史 section 流程清单滞后（对应票 #50/#68 均已 closed），非活跃项，并入候选 9 的划账范畴。

## Top 3 高优先（一句话各带理由）

1. **VPN 下拉按目标项目过滤**——唯一真机复现的用户可感知缺口，警示兜底是补丁不是修复。
2. **compose 栈卷库遗留 2FA 用户核查**——批 17 唯一未勾 OQ，潜在「单因子放行」危险态的一次性核查，成本极低。
3. **phase2-backlog.md 划账**——9/13 已完成未划的活双源漂移，防旧账误判，半小时收口。

## 复核方式（证据抽查）

- 候选 1/3/10：`grep -n "VPN 下拉\|CONN_004 预检\|TOCTOU" implementation-notes.md`（批 9 section，无裁决标注）
- 候选 2：`App.tsx:232,322` vs `:284`（同文件两种文案策略并存）
- 候选 4：`grep -n "compose 栈卷库" implementation-notes.md`（批 17 section 未勾 OQ）
- 候选 5：`deploy.md:28`
- 候选 8：`App.tsx:165`
- 候选 9：逐项对 phase2-backlog.md 与上表票号/文件证据
- 候选 13：`AdminProjectsPage.tsx:11`
