// 枚举短码 → 中文显示文案（v1 enum 的文案值在 v2 拆为「机器码 + 展示层映射」）。
// 仅含 PROTOCOL：v2 的 vpnType 语义是 VPN 协议类型，与 v1 VpnType（登录方式：网页登录/客户端/L2TP）
// 是两个概念，T5 迁移 ConnectionModal.tsx 是前端唯一 .ts 文件含组件引用映射（CREDENTIAL_TYPE_ICONS）——
// react-refresh only-export-components 规则不约束 .ts 文件，故放此不放 Icons.tsx。
import type { ComponentType } from 'react';
import { KeyRound, KeySquare, FileKey, FileText, Link2, Package } from 'lucide-react';
import type { AuditAction, AuditResource, CredentialType, MemberRole, NotificationType, Protocol, VpnType } from '@remotehub/shared';

/** 六类凭据类型图标映射（add-credential-vault 批次 B；lucide 线条图标随主题），
 * 消费方：ConnectionCard chip 行 / CredentialsPanel 类型徽标 / CredentialModal 类型选择器 */
export const CREDENTIAL_TYPE_ICONS: Record<CredentialType, ComponentType<{ size?: number | string; className?: string }>> = {
  PASSWORD_PAIR: KeyRound,
  API_KEY: KeySquare,
  PRIVATE_KEY: FileKey,
  SECURE_NOTE: FileText,
  CONNECTION_STRING: Link2,
  CLIENT_PACKAGE: Package,
};

// 协议族分类（ConnectionModal/ConnectionCard 共用的领域概念）
export const PROPRIETARY_PROTOCOLS: Protocol[] = ['TODESK', 'SUNLOGIN', 'TEAMVIEWER', 'ANYDESK', 'RUSTDESK'];
export const WEB_PROTOCOLS: Protocol[] = ['HTTP', 'HTTPS'];

// 卡片/预览用的协议短名（显式表，不依赖 PROTOCOL_LABELS 文案含空格的隐式约定）
export const PROTOCOL_SHORT_LABELS: Record<Protocol, string> = {
  RDP: '桌面远程',
  SSH: 'SSH',
  VNC: 'VNC',
  HTTP: 'HTTP',
  HTTPS: 'HTTPS',
  VPN: 'VPN',
  TODESK: 'ToDesk',
  SUNLOGIN: '向日葵',
  TEAMVIEWER: 'TeamViewer',
  ANYDESK: 'AnyDesk',
  RUSTDESK: 'RustDesk',
};

export const PROTOCOL_LABELS: Record<Protocol, string> = {
  RDP: '桌面远程 (RDP)',
  SSH: 'SSH (Linux)',
  VNC: 'VNC / VDI',
  HTTP: 'Web HTTP',
  HTTPS: 'Web HTTPS',
  VPN: 'VPN',
  TODESK: 'ToDesk',
  SUNLOGIN: '向日葵 (Sunlogin)',
  TEAMVIEWER: 'TeamViewer',
  ANYDESK: 'AnyDesk',
  RUSTDESK: 'RustDesk',
};

// v1 语义（登录方式）→ v2 枚举（协议类型）的展示映射，文案自拟贴近 v1 风格（notes T5 定型）
export const VPN_TYPE_LABELS: Record<VpnType, string> = {
  SSL_VPN: 'SSL VPN（网页认证）',
  IPSEC: 'IPsec / L2TP',
  WIREGUARD: 'WireGuard',
  OPENVPN: 'OpenVPN',
  OTHER: '其他客户端',
  // 凭据保管库 spec §11：CUSTOM（客户专有客户端）；连接表单 CUSTOM→客户端包引导属批次 C（5.3）
  CUSTOM: '专有客户端',
};

// 卡片复制位目标标识 → 反馈文案表（#52 copyTarget 魔法串收敛：'host_main'/'user_row'/'pass_row'
// 散布于 ConnectionCard 的 state/JSX/handleCopy，label 原靠 target.includes('user'/'pass') 猜测）。
// 键即复制位标识，类型化后拼写错误编译期报错；文案逐键与原 includes 判定等价（行为零变化）。
export const COPY_TARGET_LABELS = {
  host_main: '地址',
  user_row: '用户名',
  pass_row: '密码',
} as const;

