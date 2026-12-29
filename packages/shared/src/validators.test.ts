import { describe, it, expect } from 'vitest';
import {
  validateUsername, validateNickname, validatePassword,
  validateProjectName, validateConnectionName,
  validateHost, validatePort, validateTags,
  validateDescription, validateIcon, validateNotes, validateVpnLoginUrl,
  validateCredentialType, validateCredentialLabel, validateCredentialPayload,
} from './validators.js';
import { VPN_TYPES, CREDENTIAL_TYPES, CREDENTIAL_TYPE_META, AUDIT_ACTIONS, AUDIT_RESOURCES } from './enums.js';

describe('validateUsername', () => {
  it('接受合法用户名', () => {
    expect(validateUsername('admin')).toEqual({ valid: true });
    expect(validateUsername('user_01')).toEqual({ valid: true });
  });
  it('拒绝过短', () => {
    expect(validateUsername('ab').valid).toBe(false);
  });
  it('拒绝过长', () => {
    expect(validateUsername('a'.repeat(51)).valid).toBe(false);
  });
  it('拒绝非法字符', () => {
    expect(validateUsername('user-name').valid).toBe(false);
    expect(validateUsername('用户名').valid).toBe(false);
  });
});

describe('validatePassword', () => {
  it('接受合法密码', () => {
    expect(validatePassword('Pass1234')).toEqual({ valid: true });
  });
  it('拒绝过短', () => {
    expect(validatePassword('Ab1').valid).toBe(false);
  });
  it('拒绝无大写', () => {
    expect(validatePassword('password1').valid).toBe(false);
  });
  it('拒绝无小写', () => {
    expect(validatePassword('PASSWORD1').valid).toBe(false);
  });
  it('拒绝无数字', () => {
    expect(validatePassword('Password').valid).toBe(false);
  });
  it('拒绝超长', () => {
    expect(validatePassword('A1' + 'a'.repeat(127)).valid).toBe(false);
  });
});

describe('validatePort', () => {
  it('接受合法端口', () => {
    expect(validatePort(80)).toEqual({ valid: true });
    expect(validatePort(443)).toEqual({ valid: true });
    expect(validatePort(3389)).toEqual({ valid: true });
  });
  it('拒绝超出范围', () => {
    expect(validatePort(0).valid).toBe(false);
    expect(validatePort(65536).valid).toBe(false);
  });
  it('接受 null', () => {
    expect(validatePort(null)).toEqual({ valid: true });
  });
});

describe('validateProjectName', () => {
  it('拒绝空字符串', () => {
    expect(validateProjectName('').valid).toBe(false);
  });
  it('拒绝超长', () => {
    expect(validateProjectName('x'.repeat(101)).valid).toBe(false);
  });
});

describe('validateHost', () => {
  it('拒绝空', () => { expect(validateHost('').valid).toBe(false); });
  it('拒绝超长', () => { expect(validateHost('x'.repeat(256)).valid).toBe(false); });
  it('接受合法', () => { expect(validateHost('192.168.1.1')).toEqual({ valid: true }); });
});

describe('validateDescription', () => {
  it('接受空字符串外的合法长度', () => {
    expect(validateDescription('x').valid).toBe(true);
    expect(validateDescription('a'.repeat(2000)).valid).toBe(true);
  });
  it('拒绝超长', () => {
    expect(validateDescription('a'.repeat(2001)).valid).toBe(false);
  });
});

describe('validateIcon', () => {
  it('接受预设图标', () => {
    expect(validateIcon('folder').valid).toBe(true);
    expect(validateIcon('server').valid).toBe(true);
  });
  it('拒绝非预设图标', () => {
    expect(validateIcon('not-exist').valid).toBe(false);
  });
});

describe('validateNotes', () => {
  it('null/undefined 合法', () => {
    expect(validateNotes(null).valid).toBe(true);
    expect(validateNotes(undefined).valid).toBe(true);
  });
  it('拒绝超长', () => {
    expect(validateNotes('a'.repeat(2001)).valid).toBe(false);
  });
  it('接受上限内', () => {
    expect(validateNotes('a'.repeat(2000)).valid).toBe(true);
  });
});

describe('validateVpnLoginUrl', () => {
  it('null/undefined 合法', () => {
    expect(validateVpnLoginUrl(null).valid).toBe(true);
  });
  it('拒绝超长', () => {
    expect(validateVpnLoginUrl('a'.repeat(501)).valid).toBe(false);
  });
  it('接受上限内', () => {
    expect(validateVpnLoginUrl('https://vpn.example.com').valid).toBe(true);
  });
});

describe('validateNickname', () => {
  it('拒绝空值', () => {
    expect(validateNickname('').valid).toBe(false);
  });
  it('拒绝超长', () => {
    expect(validateNickname('a'.repeat(200)).valid).toBe(false);
  });
  it('接受正常昵称', () => {
    expect(validateNickname('测试用户').valid).toBe(true);
  });
});

describe('validateConnectionName', () => {
  it('拒绝空值', () => {
    expect(validateConnectionName('').valid).toBe(false);
  });
  it('拒绝超长', () => {
    expect(validateConnectionName('a'.repeat(300)).valid).toBe(false);
  });
  it('接受正常名称', () => {
    expect(validateConnectionName('生产数据库').valid).toBe(true);
  });
});

