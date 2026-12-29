// 凭据保管库 service 单测（批次 A 1.4/1.5/1.6 service 层 + 审查 A 修复）：mock prisma，覆盖校验/挂靠边界/
// label 软查重/payload 加密/揭示/文件上限双重校验/审计落行形状。审计机密不入 detail（spec §10）。
// 审查 A 修复：B1 归属校验（跨项目 404）/ B2 归档写禁制（409 CRED_004）/ B3 删文件审计快照 /
// B5 result='failure' 落行 / B6 NaN 守卫。
import { describe, it, expect, vi, beforeEach } from 'vitest';
import '../test/helpers/env.js';

// ── Mock 外部依赖 ──

vi.mock('../utils/prisma.js', async () => {
  const { createPrismaMock } = await import('../test/helpers/prismaMock.js');
  return { prisma: createPrismaMock() };
});

vi.mock('../utils/encryption.js', () => ({
  encrypt: vi.fn((p: string) => `encrypted:${p}`),
  decrypt: vi.fn((p: string) => p.replace('encrypted:', '')),
  encryptBuffer: vi.fn((b: Buffer) => Buffer.from(`encbuf:${b.toString('binary')}`, 'binary')),
  decryptBuffer: vi.fn((b: Buffer) => {
    const s = b.toString('binary');
    if (!s.startsWith('encbuf:')) throw new Error('解密失败：密钥不匹配');
    return Buffer.from(s.slice('encbuf:'.length), 'binary');
  }),
}));

// ── 导入（在 mock 声明之后）──

import { prisma } from '../utils/prisma.js';
import {
  listCredentials, createCredential, updateCredential, deleteCredential, revealCredential,
  getCredentialFileMaxMb, setCredentialFileMaxMb,
  uploadCredentialFile, deleteCredentialFile, downloadCredentialFile,
  countCredentialsByProject, countCredentialsByConnection, writeCredentialAudit,
} from './credentialService.js';

type MockFn = ReturnType<typeof vi.fn>;

const mockCredentialRow = {
  id: 'cred-1',
  projectId: 'proj-1',
  connectionId: null as string | null,
  type: 'PASSWORD_PAIR',
  label: '测试凭据',
  username: 'op',
  notes: null as string | null,
  downloadUrl: null as string | null,
  payload: 'encrypted:{"type":"PASSWORD_PAIR","password":"p"}',
  createdBy: 'user-1',
  updatedBy: 'user-1',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  // 无 files 键 = findUnique 不带 include 的真实形状（需要 files 的用例显式扩展，
  // B3 教训：mock 塞生产行为没有的字段会掩盖快照失真）
};

