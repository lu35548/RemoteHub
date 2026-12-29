export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 50;
export const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;

export const NICKNAME_MAX_LENGTH = 50;

export const PROJECT_NAME_MAX_LENGTH = 100;
export const PROJECT_DESCRIPTION_MAX_LENGTH = 2000;

export const CONNECTION_NAME_MAX_LENGTH = 200;
export const HOST_MAX_LENGTH = 255;
export const PORT_MIN = 1;
export const PORT_MAX = 65535;
export const CONNECTION_PASSWORD_MAX_LENGTH = 200;
export const TAGS_MAX_LENGTH = 500;

export const DEFAULT_PAGE_SIZE = 20;
/** 批 13b-A6 全局抬升 100→500（lead 裁决，cs 线汇证触发）：内网工具量级（~150 行/表）+ 登录门禁，
 * 防滥用语义弱化可接受；分页默认值 20 不变，仅上限抬升。消费方（backend 六 service 的 Math.min
 * 钳制）走本常量自动跟随，无硬编码 100 残留（grep 已核）。 */
export const MAX_PAGE_SIZE = 500;

export const USER_SEARCH_MAX_RESULTS = 20;
export const USER_SEARCH_MIN_QUERY_LENGTH = 1;

export const REFRESH_CONCURRENT_WINDOW_SEC = 30;

export const LAST_ACTIVE_THROTTLE_MS = 5 * 60 * 1000;

export const LAST_ACCESSED_THROTTLE_MS = 5 * 60 * 1000;

export const PROJECT_ICONS = [
  'folder', 'server', 'cloud', 'database', 'monitor',
  'globe', 'lock', 'terminal', 'network', 'code',
] as const;
export type ProjectIcon = typeof PROJECT_ICONS[number];

export const NOTES_MAX_LENGTH = 2000;
export const VPN_LOGIN_URL_MAX_LENGTH = 500;

// ─── 凭据保管库（spec docs/specs/2026-12-28-credential-vault.md §3.3/§3.4/§7.1）───
export const CREDENTIAL_LABEL_MAX_LENGTH = 200;
/** 账号名元数据上限（沿 Connection.username 明文先例，非机密） */
export const CREDENTIAL_USERNAME_MAX_LENGTH = 100;
/** 单文件上限默认值（MB，缺 SystemSetting 行时生效） */
export const CREDENTIAL_FILE_MAX_MB_DEFAULT = 20;
/** 单文件上限硬顶（MB，admin 也不可越——设置端点与上传端点双重校验） */
export const CREDENTIAL_FILE_MAX_MB_HARD_LIMIT = 100;
// payload 机密字段长度上限（加密前校验，防超长存储溢出）
export const CREDENTIAL_PASSWORD_MAX_LENGTH = 1000;
export const CREDENTIAL_API_KEY_MAX_LENGTH = 1000;
/** RSA-4096 PEM 约 3.2KB，留 10x 余量 */
export const CREDENTIAL_PEM_MAX_LENGTH = 32000;
export const CREDENTIAL_PASSPHRASE_MAX_LENGTH = 200;
/** SECURE_NOTE 自由文本（比通用 notes 宽——机密内容全量在 payload） */
export const CREDENTIAL_CONTENT_MAX_LENGTH = 20000;
export const CREDENTIAL_CONNECTION_STRING_MAX_LENGTH = 2000;
/** 超限大文件下载链接（对齐 VPN_LOGIN_URL_MAX_LENGTH 口径） */
export const CREDENTIAL_DOWNLOAD_URL_MAX_LENGTH = 500;
export const CREDENTIAL_FILE_NAME_MAX_LENGTH = 255;

export function isIcon(value: string): value is ProjectIcon {
  return (PROJECT_ICONS as readonly string[]).includes(value);
}

export const ENCRYPTION_VERSION = 'v1';

// 审计脱敏字段：值替换为 [REDACTED]（保留字段名以标识变更）
// password：decrypt-password 端点响应体含明文密码（票 #16 实施发现，design §3.4 密码类字段脱敏意图）
// accessToken/refreshToken：/auth/login 响应体整体进 AUTH_LOGIN after 快照（票 #25，Set 精确键名匹配故须逐键列出）
// resetLink：admin 代重置响应体内嵌一次性重置 token（票 #28，泄漏即等于交出改密权）
// mfaToken：mfaPending 登录响应体进 AUTH_LOGIN after 快照（票 #30 review，15 分钟挑战 JWT 明文落审计）
// secret/recoveryCode：2FA 绑定密钥/恢复码（票 #30 review 纵深——未来 mfa 端点若挂审计，confirm body 的 TOTP secret 是长期凭证）
// recoveryCodes：#57 enable-confirm 响应体一次性返回 10 组恢复码数组（批16 code-review：单数版只覆盖 verify body，复数键整值脱敏）
// payload：凭据机密整包（spec §10 机密永不入审计——揭示响应若经审计通道，脱敏兜底）
export const SENSITIVE_FIELDS = new Set<string>(['password', 'passwordHash', 'encryptedPass', 'payload', 'token', 'tokenHash', 'accessToken', 'refreshToken', 'resetLink', 'mfaToken', 'secret', 'recoveryCode', 'recoveryCodes']);
