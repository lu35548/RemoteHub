import {
  USERNAME_MIN_LENGTH, USERNAME_MAX_LENGTH, USERNAME_PATTERN,
  NICKNAME_MAX_LENGTH, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH, PROJECT_DESCRIPTION_MAX_LENGTH,
  CONNECTION_NAME_MAX_LENGTH,
  HOST_MAX_LENGTH, PORT_MIN, PORT_MAX, TAGS_MAX_LENGTH,
  NOTES_MAX_LENGTH, VPN_LOGIN_URL_MAX_LENGTH, isIcon,
  CREDENTIAL_LABEL_MAX_LENGTH, CREDENTIAL_USERNAME_MAX_LENGTH,
  CREDENTIAL_PASSWORD_MAX_LENGTH, CREDENTIAL_API_KEY_MAX_LENGTH,
  CREDENTIAL_PEM_MAX_LENGTH, CREDENTIAL_PASSPHRASE_MAX_LENGTH,
  CREDENTIAL_CONTENT_MAX_LENGTH, CREDENTIAL_CONNECTION_STRING_MAX_LENGTH,
  CREDENTIAL_DOWNLOAD_URL_MAX_LENGTH,
} from './constants.js';
import { isProtocol, isUserRole, isMemberRole, isVpnType, isCredentialType } from './enums.js';
import type { CredentialPayload } from './types.js';

export type ValidationResult = { valid: true } | { valid: false; message: string };

function fail(message: string): { valid: false; message: string } {
  return { valid: false, message };
}

export function validateUsername(value: string): ValidationResult {
  if (value.length < USERNAME_MIN_LENGTH) return fail(`用户名长度不能少于 ${USERNAME_MIN_LENGTH} 个字符`);
  if (value.length > USERNAME_MAX_LENGTH) return fail(`用户名长度不能超过 ${USERNAME_MAX_LENGTH} 个字符`);
  if (!USERNAME_PATTERN.test(value)) return fail('用户名只能包含字母、数字和下划线');
  return { valid: true };
}

export function validateNickname(value: string): ValidationResult {
  if (!value || value.length === 0) return fail('昵称不能为空');
  if (value.length > NICKNAME_MAX_LENGTH) return fail(`昵称长度不能超过 ${NICKNAME_MAX_LENGTH} 个字符`);
  return { valid: true };
}

export function validatePassword(value: string): ValidationResult {
  if (value.length < PASSWORD_MIN_LENGTH) return fail(`密码长度不能少于 ${PASSWORD_MIN_LENGTH} 个字符`);
  if (value.length > PASSWORD_MAX_LENGTH) return fail(`密码长度不能超过 ${PASSWORD_MAX_LENGTH} 个字符`);
  if (!/[a-z]/.test(value)) return fail('密码必须包含小写字母');
  if (!/[A-Z]/.test(value)) return fail('密码必须包含大写字母');
  if (!/[0-9]/.test(value)) return fail('密码必须包含数字');
  return { valid: true };
}

export function validateRole(value: string): ValidationResult {
  if (!isUserRole(value)) return fail('无效的用户角色');
  return { valid: true };
}

export function validateMemberRole(value: string): ValidationResult {
  if (!isMemberRole(value)) return fail('无效的成员角色');
  return { valid: true };
}

export function validateProtocol(value: string): ValidationResult {
  if (!isProtocol(value)) return fail('无效的连接协议');
  return { valid: true };
}

export function validateVpnType(value: string | null | undefined): ValidationResult {
  if (value != null && !isVpnType(value)) return fail('无效的 VPN 类型');
  return { valid: true };
}

export function validateProjectName(value: string): ValidationResult {
  if (!value || value.length === 0) return fail('项目名称不能为空');
  if (value.length > PROJECT_NAME_MAX_LENGTH) return fail(`项目名称不能超过 ${PROJECT_NAME_MAX_LENGTH} 个字符`);
  return { valid: true };
}

export function validateConnectionName(value: string): ValidationResult {
  if (!value || value.length === 0) return fail('连接名称不能为空');
  if (value.length > CONNECTION_NAME_MAX_LENGTH) return fail(`连接名称不能超过 ${CONNECTION_NAME_MAX_LENGTH} 个字符`);
  return { valid: true };
}

export function validateHost(value: string): ValidationResult {
  if (!value || value.length === 0) return fail('主机地址不能为空');
  if (value.length > HOST_MAX_LENGTH) return fail(`主机地址不能超过 ${HOST_MAX_LENGTH} 个字符`);
  return { valid: true };
}