// #48 rev（review nit）：归档列表分页大小（App 归档查询 + 总页数计算 + Sidebar 归档区 Pagination
// 三处同值——分页正确性依赖三处一致，提为常量锁死）。值 100 与主列表/连接列表页大小一致，
// 后端 pageSize clamp 500（批 13b-A6 抬升）；主列表/连接列表的既有 100 字面量属 #49 代码，不越界改动。
export const ARCHIVED_LIST_PAGE_SIZE = 100;

export type CopyTarget = keyof typeof COPY_TARGET_LABELS;

// v1 getProtocolColor 的 default 分支（无显式 case 的协议共用紫色调）
const DEFAULT_PROTOCOL_COLOR = 'text-purple-400 bg-purple-500/10 border-purple-500/50';

// 协议 → 动作/样式统一描述表（T6：合并散布于 getActionLabel/getProtocolColor/主按钮样式的协议分叉，
// 即 T5 review 的 Repeated Switches 遗留）。actionLabel=null 表示动作随 vpnType 分叉
// （VPN：SSL_VPN 跳转登录 / 其他复制地址）；neutralAction=true 对应 v1 主按钮的
// 「复制类」中性底色判断（isProprietary || VPN 的表化）。
export interface ProtocolActionMeta {
  actionLabel: string | null;
  neutralAction: boolean;
  color: string;
}