describe('credentialService 创建（createCredential）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.user.findMany as MockFn).mockResolvedValue([{ id: 'user-1', nickname: '甲' }]);
    (prisma.credential.findFirst as MockFn).mockResolvedValue(null);
  });

  it('成功创建：payload 整包 JSON 加密 + 返回 detail 不含 payload', async () => {
    // create 带 files include——真实返回行有 files 键（空数组）；mockCredentialRow 本体无该键
    (prisma.credential.create as MockFn).mockResolvedValue({ ...mockCredentialRow, files: [] });
    const { data, audit } = await createCredential('user-1', {
      projectId: 'proj-1', type: 'PASSWORD_PAIR', label: '测试凭据',
      payload: { type: 'PASSWORD_PAIR', password: 'p' },
    });
    expect(data).not.toHaveProperty('payload');
    expect(data.files).toEqual([]);
    // files 空数组也随快照携带（create 带 files include 即生成；空数组无审计语义负担）
    expect(audit).toEqual({ type: 'PASSWORD_PAIR', label: '测试凭据', projectId: 'proj-1', connectionId: null, files: [] });
    const createArg = (prisma.credential.create as MockFn).mock.calls[0]?.[0];
    expect(createArg.data.payload).toBe('encrypted:{"type":"PASSWORD_PAIR","password":"p"}');
    expect(createArg.data.createdBy).toBe('user-1');
  });

  it('校验失败聚合 422（type 非法 + label 空 + payload 缺必填字段）', async () => {
    await expect(createCredential('user-1', {
      projectId: 'proj-1', type: 'SAFE_NOTE', label: '', payload: { type: 'PASSWORD_PAIR' },
    })).rejects.toMatchObject({ code: 'VAL_001', statusCode: 422 });
    const err = await createCredential('user-1', {
      projectId: 'proj-1', type: 'SAFE_NOTE', label: '', payload: { type: 'PASSWORD_PAIR' },
    }).catch((e) => e);
    const fields = (err.details as Array<{ field: string }>).map((d) => d.field).sort();
    expect(fields).toEqual(['label', 'payload', 'type']);
  });

  it('挂靠连接不存在 → CONN_002；跨项目 → VAL_001', async () => {
    (prisma.connection.findUnique as MockFn).mockResolvedValueOnce(null);
    await expect(createCredential('user-1', {
      projectId: 'proj-1', connectionId: 'nope', type: 'SECURE_NOTE', label: 'x',
      payload: { type: 'SECURE_NOTE', content: 'c' },
    })).rejects.toMatchObject({ code: 'CONN_002' });

    (prisma.connection.findUnique as MockFn).mockResolvedValueOnce({ id: 'c1', projectId: 'other-proj' });
    await expect(createCredential('user-1', {
      projectId: 'proj-1', connectionId: 'c1', type: 'SECURE_NOTE', label: 'x',
      payload: { type: 'SECURE_NOTE', content: 'c' },
    })).rejects.toMatchObject({ code: 'VAL_001' });
  });

  it('label 同挂靠重名 → 软警告 labelWarning（不阻断 201 语义）', async () => {
    (prisma.credential.findFirst as MockFn).mockResolvedValue({ id: 'dup-1', label: '测试凭据' });
    (prisma.credential.create as MockFn).mockResolvedValue(mockCredentialRow);
    const { data } = await createCredential('user-1', {
      projectId: 'proj-1', type: 'PASSWORD_PAIR', label: '测试凭据',
      payload: { type: 'PASSWORD_PAIR', password: 'p' },
    });
    expect(data.labelWarning).toContain('同挂靠下已存在同名凭据');
  });

  it('归档项目 create → 409 CRED_004（归档=读可写禁，gate 先于校验与查重）', async () => {
    (prisma.project.findUnique as MockFn).mockResolvedValueOnce({ status: 'archived' });
    await expect(createCredential('user-1', {
      projectId: 'proj-1', type: 'PASSWORD_PAIR', label: 'x',
      payload: { type: 'PASSWORD_PAIR', password: 'p' },
    })).rejects.toMatchObject({ code: 'CRED_004', statusCode: 409 });
    // gate 先于后续副作用：不触发查重与 create
    expect(prisma.credential.findFirst as MockFn).not.toHaveBeenCalled();
    expect(prisma.credential.create as MockFn).not.toHaveBeenCalled();
  });
});