export function validatePort(value: number | null | undefined): ValidationResult {
  if (value == null) return { valid: true };
  if (!Number.isInteger(value) || value < PORT_MIN || value > PORT_MAX) {
    return fail(`端口必须在 ${PORT_MIN}-${PORT_MAX} 范围内`);
  }
  return { valid: true };
}

export function validateTags(value: string | null | undefined): ValidationResult {
  if (value != null && value.length > TAGS_MAX_LENGTH) return fail(`标签不能超过 ${TAGS_MAX_LENGTH} 个字符`);
  return { valid: true };
}

export function validateDescription(value: string): ValidationResult {
  if (value.length > PROJECT_DESCRIPTION_MAX_LENGTH) return fail(`项目描述不能超过 ${PROJECT_DESCRIPTION_MAX_LENGTH} 个字符`);
  return { valid: true };
}

export function validateIcon(value: string): ValidationResult {
  if (!isIcon(value)) return fail('无效的项目图标');
  return { valid: true };
}

export function validateNotes(value: string | null | undefined): ValidationResult {
  if (value != null && value.length > NOTES_MAX_LENGTH) return fail(`备注不能超过 ${NOTES_MAX_LENGTH} 个字符`);
  return { valid: true };
}

export function validateVpnLoginUrl(value: string | null | undefined): ValidationResult {
  if (value != null && value.length > VPN_LOGIN_URL_MAX_LENGTH) return fail(`VPN 登录地址不能超过 ${VPN_LOGIN_URL_MAX_LENGTH} 个字符`);
  return { valid: true };
}

// ─── 凭据保管库（spec §3.4）───

export function validateCredentialType(value: string): ValidationResult {
  if (!isCredentialType(value)) return fail('无效的凭据类型');
  return { valid: true };
}

export function validateCredentialLabel(value: string): ValidationResult {
  if (!value || value.length === 0) return fail('凭据名称不能为空');
  if (value.length > CREDENTIAL_LABEL_MAX_LENGTH) return fail(`凭据名称不能超过 ${CREDENTIAL_LABEL_MAX_LENGTH} 个字符`);
  return { valid: true };
}

export function validateCredentialUsername(value: string | null | undefined): ValidationResult {
  if (value != null && value.length > CREDENTIAL_USERNAME_MAX_LENGTH) return fail(`账号名不能超过 ${CREDENTIAL_USERNAME_MAX_LENGTH} 个字符`);
  return { valid: true };
}

export function validateCredentialDownloadUrl(value: string | null | undefined): ValidationResult {
  if (value != null && value.length > CREDENTIAL_DOWNLOAD_URL_MAX_LENGTH) return fail(`下载链接不能超过 ${CREDENTIAL_DOWNLOAD_URL_MAX_LENGTH} 个字符`);
  return { valid: true };
}

/** payload 机密字段校验（判别联合：type 定必填字段与长度上限；CLIENT_PACKAGE 的 password 可选） */
export function validateCredentialPayload(value: unknown): ValidationResult {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return fail('payload 必须是对象');
  const payload = value as Record<string, unknown>;
  const type = payload.type;
  if (typeof type !== 'string' || !isCredentialType(type)) return fail('payload.type 无效');

  const checkLen = (field: string, v: unknown, max: number, required: boolean): ValidationResult => {
    if (v === undefined || v === null) {
      return required ? fail(`payload.${field} 不能为空`) : { valid: true };
    }
    if (typeof v !== 'string') return fail(`payload.${field} 必须是字符串`);
    if (v.length > max) return fail(`payload.${field} 不能超过 ${max} 个字符`);
    return { valid: true };
  };

  switch (type) {
    case 'PASSWORD_PAIR':
      return checkLen('password', payload.password, CREDENTIAL_PASSWORD_MAX_LENGTH, true);
    case 'API_KEY':
      return checkLen('key', payload.key, CREDENTIAL_API_KEY_MAX_LENGTH, true);
    case 'PRIVATE_KEY': {
      const pem = checkLen('pem', payload.pem, CREDENTIAL_PEM_MAX_LENGTH, true);
      if (!pem.valid) return pem;
      return checkLen('passphrase', payload.passphrase, CREDENTIAL_PASSPHRASE_MAX_LENGTH, false);
    }
    case 'SECURE_NOTE':
      return checkLen('content', payload.content, CREDENTIAL_CONTENT_MAX_LENGTH, true);
    case 'CONNECTION_STRING':
      return checkLen('connectionString', payload.connectionString, CREDENTIAL_CONNECTION_STRING_MAX_LENGTH, true);
    case 'CLIENT_PACKAGE':
      return checkLen('password', payload.password, CREDENTIAL_PASSWORD_MAX_LENGTH, false);
  }
}
