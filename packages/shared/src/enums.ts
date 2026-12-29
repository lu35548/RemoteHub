export const PROTOCOLS = [
  'RDP', 'SSH', 'VNC',
  'HTTP', 'HTTPS',
  'VPN',
  'TODESK', 'SUNLOGIN',
  'TEAMVIEWER', 'ANYDESK',
  'RUSTDESK',
] as const;
export type Protocol = typeof PROTOCOLS[number];

// 凭据保管库 spec §11：追加 CUSTOM（客户专有客户端）——连接表单选 CUSTOM 引导附加客户端包凭据
export const VPN_TYPES = ['SSL_VPN', 'IPSEC', 'WIREGUARD', 'OPENVPN', 'OTHER', 'CUSTOM'] as const;
export type VpnType = typeof VPN_TYPES[number];

// 凭据保管库 spec §3.4：六类凭据模板（枚举值以 spec 为准，不照抄原型 HTML 演示命名）
export const CREDENTIAL_TYPES = ['PASSWORD_PAIR', 'API_KEY', 'PRIVATE_KEY', 'SECURE_NOTE', 'CONNECTION_STRING', 'CLIENT_PACKAGE'] as const;
export type CredentialType = typeof CREDENTIAL_TYPES[number];

/** 六类模板展示元数据（label/icon/desc 对齐原型 prototypes/credential-ui.html CRED_TYPES，批次 B 前端直接消费） */
export const CREDENTIAL_TYPE_META: Record<CredentialType, { label: string; icon: string; desc: string }> = {
  PASSWORD_PAIR: { label: '账号密码对', icon: '🔑', desc: '用户名 + 密码' },
  API_KEY: { label: 'API Key / 令牌', icon: '🔐', desc: '密钥 / Bearer 令牌' },
  PRIVATE_KEY: { label: '私钥 (PEM)', icon: '📄', desc: 'SSH / PGP 私钥文本' },
  SECURE_NOTE: { label: '安全笔记', icon: '📝', desc: '自由文本机密' },
  CONNECTION_STRING: { label: '连接串', icon: '🔗', desc: '数据库 / 服务连接串' },
  CLIENT_PACKAGE: { label: '客户专有客户端包', icon: '📦', desc: '多文件 + 账号密码 + 说明' },
};

export const USER_ROLES = ['admin', 'user'] as const;
export type UserRole = typeof USER_ROLES[number];

export const MEMBER_ROLES = ['owner', 'editor', 'viewer'] as const;
export type MemberRole = typeof MEMBER_ROLES[number];

// 审计动作（design §14.2 全集移除 AUTH_REGISTER——spec 修正表 #13：建用户唯一入口 /auth/register 记 USER_CREATE）
export const AUDIT_ACTIONS = [
  'AUTH_LOGIN', 'AUTH_LOGOUT', 'AUTH_PASSWORD_CHANGE', 'AUTH_PROFILE_UPDATE',
  'AUTH_PASSWORD_RESET_REQUEST', 'AUTH_PASSWORD_RESET',
  // #59 批16：mfa 生命周期审计（2FA 爆破可见性）。二段成功=AUTH_LOGIN(实名)与 MFA_VERIFY_SUCCESS 同事务双行
  // （一行登录语义保趋势口径、一行校验语义供安全消费）；mfaPending 第一段不再落 AUTH_LOGIN（原为无 session 的伪装 success）
  'MFA_ENABLE', 'MFA_DISABLE', 'MFA_ADMIN_DISABLE',
  'MFA_VERIFY_SUCCESS', 'MFA_VERIFY_FAILURE', 'MFA_RECOVERY_CODE_USED',
  'USER_CREATE', 'USER_UPDATE', 'USER_DELETE',
  'PROJECT_CREATE', 'PROJECT_UPDATE', 'PROJECT_DELETE',
  // #47 项目管理增强：归档/恢复/转让/复制（批量归档复用 PROJECT_ARCHIVE 逐项目落行）
  'PROJECT_ARCHIVE', 'PROJECT_RESTORE', 'PROJECT_TRANSFER', 'PROJECT_COPY',
  'MEMBER_ADD', 'MEMBER_UPDATE', 'MEMBER_REMOVE',
  'CONNECTION_CREATE', 'CONNECTION_UPDATE', 'CONNECTION_DELETE', 'CONNECTION_ACCESS',
  // 凭据保管库（spec §10）：粒度凭据级；级联删除不落 CREDENTIAL_DELETE（数量并入
  // CONNECTION_DELETE/PROJECT_DELETE 的 detail.credentialCount）；不发通知不广播 WS（§10.1）
  'CREDENTIAL_CREATE', 'CREDENTIAL_UPDATE', 'CREDENTIAL_DELETE', 'CREDENTIAL_REVEAL', 'CREDENTIAL_FILE_DOWNLOAD',
  'SYSTEM_BACKUP', 'SYSTEM_RESTORE', 'SYSTEM_CONFIG_CHANGE',
  'SECURITY_SUSPICIOUS_IP',
] as const;
export type AuditAction = typeof AUDIT_ACTIONS[number];

export const AUDIT_RESOURCES = ['user', 'project', 'connection', 'member', 'system', 'security', 'credential'] as const;
export type AuditResource = typeof AUDIT_RESOURCES[number];

export const AUDIT_RESULTS = ['success', 'failure'] as const;
export type AuditResult = typeof AUDIT_RESULTS[number];

export function isProtocol(value: string): value is Protocol {
  return (PROTOCOLS as readonly string[]).includes(value);
}
export function isVpnType(value: string): value is VpnType {
  return (VPN_TYPES as readonly string[]).includes(value);
}
export function isCredentialType(value: string): value is CredentialType {
  return (CREDENTIAL_TYPES as readonly string[]).includes(value);
}
export function isUserRole(value: string): value is UserRole {
  return (USER_ROLES as readonly string[]).includes(value);
}
export function isMemberRole(value: string): value is MemberRole {
  return (MEMBER_ROLES as readonly string[]).includes(value);
}
export function isAuditAction(value: string): value is AuditAction {
  return (AUDIT_ACTIONS as readonly string[]).includes(value);
}
export function isAuditResource(value: string): value is AuditResource {
  return (AUDIT_RESOURCES as readonly string[]).includes(value);
}
export function isAuditResult(value: string): value is AuditResult {
  return (AUDIT_RESULTS as readonly string[]).includes(value);
}
// 通知类型（票 #35，NotificationQueue.type 值域）。相对 design §8.4 推送事件全集的偏离（裁决记录）：
// ①多 BACKUP_COMPLETED / BACKUP_FAILED——design 折在 SYSTEM_ALERT 说明栏，拆出独立值使 #36 备份事件类型更精确；
// ②无 reconnect_required——属瞬态 WS 控制消息，对离线排队无意义，不落 NotificationQueue。
export const NOTIFICATION_TYPES = [
  'FORCE_LOGOUT',
  'MEMBER_ADDED',
  'MEMBER_REMOVED',
  'MEMBER_ROLE_UPDATED',
  'BACKUP_COMPLETED',
  'BACKUP_FAILED',
  'SYSTEM_ALERT',
  'CONNECTION_UPDATED',
] as const;
export type NotificationType = typeof NOTIFICATION_TYPES[number];