describe('credentialService 更新（updateCredential）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.user.findMany as MockFn).mockResolvedValue([{ id: 'user-1', nickname: '甲' }]);
    (prisma.credential.findFirst as MockFn).mockResolvedValue(null);
  });

  it('凭据不存在 → CRED_002；跨项目（projectId 不匹配）→ CRED_002 不泄露存在性', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValue(null);
    await expect(updateCredential('user-1', 'nope', { label: 'x' }, 'proj-1')).rejects.toMatchObject({ code: 'CRED_002' });

    (prisma.credential.findUnique as MockFn).mockResolvedValue(mockCredentialRow);
    await expect(updateCredential('user-1', 'cred-1', { label: 'x' }, 'proj-2')).rejects.toMatchObject({ code: 'CRED_002' });
  });

  it('payload 不传 = 保留原密文（update data 不含 payload 键）', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValue(mockCredentialRow);
    (prisma.credential.update as MockFn).mockResolvedValue(mockCredentialRow);
    await updateCredential('user-1', 'cred-1', { label: '改名' }, 'proj-1');
    const updateArg = (prisma.credential.update as MockFn).mock.calls[0]?.[0];
    expect(updateArg.data).not.toHaveProperty('payload');
    expect(updateArg.data.label).toBe('改名');
  });

  it('payload 传入 = 重新加密（同 type 才放行——双保险见下）', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValue(mockCredentialRow);
    (prisma.credential.update as MockFn).mockResolvedValue(mockCredentialRow);
    await updateCredential('user-1', 'cred-1', { payload: { type: 'PASSWORD_PAIR', password: '新密码' } }, 'proj-1');
    const updateArg = (prisma.credential.update as MockFn).mock.calls[0]?.[0];
    expect(updateArg.data.payload).toBe('encrypted:{"type":"PASSWORD_PAIR","password":"新密码"}');
  });

  it('payload.type 与凭据列 type 不一致 → 422 双保险（防列 A payload B 脏数据）', async () => {
    // mockCredentialRow.type = PASSWORD_PAIR，构造 API_KEY payload → 拒绝且不触发 update
    (prisma.credential.findUnique as MockFn).mockResolvedValue(mockCredentialRow);
    await expect(updateCredential('user-1', 'cred-1', { payload: { type: 'API_KEY', key: 'k' } }, 'proj-1'))
      .rejects.toMatchObject({ code: 'VAL_001', statusCode: 422 });
    expect(prisma.credential.update as MockFn).not.toHaveBeenCalled();
    // 同 type 更新不受双保险影响（PASSWORD_PAIR 凭据 + PASSWORD_PAIR payload 放行）
    (prisma.credential.update as MockFn).mockResolvedValue(mockCredentialRow);
    await expect(updateCredential('user-1', 'cred-1', { payload: { type: 'PASSWORD_PAIR', password: '新密码' } }, 'proj-1'))
      .resolves.toBeDefined();
  });

  it('label 查重排除自身（excludeId）', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValue(mockCredentialRow);
    (prisma.credential.update as MockFn).mockResolvedValue({ ...mockCredentialRow, label: '测试凭据' });
    await updateCredential('user-1', 'cred-1', { label: '测试凭据' }, 'proj-1');
    const findArg = (prisma.credential.findFirst as MockFn).mock.calls[0]?.[0];
    expect(findArg.where.id).toEqual({ not: 'cred-1' });
  });

  it('返回 before/after 审计快照（含挂靠与 files）', async () => {
    const withFiles = { ...mockCredentialRow, files: [{ id: 'f1', filename: 'a.zip', size: 3, createdAt: new Date() }] };
    (prisma.credential.findUnique as MockFn).mockResolvedValue(withFiles);
    (prisma.credential.update as MockFn).mockResolvedValue({ ...withFiles, label: '新名' });
    const { before, after } = await updateCredential('user-1', 'cred-1', { label: '新名' }, 'proj-1');
    expect(before.label).toBe('测试凭据');
    expect(before.files).toEqual([{ filename: 'a.zip' }]);
    expect(after.label).toBe('新名');
  });

  it('归档项目 update → 409 CRED_004（归属校验之后、业务校验之前）', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValueOnce(mockCredentialRow);
    (prisma.project.findUnique as MockFn).mockResolvedValueOnce({ status: 'archived' });
    await expect(updateCredential('user-1', 'cred-1', { label: 'x' }, 'proj-1'))
      .rejects.toMatchObject({ code: 'CRED_004', statusCode: 409 });
    expect(prisma.credential.update as MockFn).not.toHaveBeenCalled();
  });
});

