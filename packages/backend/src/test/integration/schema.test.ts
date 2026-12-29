import { describe, it, expect, afterEach, vi } from 'vitest';
import { setupTestDb } from '../helpers/testDb.js';

// 真实 SQLite migration 在并行满载（如 root pnpm -r test）下可能超过默认 5s，放宽到 15s；
// #47 后迁移 5→6（add_project_status 表重建迁移），满载冷启动实测 17-19s——重标定 30s
vi.setConfig({ testTimeout: 30_000 });

const instances: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (instances.length) await instances.pop()!();
});

describe('schema 约束（真实 SQLite）', () => {
  it('migrate deploy 建出 12 张表', async () => {
    const { prisma, cleanUp } = await setupTestDb();
    instances.push(cleanUp);
    const tables = await prisma.$queryRaw<Array<{ name: string }>>`
      SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'
    `;
    const names = tables.map((t) => t.name).sort();
    expect(names).toEqual(['audit_logs', 'connections', 'credential_files', 'credentials', 'notification_queue', 'password_reset_tokens', 'project_members', 'projects', 'sessions', 'system_settings', 'two_factor_recovery_codes', 'users']);
  });

  it('@@unique([projectId, name]) 抛 P2002', async () => {
    const { prisma, cleanUp } = await setupTestDb();
    instances.push(cleanUp);
    await prisma.project.create({ data: { id: 'p1', name: 'dup', createdBy: 'u1', updatedBy: 'u1' } });
    await expect(
      prisma.project.create({ data: { id: 'p2', name: 'dup', createdBy: 'u1', updatedBy: 'u1' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('user→session onDelete Cascade', async () => {
    const { prisma, cleanUp } = await setupTestDb();
    instances.push(cleanUp);
    await prisma.user.create({ data: { id: 'u1', username: 'a', nickname: 'A', passwordHash: 'h', role: 'user' } });
    await prisma.session.create({ data: { id: 's1', userId: 'u1', tokenHash: 't', expiresAt: new Date() } });
    await prisma.user.delete({ where: { id: 'u1' } });
    expect(await prisma.session.count()).toBe(0);
  });

  it('connection 自引用 requiredVpnId onDelete SetNull', async () => {
    const { prisma, cleanUp } = await setupTestDb();
    instances.push(cleanUp);
    await prisma.project.create({ data: { id: 'p1', name: 'proj', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.connection.create({ data: { id: 'c1', projectId: 'p1', name: 'vpn', host: 'h', protocol: 'VPN', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.connection.create({ data: { id: 'c2', projectId: 'p1', name: 'ssh', host: 'h', protocol: 'SSH', requiredVpnId: 'c1', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.connection.delete({ where: { id: 'c1' } });
    const c2 = await prisma.connection.findUnique({ where: { id: 'c2' } });
    expect(c2?.requiredVpnId).toBeNull();
  });

  it('user→auditLog onDelete SetNull', async () => {
    const { prisma, cleanUp } = await setupTestDb();
    instances.push(cleanUp);
    await prisma.user.create({ data: { id: 'u1', username: 'a', nickname: 'A', passwordHash: 'h', role: 'user' } });
    await prisma.auditLog.create({ data: { userId: 'u1', action: 'AUTH_LOGIN', resource: 'user', resourceId: 'u1' } });
    await prisma.user.delete({ where: { id: 'u1' } });
    const log = await prisma.auditLog.findFirst();
    expect(log?.userId).toBeNull();
  });

  // ─── 凭据保管库（spec §3 三表 + §8 级联语义）───

  it('credential→files onDelete Cascade', async () => {
    const { prisma, cleanUp } = await setupTestDb();
    instances.push(cleanUp);
    await prisma.project.create({ data: { id: 'p1', name: 'p', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.credential.create({ data: { id: 'cr1', projectId: 'p1', type: 'SECURE_NOTE', label: 'n', payload: 'v1:x:y:z', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.credentialFile.create({ data: { id: 'f1', credentialId: 'cr1', filename: 'a.zip', size: 1, blob: Buffer.from('x') } });
    await prisma.credential.delete({ where: { id: 'cr1' } });
    expect(await prisma.credentialFile.count()).toBe(0);
  });

  it('connection 删除级联其附加凭据，通用凭据保留（spec §8）', async () => {
    const { prisma, cleanUp } = await setupTestDb();
    instances.push(cleanUp);
    await prisma.project.create({ data: { id: 'p1', name: 'p', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.connection.create({ data: { id: 'c1', projectId: 'p1', name: 'vpn', host: 'h', protocol: 'VPN', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.credential.create({ data: { id: 'crA', projectId: 'p1', connectionId: 'c1', type: 'SECURE_NOTE', label: 'attached', payload: 'v1:x', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.credential.create({ data: { id: 'crB', projectId: 'p1', type: 'SECURE_NOTE', label: 'general', payload: 'v1:x', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.connection.delete({ where: { id: 'c1' } });
    expect(await prisma.credential.findUnique({ where: { id: 'crA' } })).toBeNull();
    expect(await prisma.credential.findUnique({ where: { id: 'crB' } })).not.toBeNull();
  });

  it('project 删除级联全部凭据（通用直接 + 附加经连接间接）', async () => {
    const { prisma, cleanUp } = await setupTestDb();
    instances.push(cleanUp);
    await prisma.project.create({ data: { id: 'p1', name: 'p', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.connection.create({ data: { id: 'c1', projectId: 'p1', name: 'vpn', host: 'h', protocol: 'VPN', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.credential.create({ data: { id: 'crA', projectId: 'p1', type: 'SECURE_NOTE', label: 'g', payload: 'v1:x', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.credential.create({ data: { id: 'crB', projectId: 'p1', connectionId: 'c1', type: 'SECURE_NOTE', label: 'a', payload: 'v1:x', createdBy: 'u1', updatedBy: 'u1' } });
    await prisma.project.delete({ where: { id: 'p1' } });
    expect(await prisma.credential.count()).toBe(0);
    expect(await prisma.credentialFile.count()).toBe(0);
  });

  it('SystemSetting key 主键 update 生效', async () => {
    const { prisma, cleanUp } = await setupTestDb();
    instances.push(cleanUp);
    await prisma.systemSetting.create({ data: { key: 'credential_file_max_mb', value: '30' } });
    await prisma.systemSetting.update({ where: { key: 'credential_file_max_mb' }, data: { value: '40' } });
    const row = await prisma.systemSetting.findUnique({ where: { key: 'credential_file_max_mb' } });
    expect(row?.value).toBe('40');
  });

  it('audit_logs 带 4 个二级索引', async () => {
    const { prisma, cleanUp } = await setupTestDb();
    instances.push(cleanUp);
    const indexes = await prisma.$queryRaw<Array<{ name: string }>>`
      SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='audit_logs' AND name NOT LIKE 'sqlite_%'
    `;
    expect(indexes.map((i) => i.name).sort()).toEqual([
      'audit_logs_action_idx',
      'audit_logs_created_at_idx',
      'audit_logs_resource_resource_id_idx',
      'audit_logs_user_id_idx',
    ]);
  });
});
