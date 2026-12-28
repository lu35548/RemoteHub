# RustDesk 一键直连 + 全协议品牌图标(spec)

日期:2026-12-28 · 来源:用户需求+调研报告 `docs/superpowers/research/2026-12-28-oneclick-remote-launch.md`
决策:多色官方 logo(用户拍板);验收含真机视觉评估闭环(存在视觉冲突则优化 UI 排版/风格解决)

## A. RustDesk 一键直连

调研结论(rustdesk master 源码实锤):`rustdesk://<识别码>?password=<验证码>` 桌面端自动转 `--connect --password` 直连;一期不做 `?key=`(自建服务器)/`?relay`/审批模式。

### 改动面

1. **shared enums**:PROTOCOLS 加 `RUSTDESK`(应用层枚举,无 DB 迁移——protocol 列为字符串)
2. **shared protocolRegistry**:LAUNCH_ACTIONS 加 `'deeplink'`;条目 `RUSTDESK: { fields: {host required, port none, username none}, defaultPort: null, launchAction: 'deeplink', hostSemantics: 'device_id' }`(键集测试同步)
3. **backend connectionService launch**:RUSTDESK 分派→解密密码→`rustdesk://<host>?password=<encodeURIComponent(pwd)>` 按 url 形返回(`{type:'deeplink', url}`);密码缺失时返回不带 password 的 URL(客户端仍弹密码框)——降级不阻塞
4. **前端 handleConnect**:deeplink case→动态 `<a href>` click(批 8 triggerRdpProtocol 配方;不用 window.open——自定义 scheme 开新标签体验脏)
5. **前端枚举映射回扫**:PROTOCOL_SHORT_LABELS / PROPRIETARY_PROTOCOLS / 表单联动等全键 Record 跟随(批 10 教训:加键必回扫)

### 安全边界(票面注明)

验证码进 URL = 浏览器历史与客户端进程列表可见。一期按用户拍板做密码直连(体验与官方一致);RustDesk `?request-approval=true` 审批模式(不传密码,被控端弹审批)记为后续可选增强。

### 测试

- shared:注册表键集/字段校验单测(RUSTDESK 加键)
- backend:launch 集成(RUSTDESK→deeplink url+密码 URL 编码;密码缺失降级)
- frontend:handleConnect deeplink 分派单测(动态 a 构造+href 断言)

## B. 全协议品牌图标

现状:Icons.tsx ProtocolIcon 每协议手绘「风格暗示」SVG(单色 currentColor)。目标:**多色官方品牌 logo**。

### 来源策略

- simple-icons 开源库有者(RustDesk/TeamViewer/AnyDesk 等):取官方 SVG path(多色者用原色,simple-icons 单色者套官方品牌色)
- simple-icons 无者(ToDesk/向日葵等国产):浏览器抓官网 logo/favicon → 转 SVG path 内联(多色保留)
- 全部**内联进 Icons.tsx**(现状形态,零新增依赖/资源文件)

### 显示位置

ProtocolIcon 组件级替换——所有消费点(ConnectionCard 协议徽章/ConnectionModal 等)自动继承;尺寸/布局参数(className w-5 h-5)不变。

### 验收(含用户授权的调优闭环)

真机逐协议检查多色 logo 渲染 → **评估视觉冲突**(暗色卡片上多色 logo 的协调性)→ 若存在冲突,优化 UI 排版/风格解决(授权范围:卡片徽章区/图标配色的排版调优,不改功能)。

## 交付物

一票两交付(A+B),AC:
1. RustDesk 连接卡片「一键直连」→ 客户端唤起并自动连接(带凭据)
2. 十一协议卡片全部显示各自品牌 logo(多色)
3. 真机视觉评估+调优闭环完成
4. 质量门:三门全绿(基线只增不减)