describe('credentialService 删除与揭示', () => {
  beforeEach(() => vi.clearAllMocks());

  it('deleteCredential：不存在 → CRED_002；跨项目 → CRED_002；成功返回删除前快照', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValueOnce(null);
    await expect(deleteCredential('nope', 'proj-1')).rejects.toMatchObject({ code: 'CRED_002' });

    (prisma.credential.findUnique as MockFn).mockResolvedValueOnce(mockCredentialRow);
    await expect(deleteCredential('cred-1', 'proj-2')).rejects.toMatchObject({ code: 'CRED_002' });

    (prisma.credential.findUnique as MockFn).mockResolvedValueOnce(mockCredentialRow);
    const { id, audit } = await deleteCredential('cred-1', 'proj-1');
    expect(id).toBe('cred-1');
    expect(audit.type).toBe('PASSWORD_PAIR');
    expect(audit).not.toHaveProperty('payload');
  });

  it('deleteCredential：归档项目 → 409 CRED_004', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValueOnce(mockCredentialRow);
    (prisma.project.findUnique as MockFn).mockResolvedValueOnce({ status: 'archived' });
    await expect(deleteCredential('cred-1', 'proj-1')).rejects.toMatchObject({ code: 'CRED_004', statusCode: 409 });
    expect(prisma.credential.delete as MockFn).not.toHaveBeenCalled();
  });

  it('revealCredential：解密 + JSON 解析返回 payload 对象（归档项目揭示不禁——读可写禁）', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValue(mockCredentialRow);
    const payload = await revealCredential('cred-1', 'proj-1');
    expect(payload).toEqual({ type: 'PASSWORD_PAIR', password: 'p' });
  });

  it('revealCredential：凭据不存在/跨项目 → CRED_002；密文损坏 SYS_001', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValueOnce(null);
    await expect(revealCredential('nope', 'proj-1')).rejects.toMatchObject({ code: 'CRED_002' });

    (prisma.credential.findUnique as MockFn).mockResolvedValueOnce(mockCredentialRow);
    await expect(revealCredential('cred-1', 'proj-2')).rejects.toMatchObject({ code: 'CRED_002' });

    (prisma.credential.findUnique as MockFn).mockResolvedValueOnce({ ...mockCredentialRow, payload: 'encrypted:not-json' });
    await expect(revealCredential('cred-1', 'proj-1')).rejects.toMatchObject({ code: 'SYS_001' });
  });
});

describe('文件上限设置（spec §3.3）', () => {
  beforeEach(() => vi.clearAllMocks());

  it('getCredentialFileMaxMb：缺行默认 20', async () => {
    (prisma.systemSetting.findUnique as MockFn).mockResolvedValue(null);
    expect(await getCredentialFileMaxMb()).toBe(20);
  });

  it('getCredentialFileMaxMb：配置值 150 被硬顶 100 钳制（防御性）', async () => {
    (prisma.systemSetting.findUnique as MockFn).mockResolvedValue({ key: 'credential_file_max_mb', value: '150' });
    expect(await getCredentialFileMaxMb()).toBe(100);
  });

  it('getCredentialFileMaxMb：库值非数字（NaN 穿透防御）→ 回默认 20（B6）', async () => {
    (prisma.systemSetting.findUnique as MockFn).mockResolvedValue({ key: 'credential_file_max_mb', value: 'abc' });
    expect(await getCredentialFileMaxMb()).toBe(20);
  });

  it('setCredentialFileMaxMb：越顶 101 → 422 VAL_001；非整数 → 422', async () => {
    await expect(setCredentialFileMaxMb(101)).rejects.toMatchObject({ code: 'VAL_001', statusCode: 422 });
    await expect(setCredentialFileMaxMb(0)).rejects.toMatchObject({ code: 'VAL_001' });
    await expect(setCredentialFileMaxMb(2.5)).rejects.toMatchObject({ code: 'VAL_001' });
    await expect(setCredentialFileMaxMb('30')).rejects.toMatchObject({ code: 'VAL_001' });
  });

  it('setCredentialFileMaxMb：合法值 upsert + 返回 before/after', async () => {
    (prisma.systemSetting.findUnique as MockFn).mockResolvedValue({ key: 'credential_file_max_mb', value: '20' });
    (prisma.systemSetting.upsert as MockFn).mockResolvedValue({});
    const { before, after } = await setCredentialFileMaxMb(30);
    expect(before).toBe(20);
    expect(after).toBe(30);
    const upsertArg = (prisma.systemSetting.upsert as MockFn).mock.calls[0]?.[0];
    expect(upsertArg.update.value).toBe('30');
    expect(upsertArg.create.key).toBe('credential_file_max_mb');
  });
});