export const PROTOCOL_ACTION_META: Record<Protocol, ProtocolActionMeta> = {
  RDP: { actionLabel: '一键直连', neutralAction: false, color: 'text-blue-400 bg-blue-500/10 border-blue-500/50 shadow-[0_0_10px_rgba(59,130,246,0.2)]' },
  SSH: { actionLabel: '打开 SSH', neutralAction: false, color: 'text-slate-200 bg-slate-700 border-slate-500 shadow-[0_0_10px_rgba(148,163,184,0.2)]' },
  // VNC：v1 handleConnect 无 VNC 分支（按钮文案「连接」、点击无动作），等价保留
  VNC: { actionLabel: '连接', neutralAction: false, color: DEFAULT_PROTOCOL_COLOR },
  HTTP: { actionLabel: '打开网页', neutralAction: false, color: DEFAULT_PROTOCOL_COLOR },
  HTTPS: { actionLabel: '打开网页', neutralAction: false, color: DEFAULT_PROTOCOL_COLOR },
  VPN: { actionLabel: null, neutralAction: true, color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/50' },
  TODESK: { actionLabel: '复制设备码', neutralAction: true, color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/50 shadow-[0_0_10px_rgba(34,211,238,0.2)]' },
  SUNLOGIN: { actionLabel: '复制设备码', neutralAction: true, color: DEFAULT_PROTOCOL_COLOR },
  TEAMVIEWER: { actionLabel: '复制设备码', neutralAction: true, color: DEFAULT_PROTOCOL_COLOR },
  ANYDESK: { actionLabel: '复制设备码', neutralAction: true, color: DEFAULT_PROTOCOL_COLOR },
  // RUSTDESK(#81):deeplink 一键直连
  RUSTDESK: { actionLabel: '一键直连', neutralAction: false, color: 'text-blue-400 bg-blue-500/10 border-blue-500/50 shadow-[0_0_10px_rgba(59,130,246,0.2)]' },
};

// v1 utils.getProtocolColor 等价迁移：改查统一描述表
export const getProtocolColor = (protocol: Protocol): string => PROTOCOL_ACTION_META[protocol].color;

// 审计枚举 → 中文标签全量表（票 #22 活动流 / P0-9 审计页筛选与表格列共用）
export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  AUTH_LOGIN: '登录',
  AUTH_LOGOUT: '退出登录',
  AUTH_PASSWORD_CHANGE: '修改密码',
  AUTH_PASSWORD_RESET_REQUEST: '发起密码重置',
  AUTH_PASSWORD_RESET: '重置密码',
  AUTH_PROFILE_UPDATE: '更新资料',
  // #59 批16：mfa 生命周期审计（2FA 爆破可见性，枚举由 shared commit 129da2c 锚定，文案不可改枚举名只调展示）
  MFA_ENABLE: '开启两步验证',
  MFA_DISABLE: '关闭两步验证',
  MFA_ADMIN_DISABLE: '管理员重置两步验证',
  MFA_VERIFY_SUCCESS: '两步验证通过',
  MFA_VERIFY_FAILURE: '两步验证失败',
  MFA_RECOVERY_CODE_USED: '恢复码使用',
  USER_CREATE: '创建用户',
  USER_UPDATE: '更新用户',
  USER_DELETE: '删除用户',
  PROJECT_CREATE: '创建项目',
  PROJECT_UPDATE: '更新项目',
  PROJECT_DELETE: '删除项目',
  // #47 shared 枚举扩展的前端标签接线（Record<AuditAction> 类型完整性强制全键；文案与后端 #47 行为对齐）
  PROJECT_ARCHIVE: '归档项目',
  PROJECT_RESTORE: '恢复项目',
  PROJECT_TRANSFER: '转让项目',
  PROJECT_COPY: '复制项目',
  MEMBER_ADD: '添加成员',
  MEMBER_UPDATE: '更新成员',
  MEMBER_REMOVE: '移除成员',
  CONNECTION_CREATE: '创建连接',
  CONNECTION_UPDATE: '更新连接',
  CONNECTION_DELETE: '删除连接',
  CONNECTION_ACCESS: '访问连接',
  SYSTEM_BACKUP: '系统备份',
  SYSTEM_RESTORE: '系统恢复',
  SYSTEM_CONFIG_CHANGE: '系统配置变更',
  SECURITY_SUSPICIOUS_IP: '可疑 IP 告警',
  // 凭据保管库（spec §10，任务 3.5）：五动作审计 label（粒度凭据级；级联删除不落 CREDENTIAL_DELETE）
  CREDENTIAL_CREATE: '创建凭据',
  CREDENTIAL_UPDATE: '更新凭据',
  CREDENTIAL_DELETE: '删除凭据',
  CREDENTIAL_REVEAL: '揭示凭据',
  CREDENTIAL_FILE_DOWNLOAD: '下载凭据文件',
};

export const AUDIT_RESOURCE_LABELS: Record<AuditResource, string> = {
  user: '用户',
  project: '项目',
  connection: '连接',
  member: '成员',
  system: '系统',
  security: '安全',
  credential: '凭据',
};

// 项目成员角色 → 中文标签（票 #40 成员弹窗；值域 = shared MEMBER_ROLES 三档，照 AUDIT_ACTION_LABELS 先例）
export const MEMBER_ROLE_LABELS: Record<MemberRole, string> = {
  owner: '所有者',
  editor: '编辑者',
  viewer: '查看者',
};

// 六类凭据模板 label/desc 不在本文件：批次 A 已在 shared CREDENTIAL_TYPE_META 集中提供
// （label/icon/desc 对齐原型 credential-ui.html:549-556 实机拍板值），前端直接消费避免双源漂移。

// 角色徽章配色（owner 金 / editor 蓝 / viewer 灰；批 13a 从 ProjectMembersModal 与
// ProjectTransferModal 双组件内联常量收敛至此，两组件 import 消费，样式值零变更）
export const ROLE_BADGE_STYLES: Record<MemberRole, string> = {
  owner: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
  editor: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
  viewer: 'bg-slate-500/10 text-slate-400 border-slate-500/30',
};

// 通知类型 → 中文标签（票 #37 通知中心；值域 = shared NOTIFICATION_TYPES 八类，照 AUDIT_ACTION_LABELS 先例）
export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  FORCE_LOGOUT: '强制登出',
  MEMBER_ADDED: '成员加入',
  MEMBER_REMOVED: '成员移除',
  MEMBER_ROLE_UPDATED: '成员角色变更',
  BACKUP_COMPLETED: '备份完成',
  BACKUP_FAILED: '备份失败',
  SYSTEM_ALERT: '系统告警',
  CONNECTION_UPDATED: '连接变更',
};
