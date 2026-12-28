# 凭据单父挂载、随连接级联删除与文件入库

「凭据存储泛化」spec（wayfinder 地图 [#84](https://github.com/lu35548/RemoteHub/issues/84)，2026-12-28 grilling 定案，spec 未实现）：凭据（Credential）是独立于连接的机密条目实体，采用**单父挂载**——`projectId` 必填 + `connectionId` 可选（项目通用凭据 / 连接独有附加凭据两种挂法），不做多对多；附加凭据随其连接**级联删除**，不自动脱离；客户端包类凭据的文件**入 SQLite BLOB**（单文件上限管理员可配 + 硬顶护栏），不落磁盘目录。

## Considered Options

- **多挂载**（一凭据挂多连接）→ 否：需共用时提升为项目通用凭据，语义天然成立，模型保持单父最简。
- **SetNull 自动脱离**（requiredVpnId 先例）→ 用户拍板级联删除：「独有附加」语义随主消亡；误删风险靠删除确认框警告「将同时删除 N 条附加凭据」+ 审计 + 备份兜底。
- **磁盘文件存储** → 否：打破「备份 = 备 SQLite 单文件」的一致性；超限大安装包走下载链接字段而非文件。

## Consequences

- 管理员可配上限需要新增系统设置存储（现 schema 无 settings 表），最小形 + 硬顶护栏。
- 揭示权限沿用远程密码口径（viewer 仅元数据，owner/editor + admin 揭示 + 每次审计）。