describe('文件管线（spec §7 + 审查 A 修复）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.systemSetting.findUnique as MockFn).mockResolvedValue(null); // 默认 20MB
  });

  it('uploadCredentialFile：凭据不存在 → CRED_002；跨项目 → CRED_002', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValue(null);
    await expect(uploadCredentialFile('nope', 'a.zip', Buffer.alloc(10), 'proj-1')).rejects.toMatchObject({ code: 'CRED_002' });

    (prisma.credential.findUnique as MockFn).mockResolvedValue(mockCredentialRow);
    await expect(uploadCredentialFile('cred-1', 'a.zip', Buffer.alloc(10), 'proj-2')).rejects.toMatchObject({ code: 'CRED_002' });
  });

  it('uploadCredentialFile：归档项目 → 409 CRED_004', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValueOnce(mockCredentialRow);
    (prisma.project.findUnique as MockFn).mockResolvedValueOnce({ status: 'archived' });
    await expect(uploadCredentialFile('cred-1', 'a.zip', Buffer.alloc(10), 'proj-1'))
      .rejects.toMatchObject({ code: 'CRED_004', statusCode: 409 });
    expect(prisma.credentialFile.create as MockFn).not.toHaveBeenCalled();
  });

  it('uploadCredentialFile：超限（默认 20MB 上限，21MB 内容）→ 422 文案含上限值', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValue(mockCredentialRow);
    const big = Buffer.alloc(21 * 1024 * 1024);
    const err = await uploadCredentialFile('cred-1', 'big.zip', big, 'proj-1').catch((e) => e);
    expect(err.code).toBe('VAL_001');
    expect(err.statusCode).toBe(422);
    expect(err.details[0].message).toContain('20 MB');
  });

  it('uploadCredentialFile：空文件名 → 422', async () => {
    (prisma.credential.findUnique as MockFn).mockResolvedValue(mockCredentialRow);
    await expect(uploadCredentialFile('cred-1', '  ', Buffer.alloc(1), 'proj-1')).rejects.toMatchObject({ code: 'VAL_001' });
  });

  it('uploadCredentialFile：成功 → blob 加密 + before/after files 摘要（机密内容不入快照）', async () => {
    const withFiles = { ...mockCredentialRow, files: [{ id: 'f1', filename: 'old.zip', size: 3, createdAt: new Date() }] };
    (prisma.credential.findUnique as MockFn).mockResolvedValue(withFiles);
    (prisma.credentialFile.create as MockFn).mockResolvedValue({ id: 'f2', filename: 'new.zip', size: 5, createdAt: new Date(), blob: Buffer.alloc(1) });
    const { file, before, after } = await uploadCredentialFile('cred-1', 'new.zip', Buffer.from('hello'), 'proj-1');
    expect(file.filename).toBe('new.zip');
    expect(before.files).toEqual([{ filename: 'old.zip' }]);
    expect(after.files).toEqual([{ filename: 'old.zip' }, { filename: 'new.zip' }]);
    const createArg = (prisma.credentialFile.create as MockFn).mock.calls[0]?.[0];
    expect(createArg.data.size).toBe(5);
    expect(createArg.data.credentialId).toBe('cred-1');
    // blob 已被 encryptBuffer mock 处理（形态断言在加密单测/集成测试锁死）
    expect(createArg.data.blob).toBeDefined();
  });

  it('deleteCredentialFile：文件不属于该凭据 → CRED_003；跨项目 → CRED_003 不泄露存在性', async () => {
    (prisma.credentialFile.findUnique as MockFn).mockResolvedValue({ id: 'f9', credentialId: 'other-cred', filename: 'x', size: 1, blob: Buffer.alloc(1), createdAt: new Date() });
    await expect(deleteCredentialFile('cred-1', 'f9', 'proj-1')).rejects.toMatchObject({ code: 'CRED_003' });

    (prisma.credentialFile.findUnique as MockFn).mockResolvedValue({
      id: 'f9', credentialId: 'cred-1', filename: 'x', size: 1, blob: Buffer.alloc(1), createdAt: new Date(),
      credential: { projectId: 'proj-9' },
    });
    await expect(deleteCredentialFile('cred-1', 'f9', 'proj-1')).rejects.toMatchObject({ code: 'CRED_003' });
  });

  it('deleteCredentialFile：归档项目 → 409 CRED_004（删除文件也是写）', async () => {
    (prisma.credentialFile.findUnique as MockFn).mockResolvedValueOnce({
      id: 'f1', credentialId: 'cred-1', filename: 'gone.zip', size: 1, blob: Buffer.alloc(1), createdAt: new Date(),
      credential: { projectId: 'proj-1' },
    });
    (prisma.project.findUnique as MockFn).mockResolvedValueOnce({ status: 'archived' });
    await expect(deleteCredentialFile('cred-1', 'f1', 'proj-1')).rejects.toMatchObject({ code: 'CRED_004', statusCode: 409 });
    expect(prisma.credentialFile.delete as MockFn).not.toHaveBeenCalled();
  });

  it('deleteCredentialFile：成功 → removedFilename + before 含被删文件 + after 为剩余列表', async () => {
    (prisma.credentialFile.findUnique as MockFn).mockResolvedValue({
      id: 'f1', credentialId: 'cred-1', filename: 'gone.zip', size: 1, blob: Buffer.alloc(1), createdAt: new Date(),
      credential: { projectId: 'proj-1' },
    });
    (prisma.credentialFile.delete as MockFn).mockResolvedValue({});
    // B3：删除后重读凭据必须带 files include（真实行形状——findUnique 带 include 才有 files 键；
    // mock 返回删除后状态：被删文件已不在列表——生产时序是先删 file 再重读 credential）
    (prisma.credential.findUnique as MockFn).mockResolvedValue({
      ...mockCredentialRow,
      files: [{ id: 'f2', filename: 'keep.zip', size: 2, createdAt: new Date() }],
    });
    const result = await deleteCredentialFile('cred-1', 'f1', 'proj-1');
    expect(result.removedFilename).toBe('gone.zip');
    // before = 删除前完整文件列表（重读行剩余文件在前，被删文件追加尾部——集合语义无顺序）
    expect(result.before.files).toEqual([{ filename: 'keep.zip' }, { filename: 'gone.zip' }]);
    // after = 剩余文件（按 id 过滤，非「只剩被删文件」的失真形状）
    expect(result.after.files).toEqual([{ filename: 'keep.zip' }]);
  });

  it('downloadCredentialFile：不存在 → CRED_003；跨项目/不属于该凭据 → CRED_003；成功解密等价', async () => {
    (prisma.credentialFile.findUnique as MockFn).mockResolvedValueOnce(null);
    await expect(downloadCredentialFile('nope', 'cred-1', 'proj-1')).rejects.toMatchObject({ code: 'CRED_003' });

    (prisma.credentialFile.findUnique as MockFn).mockResolvedValueOnce({
      id: 'f1', credentialId: 'cred-1', filename: 'a.bin', size: 3, blob: Buffer.alloc(1), createdAt: new Date(),
      credential: { projectId: 'proj-9' },
    });
    await expect(downloadCredentialFile('f1', 'cred-1', 'proj-1')).rejects.toMatchObject({ code: 'CRED_003' });

    (prisma.credentialFile.findUnique as MockFn).mockResolvedValueOnce({
      id: 'f1', credentialId: 'other-cred', filename: 'a.bin', size: 3, blob: Buffer.alloc(1), createdAt: new Date(),
      credential: { projectId: 'proj-1' },
    });
    await expect(downloadCredentialFile('f1', 'cred-1', 'proj-1')).rejects.toMatchObject({ code: 'CRED_003' });

    const plain = Buffer.from('file-bytes');
    const { encryptBuffer } = await import('../utils/encryption.js');
    const blob = (encryptBuffer as MockFn)(plain);
    (prisma.credentialFile.findUnique as MockFn).mockResolvedValueOnce({
      id: 'f1', credentialId: 'cred-1', filename: 'a.bin', size: plain.length, blob, createdAt: new Date(),
      credential: { projectId: 'proj-1' },
    });
    const result = await downloadCredentialFile('f1', 'cred-1', 'proj-1');
    expect(result.filename).toBe('a.bin');
    expect(result.blob).toEqual(plain);
  });
});

