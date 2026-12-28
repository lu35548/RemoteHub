# 远程控制软件「Web 一键直连」能力调研(2026-12-28)

为 RemoteHub「Web 应用点按钮 → 唤起远程控制客户端 → 自动填充识别码+验证码/密码 → 自动连接」需求做的技术调研。调研对象:向日葵 Sunlogin / ToDesk / TeamViewer / AnyDesk / RustDesk。查证方式:厂商官方文档与开源仓库源码为主(主源),中文社区/博客为线索并做交叉验证;网络检索工具为 web-search-prime + webReader + zread(GitHub 源码直读),RustDesk 源码经 curl 抓取 master 分支 `flutter/lib/common.dart` 逐行核对。

**一句话结论:RustDesk 是唯一官方支持「URL 直带密码自动连接」且全平台可用的目标;ToDesk 有社区双源证实的等价能力但无官方文档;AnyDesk/TeamViewer 官方 scheme/CLI 只能唤起或需本机启动器;向日葵无公开直连能力。**

---

## 结论总表

| 软件 | 官方 URI scheme | scheme 能带密码? | 命令行带凭据 | 可行性分级 | 关键来源 |
|------|----------------|----------------|-------------|-----------|---------|
| **RustDesk** | `rustdesk://`(官方,源码级) | **能**(`?password=`) | `--connect <id> --password <pwd>`(同源码路径) | **可直接一键(带凭据)** | [源码 flutter/lib/common.dart#L2274](https://github.com/rustdesk/rustdesk/blob/master/flutter/lib/common.dart) |
| **ToDesk** | `todesk://connect&<id>&<pwd>`(社区双源,无官方文档) | **能**(& 拼接) | `ToDesk.exe -control -id <id> -passwd <pwd>` | **可直接一键(带凭据)**,证据等级中(需实测) | [escapelife](https://www.escapelife.site/posts/c8684bc1.html) + [zzbaike](https://www.zzbaike.com/23313.html) 双源一致 |
| **TeamViewer** | 无官方文档化 scheme(protocol-launcher 审计亦确认) | — | `TeamViewer.exe -i <id> -p <pwd>`(官方) | **仅本机 CLI 启动器**(纯 Web 不可一键) | [官方 KB](https://www.teamviewer.com/en-us/global/support/knowledge-base/teamviewer-remote/for-developers/command-line-parameters/) |
| **AnyDesk** | `anydesk:<id>`(官方,[URL handler 文档](https://support.anydesk.com/docs/url-handler)) | 否(仅 ID) | `echo <pwd> \| anydesk <id> --with-password`(官方,stdin 管道) | **可唤起但需手动输密码**;配本机启动器可全自动 | AnyDesk 官方 support 两页 |
| **向日葵** | 未检索到官方 scheme | — | 未检索到发起远控的 CLI;官方明示 Linux 命令行版「不支持发起远控」 | **无能力**(仅账号体系内 Web 主控端) | [官网下载页](https://sunlogin.oray.com/download/linux) 明示 CLI 不支持发起远控 |

---

## 1. RustDesk —— 本调研最佳目标

### 官方能力(源码级确认)

RustDesk master 分支 `flutter/lib/common.dart` 的 `handleUriLink()` / `urlLinkToCmdArgs()` 是官方 URL scheme 的权威定义,支持:

**URI 格式**(common.dart `urlLinkToCmdArgs`,L2422-2503):
- `rustdesk://<connect-id>` —— 直接按 ID 发起远程桌面
- `rustdesk://<connect-id>/r` —— `/r` 后缀
- `rustdesk://<connect-id>/r@<server>` —— 指定中继/ID 服务器
- `rustdesk://connection/new/<id>` —— 旧版兼容格式
- `rustdesk://connect/<id>`、`rustdesk://file-transfer/<id>`、`rustdesk://view-camera/<id>`、`rustdesk://port-forward/<id>`、`rustdesk://rdp/<id>`、`rustdesk://terminal/<id>` —— 指定会话类型

**query 参数**(L2505-2561,**桌面端 URL query 的 `password` 会被转成 `--password` CLI 参数自动连接**):
```dart
// flutter/lib/common.dart L2550-2561
List<String> args = List.empty(growable: true);
if (command != null && id != null) {
  args.add(command);
  args.add(id);
  var param = queryParameters;
  String? password = param["password"];
  if (password != null) args.addAll(['--password', password]);   // ← 密码自动连接
  if (requestApproval) args.add('--request-approval');
  String? switch_uuid = param["switch_uuid"];
  if (switch_uuid != null) args.addAll(['--switch_uuid', switch_uuid]);
  if (param["relay"] != null) args.add("--relay");
  return args;
}
```
- **`?password=<pwd>`** —— 桌面端转 `--password` 参数;移动端(isMobile 分支,L2519-2547)直接 `connect(context, id, password: password)`。**两端都实现密码自动填充连接**。
- **`?key=<pubkey>`** —— 携带自建服务器公钥(拼入 ID)
- **`?relay`** —— 强制走中继
- **`?switch_uuid=`** —— 会话切换
- **`?request-approval=true`** —— 「请求审批」登录模式;启用时 password 被主动丢弃(L2507-2510),被控端人工确认代替密码
- 另有 `rustdesk://config/...`(下发服务器配置)、`rustdesk://password/<pwd>`(设置**被控端**永久密码,仅移动端,且需自定义客户端打开 `allow-deep-link-password` 开关,默认关)

**CLI 等价形式**(同一解析路径):`rustdesk.exe --connect <id> --password <pwd>`;`--play`、`--file-transfer` 等同理。

**安装即注册**:Windows 安装版自动注册 `rustdesk://` handler(1.2.x 曾因注册表 `%0`/`%1` 占位符问题断过,见下文第三方方案;现版本正常)。

### 第三方方案

- GitHub Discussion [rustdesk/rustdesk#5299](https://github.com/rustdesk/rustdesk/discussions/5299):RMM 厂商用户已把 `rustdesk://<id>` 嵌入 RMM 的 URL action 生产使用(dinger1986:「I use it via a url action on an rmm」);william-bohannan 给出 Windows 注册表修复分支(HKCR\rustdesk\shell\open\command 用 `%1`);2024-04 有用户问「能否 URL 带密码」,10 赞、无官方回复——**当时桌面端不支持,现源码已实现**(见上),该疑问已被新版本回答。
- 无需额外 launcher 库:标准 `<a href="rustdesk://<id>?password=<pwd>">` 即可。

### 安全边界

- **密码明文进 URL**:会出现在浏览器历史、Web 服务端访问日志(若 URL 由服务端生成并输出到页面)、以及唤起后 `rustdesk.exe --connect <id> --password <pwd>` 的**本机进程命令行**中(任务管理器/WMI 可见)。RemoteHub 落库的密码字段等同暴露面。
- `?request-approval=true` 模式不传密码、改为被控端人工确认,是低暴露替代。
- scheme handler 攻击面:任意网页可放置 `rustdesk://` 链接诱导唤起客户端(浏览器首次会弹「打开 RustDesk?」确认);`rustdesk://password/<pwd>` 理论上可被诱导页用来**改被控端密码**,官方默认关闭且仅限自定义客户端 opt-in,风险受控。

---

## 2. ToDesk —— 能力接近 RustDesk,但证据为社区双源

### 官方能力

ToDesk 官网/FAQ **未公开文档化**任何 URL scheme 或 CLI。能力来自两个相互独立的社区来源,参数表完全一致:

- [Escape 博客(2022-03)](https://www.escapelife.site/posts/c8684bc1.html):「ToDesk 支持通过命令行参数调用,暂时仅支持 Windows 3.0.1 或更高版本」
- [站长百科(2023-10,更新 2024-12)](https://www.zzbaike.com/23313.html):「暂时仅支持 ToDesk for Windows 4.0.0 或更高版本」

**URL scheme**(两源一致):
```
todesk://connect&<设备代码>&<密码>
示例:todesk://connect&123456789&a12345
```
两源均标注为「浏览器快速发起一个远程连接(示例)」。

**CLI**(两源一致):
```
ToDesk.exe -control -id 123456789 -passwd a12345
```
站长百科补充关键限制:「**仅支持设备列表里已解锁设备发起控制**」——即被控设备需已出现在控制端账号设备列表(或已通过安全密码解锁)。其余参数:`-getid`(取本机设备代码)、`-setpasswd`(设安全密码)、`-status`、`-version`、`-autostart`、`-user <邮箱> -passwd <pwd>`(登录)、`-setproxy`、`-exit` 等,均为被控端/客户端配置类。

### 第三方方案

未检索到专门的 launcher/deep-link 开源项目;渗透测试类文章(阿里云、腾讯云开发者社区)反向证实 CLI 参数存在(`-getid`、`-setpasswd`)。

### 安全边界

- 密码明文进 URL 与 `-passwd` 命令行(进程列表可见),暴露面同 RustDesk。
- scheme 未官方文档化意味着**无兼容性承诺**:版本升级可能静默变更格式;上线前必须用目标版本实测。
- 「仅设备列表已解锁设备」限制使纯第三方 Web 应用的一键场景依赖控制端账号登录态,自动化程度受约束。

---

## 3. TeamViewer —— CLI 官方带凭据,scheme 无官方文档

### 官方能力

官方知识库「Command line parameters」(最后更新 2026-07-21)明示 Windows 完整客户端支持:

```
TeamViewer.exe -i <ID> -p <PASSWORD>            # 远程控制
TeamViewer.exe -i <ID> -p <PASSWORD> -m fileTransfer
TeamViewer.exe -i <ID> -p <PASSWORD> -m vpn     # VPN 模式
TeamViewer.exe -i <ID> -b <BASE64 密码>          # --passwordb64
```
- `-q <N>` 质量、`-a <N>` 访问控制(0 全权/1 全确认/2 仅观看)可附加。
- 密码省略时:**优先用已配置的 Easy Access**,否则弹密码框。
- 官方原文:「The full version of TeamViewer on Windows can run command line parameters that initiate a session to a remote device using a pre-set ID, password, and connection mode.」
- 免费版限制:QuickSupport/Host 模块不支持 `-i` 发起连接,需完整客户端(且商业用途检测较严格)。

**URL scheme**:官方知识库/社区/API 页面均未提供可构造的 URL scheme 语法页。第三方审计([protocol-launcher 项目 URL_SCHEME_OFFICIAL_APP_CANDIDATES.md](https://github.com/zhensherlock/protocol-launcher/blob/main/URL_SCHEME_OFFICIAL_APP_CANDIDATES.md))同样结论:「I did not find a maintained official URL-scheme grammar page」。社区流传的 `teamviewer8://` 无官方文档背书。

### 第三方方案

- 官方路线是 **TeamViewer API**(Management Console + 脚本 token / OAuth):创建 session 分享链接,由对方点击入会;这是「对方装客户端」的邀请式流程,非「本机自动连」。
- 第三方集成(Halo、Relution 等)走的都是 API + 设备列表,不是本地 scheme。

### 安全边界

- `-p <pwd>` **明文密码直接进进程命令行**,任务管理器/审计工具可读;`-b` 仅 Base64 编码,不构成保护。
- TeamViewer 对 `-p` 的存在本身说明官方接受 CLI 凭据传递,但纯 Web 场景必须经本机启动器(Electron/本地服务)转调 CLI,启动器自身成为凭据落地点。

---

## 4. AnyDesk —— 官方 scheme 只带 ID,CLI 密码走 stdin

### 官方能力

**URL handler**(官方专页「Set up URL handlers in AnyDesk」,平台 Windows/macOS 6.3.1+/Linux):
```
anydesk:<anydesk-id-or-alias>          # 标准客户端,例 anydesk:123456789
anydesk:user@namespace                  # 带 namespace
anydesk-<prefix>:<id>                   # 自定义客户端(my.anydesk I)
anydesk:AnyDesk-ad_<prefix>:<id>        # 自定义客户端(my.anydesk II)
```
官方原文明确目标场景就是 Web 集成:「If you use a web-based support dashboard, you can collect customer AnyDesk IDs through a form... When the IT agent clicks the link, AnyDesk opens and starts the session immediately」——**但 URL 不支持携带密码参数**,连接时仍需输 Unattended Access 密码或对方确认。需客户端已安装。

**CLI**(官方「Command-line interface for Windows」,更新 2026-08-06):
```
anydesk.exe <ID/Alias>                              # 唤起并请求连接
echo <password> | anydesk.exe <ID/Alias> --with-password   # stdin 传密码,自动连接
anydesk.exe <ID/Alias> --file-transfer --full-screen --plain
```
- `--with-password` 的密码经 **stdin 管道**传入,不进命令行参数——进程列表不泄露,是五款软件里凭据传递最干净的 CLI 设计。
- 另有 `--set-password`(设被控端无人值守密码)、`--get-id`、`--get-alias`、`--get-status` 等配置类命令。

### 第三方方案

官方 my.anydesk 管理控制台 Clients 页「Connect」按钮即用 URL handler 唤起;未检索到必需的第三方 launcher。

### 安全边界

- `anydesk:<id>` URL 无凭据,泄露面最小。
- CLI 密码走 stdin,不进进程列表;但密码仍需经启动器进程的内存/脚本文件,启动器脚本(如 .bat)不得落盘明文。
- scheme 同样可被任意网页诱导唤起(首次浏览器确认框缓解)。

---

## 5. 向日葵 —— 无公开直连能力

### 官方能力

- **未检索到任何官方 URL scheme**(`sunlogin://`、`oray://` 均无官方或可靠社区证据)。
- **CLI**:Windows 端无公开的「发起远控」命令行参数;Linux 命令行版官方下载页明示「**命令行版本不支持发起远控**」。
- 官方远控入口 = 账号体系:客户端设备列表、手机 App、以及**Web 主控端**(官网登录账号 → 浏览器直接远控,[官网说明](https://sunlogin.oray.com/news/2135.html))。Web 主控端依赖向日葵账号登录态与设备绑定,不对外暴露带凭据的 URL。
- 渗透类文章(向日葵识别码/验证码提取、历史 RCE CVE-2022-45471 等)是本机配置读取与漏洞利用,与「第三方应用一键直连」无关,且反向说明其凭据不开放。

### 第三方方案

未检索到 launcher/deep-link 项目;protocol-launcher 审计清单亦未收录向日葵。

### 安全边界

不适用(无能力)。若强行做,只能走本机 UI 自动化(模拟键鼠填识别码),脆弱且与反作弊/许可冲突,不推荐。

---

## 6. 对「Web 应用一键直连」的总体可行性与建议

### 可行性排序

1. **RustDesk —— 唯一推荐立项**。`<a href="rustdesk://<识别码>?password=<验证码>">一键远程</a>` 一行即可跑通全流程,桌面+移动端源码级支持,开源可审计,自建服务器场景还可用 `?key=` 携带公钥。配合 RemoteHub 的设备档案(识别码+验证码字段)即可实现真正的「点按钮 → 自动连接」。
2. **ToDesk —— 二期备选**。`todesk://connect&<id>&<pwd>` 语法已双源证实,但无官方文档、有「设备列表已解锁」限制,且国内用户基数大值得一期跟进验证:用真实客户端实测 Windows 各版本(≥4.0.0)通过后再立项。
3. **AnyDesk —— 降级支持**。Web 端只做「唤起+自动填 ID」,提示用户手动输密码;若 RemoteHub 未来做本地伴侣进程,可用 `--with-password` stdin 模式补全自动。
4. **TeamViewer —— 仅本机启动器路线**。官方 CLI 能力完整但纯 Web 无法一键;除非做 Electron/本地服务启动器,否则不建议投入。
5. **向日葵 —— 不投入**。无公开接口,唯一路线是引导用户打开向日葵 Web 主控端手动操作(仅复制识别码/验证码的辅助交互)。

### 推荐实现路径(RustDesk)

1. RemoteHub 设备表增加 `rustdesk_id` / `rustdesk_password`(或沿用现有验证码字段)。
2. Web 前端生成 `<a href="rustdesk://<id>?password=<pwd>">`;密码不要拼进服务端日志的 URL;按钮点击时前端拼接、不落 referrer。
3. 未安装客户端的降级提示:监听 `blur`/`visibilitychange` 粗判唤起失败,给出下载指引(与 AnyDesk 官方 dashboard 同款 UX)。
4. 安全要求:
   - 提供开关默认 `?request-approval=true` 模式(无密码泄露,被控端人工确认),密码直连模式按设备粒度授权。
   - 页面上的链接避免右键复制(URL 含密码);更稳妥是点击时由 JS `window.location` 动态构造,不在 DOM 中常驻。
   - 方案文档须写明:密码会进本机进程列表(RustDesk 桌面端转换层),评估是否接受。

### 附加发现(调研顺手记录)

- **Splashtop Business** 有官方 URI 体系(`st-business://com.splashtop.business?account=...&mac=...`、SOS 码),RemoteHub 若考虑 Splashtop 可作参考(protocol-launcher 审计收录,官方 support 文档背书)。
- Microsoft Remote Desktop(`ms-rd:`、`rdp://`)、Devolutions Remote Desktop Manager(`rdm://`)等 RDP 类工具 scheme 成熟,可作为「一键直连」交互设计的参照。

---

## 来源清单

**官方文档/源码(主源)**
1. RustDesk 源码 `flutter/lib/common.dart`(`handleUriLink`/`urlLinkToCmdArgs`,L2274-2565,master 分支):https://github.com/rustdesk/rustdesk/blob/master/flutter/lib/common.dart
2. AnyDesk「Set up URL handlers in AnyDesk」:https://support.anydesk.com/docs/url-handler
3. AnyDesk「Command-line interface for Windows」(更新 2026-08-06):https://support.anydesk.com/docs/command-line-interface-for-windows
4. TeamViewer「Command line parameters」(更新 2026-07-21):https://www.teamviewer.com/en-us/global/support/knowledge-base/teamviewer-remote/for-developers/command-line-parameters/
5. 向日葵官方下载页(Linux 命令行版「不支持发起远控」):https://sunlogin.oray.com/download/linux
6. 向日葵 Web 主控端说明:https://sunlogin.oray.com/news/2135.html
7. ToDesk 企业版「web 连接/分享链接一键控制」:https://enterprise.todesk.com/solutions/remoteSupport
8. ToDesk 官网 FAQ:https://www.todesk.com/faq/index.html

**社区/第三方(线索与交叉验证)**
9. RustDesk Discussion #5299(URL 连接实践+注册表方案+带密码诉求):https://github.com/rustdesk/rustdesk/discussions/5299
10. Escape「ToDesk 远程控制工具」(CLI 参数表,2022):https://www.escapelife.site/posts/c8684bc1.html
11. 站长百科「ToDesk 命令行参数」(2023/2024 更新):https://www.zzbaike.com/23313.html
12. protocol-launcher「URL Scheme Official App Candidates」(2026-05/06 审计,TeamViewer 无官方 scheme、Splashtop/RDM URI 收录):https://github.com/zhensherlock/protocol-launcher/blob/main/URL_SCHEME_OFFICIAL_APP_CANDIDATES.md
13. Airtable 社区「Open URL to Anydesk doesnt work」(anydesk:// 实际可用旁证):https://community.airtable.com/formulas-10/open-url-to-anydesk-doesnt-work-34212

**未能核实项**
- ToDesk `todesk://connect&` 格式:无官方文档,双社区源一致但版本覆盖范围(3.0.1 vs 4.0.0+)表述不一,需实测。
- TeamViewer `teamviewer8://` 等社区 scheme:无官方背书,未采信。
- 向日葵 Windows 客户端是否存在未公开 CLI 参数:未检索到证据,标注为「未检索到」而非「不存在」。