describe('validateTags', () => {
  it('接受 null/undefined（可选字段）', () => {
    expect(validateTags(null).valid).toBe(true);
    expect(validateTags(undefined).valid).toBe(true);
  });
  it('拒绝超长', () => {
    expect(validateTags('a'.repeat(501)).valid).toBe(false);
  });
  it('接受上限内', () => {
    expect(validateTags('生产,核心').valid).toBe(true);
  });
});

// ─── 凭据保管库（spec §3.4 词表与模板校验）───

describe('凭据词表（spec §1.1）', () => {
  it('VPN_TYPES 含 CUSTOM', () => {
    expect(VPN_TYPES).toContain('CUSTOM');
  });
  it('AUDIT_ACTIONS 含五个 CREDENTIAL_* 动作', () => {
    for (const a of ['CREDENTIAL_CREATE', 'CREDENTIAL_UPDATE', 'CREDENTIAL_DELETE', 'CREDENTIAL_REVEAL', 'CREDENTIAL_FILE_DOWNLOAD']) {
      expect(AUDIT_ACTIONS).toContain(a);
    }
  });
  it('AUDIT_RESOURCES 含 credential', () => {
    expect(AUDIT_RESOURCES).toContain('credential');
  });
  it('CREDENTIAL_TYPES 六类且 META 全覆盖', () => {
    expect(CREDENTIAL_TYPES).toEqual(['PASSWORD_PAIR', 'API_KEY', 'PRIVATE_KEY', 'SECURE_NOTE', 'CONNECTION_STRING', 'CLIENT_PACKAGE']);
    for (const t of CREDENTIAL_TYPES) {
      expect(CREDENTIAL_TYPE_META[t].label.length).toBeGreaterThan(0);
      expect(CREDENTIAL_TYPE_META[t].icon.length).toBeGreaterThan(0);
    }
  });
});

describe('validateCredentialType', () => {
  it('接受六类合法值', () => {
    for (const t of CREDENTIAL_TYPES) {
      expect(validateCredentialType(t)).toEqual({ valid: true });
    }
  });
  it('拒绝非法值与原型演示命名', () => {
    expect(validateCredentialType('SAFE_NOTE').valid).toBe(false);
    expect(validateCredentialType('PASSWORD').valid).toBe(false);
    expect(validateCredentialType('password_pair').valid).toBe(false);
  });
});

describe('validateCredentialLabel', () => {
  it('拒绝空值', () => {
    expect(validateCredentialLabel('').valid).toBe(false);
  });
  it('拒绝超长', () => {
    expect(validateCredentialLabel('a'.repeat(201)).valid).toBe(false);
  });
  it('接受正常名称', () => {
    expect(validateCredentialLabel('ACME VPN 客户端包').valid).toBe(true);
  });
});

describe('validateCredentialPayload', () => {
  it('PASSWORD_PAIR：password 必填', () => {
    expect(validateCredentialPayload({ type: 'PASSWORD_PAIR', password: 'x' }).valid).toBe(true);
    expect(validateCredentialPayload({ type: 'PASSWORD_PAIR' }).valid).toBe(false);
  });
  it('API_KEY：key 必填', () => {
    expect(validateCredentialPayload({ type: 'API_KEY', key: 'k' }).valid).toBe(true);
    expect(validateCredentialPayload({ type: 'API_KEY', key: '' }).valid).toBe(true);
  });
  it('PRIVATE_KEY：pem 必填、passphrase 可选', () => {
    expect(validateCredentialPayload({ type: 'PRIVATE_KEY', pem: '---BEGIN---' }).valid).toBe(true);
    expect(validateCredentialPayload({ type: 'PRIVATE_KEY', pem: '---BEGIN---', passphrase: 'p' }).valid).toBe(true);
    expect(validateCredentialPayload({ type: 'PRIVATE_KEY', passphrase: 'p' }).valid).toBe(false);
  });
  it('SECURE_NOTE：content 必填', () => {
    expect(validateCredentialPayload({ type: 'SECURE_NOTE', content: 'c' }).valid).toBe(true);
    expect(validateCredentialPayload({ type: 'SECURE_NOTE' }).valid).toBe(false);
  });
  it('CONNECTION_STRING：connectionString 必填', () => {
    expect(validateCredentialPayload({ type: 'CONNECTION_STRING', connectionString: 'mysql://u:p@h/db' }).valid).toBe(true);
    expect(validateCredentialPayload({ type: 'CONNECTION_STRING' }).valid).toBe(false);
  });
  it('CLIENT_PACKAGE：password 可选', () => {
    expect(validateCredentialPayload({ type: 'CLIENT_PACKAGE' }).valid).toBe(true);
    expect(validateCredentialPayload({ type: 'CLIENT_PACKAGE', password: 'p' }).valid).toBe(true);
  });
  it('拒绝非对象与无效 type', () => {
    expect(validateCredentialPayload(null).valid).toBe(false);
    expect(validateCredentialPayload('str').valid).toBe(false);
    expect(validateCredentialPayload({ type: 'SAFE_NOTE', content: 'x' }).valid).toBe(false);
  });
  it('拒绝超长机密字段', () => {
    expect(validateCredentialPayload({ type: 'PASSWORD_PAIR', password: 'a'.repeat(1001) }).valid).toBe(false);
    expect(validateCredentialPayload({ type: 'SECURE_NOTE', content: 'a'.repeat(20001) }).valid).toBe(false);
  });
});