describe('级联计数与审计（批次 C 接线 + spec §10）', () => {
  beforeEach(() => vi.clearAllMocks());

  it('countCredentialsByProject / countCredentialsByConnection', async () => {
    (prisma.credential.count as MockFn).mockResolvedValue(7);
    expect(await countCredentialsByProject('p1')).toBe(7);
    expect((prisma.credential.count as MockFn).mock.calls[0]?.[0]).toEqual({ where: { projectId: 'p1' } });
    expect(await countCredentialsByConnection('c1')).toBe(7);
    expect((prisma.credential.count as MockFn).mock.calls[1]?.[0]).toEqual({ where: { connectionId: 'c1' } });
  });

  it('writeCredentialAudit：resource=credential + detail 脱敏 + 成功落行', async () => {
    (prisma.auditLog.create as MockFn).mockResolvedValue({});
    await writeCredentialAudit({
      userId: 'u1', action: 'CREDENTIAL_REVEAL', resourceId: 'cred-1',
      detail: { type: 'PASSWORD_PAIR', label: 'x', projectId: 'p1', password: 'SHOULD-REDACT' },
      ip: '192.168.1.100', userAgent: 'UA',
    });
    const arg = (prisma.auditLog.create as MockFn).mock.calls[0]?.[0];
    expect(arg.data.action).toBe('CREDENTIAL_REVEAL');
    expect(arg.data.resource).toBe('credential');
    expect(arg.data.result).toBe('success');
    const detail = JSON.parse(arg.data.detail);
    expect(detail.password).toBe('[REDACTED]');
    expect(arg.data.ip).toBe('192.168.1.*');
    expect(arg.data.userAgent).toBe('UA');
  });

  it('writeCredentialAudit：result=failure 形状（B5 权限拒绝落行——detail {attempted, role}）', async () => {
    (prisma.auditLog.create as MockFn).mockResolvedValue({});
    await writeCredentialAudit({
      userId: 'u1', action: 'CREDENTIAL_REVEAL', resourceId: 'cred-1', result: 'failure',
      detail: { attempted: 'reveal', role: 'viewer' },
    });
    const arg = (prisma.auditLog.create as MockFn).mock.calls[0]?.[0];
    expect(arg.data.action).toBe('CREDENTIAL_REVEAL');
    expect(arg.data.result).toBe('failure');
    expect(JSON.parse(arg.data.detail)).toEqual({ attempted: 'reveal', role: 'viewer' });
  });

  it('writeCredentialAudit：落库失败不传播（仅日志）', async () => {
    (prisma.auditLog.create as MockFn).mockRejectedValue(new Error('db down'));
    await expect(writeCredentialAudit({
      userId: 'u1', action: 'CREDENTIAL_CREATE', resourceId: 'c', detail: {},
    })).resolves.toBeUndefined();
  });
});

describe('列表（listCredentials）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.user.findMany as MockFn).mockResolvedValue([{ id: 'user-1', nickname: '甲' }]);
  });

  it('按项目过滤 + files 展开 + payload 不回传', async () => {
    const withFiles = { ...mockCredentialRow, files: [{ id: 'f1', filename: 'a.zip', size: 3, createdAt: new Date() }] };
    (prisma.credential.findMany as MockFn).mockResolvedValue([withFiles]);
    const { data } = await listCredentials('proj-1');
    expect((prisma.credential.findMany as MockFn).mock.calls[0]?.[0].where).toEqual({ projectId: 'proj-1' });
    expect(data[0]!.files[0]!.filename).toBe('a.zip');
    expect(data[0]!).not.toHaveProperty('payload');
    expect(data[0]!.createdBy).toEqual({ id: 'user-1', nickname: '甲' });
  });

  it('connectionId 过滤附加凭据（chip 场景）', async () => {
    (prisma.credential.findMany as MockFn).mockResolvedValue([]);
    await listCredentials('proj-1', 'c1');
    expect((prisma.credential.findMany as MockFn).mock.calls[0]?.[0].where).toEqual({ projectId: 'proj-1', connectionId: 'c1' });
  });
});
