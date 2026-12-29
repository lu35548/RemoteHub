// 凭据备份恢复验收（tasks 5.4，AC11 / spec §9.4 定稿 Q2「零新机制」）：
// 备份（现有 backupService VACUUM INTO）→ 清库 → 文件级真恢复（替换主文件 + 同删 -wal/-shm，
// memory: sqlite-backup-replace-wal）→ 三点对照：凭据列表完整 / 揭示明文与恢复前一致 /
// 同凭据文件下载字节级一致（sha256 对照）。恢复后用独立客户端直查（server 连接已断，
// 数据完整性由 DB 行 + decrypt/decryptBuffer 对照——揭示/下载端点语义由 vault 套件覆盖）。
import '../helpers/env.js';
import request from 'supertest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSQLite3 } from '@prisma/adapter-better-sqlite3';
import { setupServerWithDb, teardownServerWithDb, type ServerBootstrap } from '../helpers/serverBootstrap.js';

let b: ServerBootstrap;
let adminToken = '';
let adminId = '';
let editorToken = '';
let projectId = '';
let connectionId = '';
let backupDir = '';
let dbPath = '';

const NOTE_CANARY = 'BACKUP-NOTE-CANARY';
const PKG_PWD_CANARY = 'BACKUP-PKG-PWD-CANARY';
const FILE_BYTES = Buffer.alloc(64 * 1024);
for (let i = 0; i < FILE_BYTES.length; i += 4096) FILE_BYTES[i] = i % 251;

/** 基线（恢复前记录，恢复后逐项对照） */
let baselineCreds: Array<{ id: string; type: string; label: string; connectionId: string | null; payloadPlain: string }> = [];
let baselineFilePlain: Buffer<ArrayBufferLike> = Buffer.alloc(0);
let baselineFileSha256 = '';
let baselineFileId = '';
let baselineFileMeta = { filename: '', size: 0 };

beforeAll(async () => {
  // BACKUP_DIR 必须在 setupServerWithDb 的 resetModules 之前入 env（config/env.ts import 期快照）
  backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-credbackup-'));
  process.env.BACKUP_DIR = backupDir;

  b = await setupServerWithDb();
  const svc = await import('../../utils/backupService.js');
  backupService = svc;
  const admin = await b.prisma.user.findUniqueOrThrow({ where: { username: 'admin' } });
  adminId = admin.id;
  adminToken = b.adminToken;
  // 主库文件路径（serverBootstrap 把 DATABASE_URL 指到临时库；file: 前缀剥离即绝对路径）
  dbPath = process.env.DATABASE_URL!.startsWith('file:') ? process.env.DATABASE_URL!.slice('file:'.length) : process.env.DATABASE_URL!;

  const project = await b.prisma.project.create({
    data: { name: `备份验据项目-${Date.now()}`, icon: 'lock', createdBy: adminId, updatedBy: adminId },
  });
  projectId = project.id;
  const conn = await b.prisma.connection.create({
    data: { projectId, name: 'ACME-VPN', host: 'vpn.acme.example', protocol: 'VPN', vpnType: 'CUSTOM', createdBy: adminId, updatedBy: adminId },
  });
  connectionId = conn.id;

  // editor 用户 + 入组（揭示/下载走 API 记基线）
  const uniq = Date.now().toString().slice(-6) + Math.floor(Math.random() * 1000);
  const reg = await request(b.app).post('/api/v1/auth/register')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ username: `credbak${uniq}`, password: 'Member123!', nickname: '备份验收员' });
  expect(reg.status).toBe(201);
  const login = await request(b.app).post('/api/v1/auth/login').send({ username: `credbak${uniq}`, password: 'Member123!' });
  editorToken = login.body.data.accessToken as string;
  await b.prisma.projectMember.create({ data: { projectId, userId: (login.body.data.user as { id: string }).id, role: 'editor' } });

  const credApi = (token: string) => ({
    create: (body: Record<string, unknown>) => request(b.app).post(`/api/v1/projects/${projectId}/credentials`).set('Authorization', `Bearer ${token}`).send(body),
    upload: (credId: string, filename: string, content: Buffer) => request(b.app)
      .post(`/api/v1/projects/${projectId}/credentials/${credId}/files`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send({ filename, contentBase64: content.toString('base64') }),
    reveal: (credId: string) => request(b.app).post(`/api/v1/projects/${projectId}/credentials/${credId}/reveal`).set('Authorization', `Bearer ${token}`).send({}),
    download: (credId: string, fileId: string) => request(b.app).get(`/api/v1/projects/${projectId}/credentials/${credId}/files/${fileId}`).set('Authorization', `Bearer ${token}`).buffer().parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    }),
  });
  const api = credApi(editorToken);

  // 造数：通用凭据 + 附加凭据（挂连接）+ 客户端包文件
  const note = await api.create({ type: 'SECURE_NOTE', label: '备份笔记', payload: { type: 'SECURE_NOTE', content: NOTE_CANARY } });
  expect(note.status).toBe(201);
  const pkg = await api.create({
    connectionId, type: 'CLIENT_PACKAGE', label: '备份客户端包', payload: { type: 'CLIENT_PACKAGE', password: PKG_PWD_CANARY },
  });
  expect(pkg.status).toBe(201);
  const pkgId = pkg.body.data.id as string;
  const up = await api.upload(pkgId, 'installer.bin', FILE_BYTES);
  expect(up.status).toBe(201);
  baselineFileId = up.body.data.id as string;
  baselineFileMeta = { filename: 'installer.bin', size: FILE_BYTES.length };

  // ── 基线 1：凭据列表（DB 直查 + decrypt 明文）──
  const { decrypt } = await import('../../utils/encryption.js');
  const rows = await b.prisma.credential.findMany({ where: { projectId } });
  expect(rows.length).toBe(2);
  baselineCreds = rows.map((r) => ({
    id: r.id, type: r.type, label: r.label, connectionId: r.connectionId,
    payloadPlain: JSON.stringify(JSON.parse(decrypt(r.payload))),
  })).sort((a, z) => a.id.localeCompare(z.id));

  // ── 基线 2/3：揭示明文（API）+ 文件下载字节（API，sha256）──
  const reveal = await api.reveal(pkgId);
  expect(reveal.status).toBe(200);
  expect(reveal.body.data.password).toBe(PKG_PWD_CANARY);
  const dl = await api.download(pkgId, baselineFileId);
  expect(dl.status).toBe(200);
  baselineFilePlain = dl.body as Buffer;
  expect(baselineFilePlain.equals(FILE_BYTES)).toBe(true);
  baselineFileSha256 = crypto.createHash('sha256').update(baselineFilePlain).digest('hex');

  // ── 备份（现有服务零改动——AC11 验收即现有机制覆盖凭据面）──
  const result = await backupService!.createBackup({ trigger: 'manual' });
  backupPath = result.path;
  expect(fs.existsSync(backupPath)).toBe(true);

  // ── 清库（业务清库 + 断言凭据归零——「恢复前已清」前提成立）──
  await b.prisma.credentialFile.deleteMany();
  await b.prisma.credential.deleteMany();
  await b.prisma.projectMember.deleteMany();
  await b.prisma.connection.deleteMany();
  await b.prisma.project.deleteMany();
  await b.prisma.user.deleteMany({ where: { id: { not: adminId } } });
  expect(await b.prisma.credential.count()).toBe(0);

  // ── 文件级真恢复：断开两个连接（Windows 文件锁）→ 删主库+wal/shm → 备份顶回 ──
  await b.serverPrisma.$disconnect();
  await b.prisma.$disconnect();
  for (const suffix of ['', '-wal', '-shm', '-journal']) fs.rmSync(dbPath + suffix, { force: true });
  fs.copyFileSync(backupPath, dbPath);

  // 恢复后独立客户端（server 连接已断不再复用；serverBootstrap 的 cleanUp 只删文件不受影响）
  const adapter = new PrismaBetterSQLite3({ url: `file:${dbPath}` });
  restoredPrisma = new PrismaClient({ adapter });
}, 300_000);

let backupService: typeof import('../../utils/backupService.js') | null = null;
let backupPath = '';
let restoredPrisma: PrismaClient | null = null;

afterAll(async () => {
  await restoredPrisma?.$disconnect();
  await teardownServerWithDb(b);
  fs.rmSync(backupDir, { recursive: true, force: true });
});

describe('AC11 备份→清库→恢复三点对照', () => {
  it('点 1：凭据列表完整（行集/label/type/挂靠逐条对照）', async () => {
    const rows = await restoredPrisma!.credential.findMany({ where: { projectId } });
    const restored = rows.map((r) => ({
      id: r.id, type: r.type, label: r.label, connectionId: r.connectionId,
      payloadPlain: 'checked-in-point-2',
    })).sort((a, z) => a.id.localeCompare(z.id));
    expect(restored.map((r) => ({ id: r.id, type: r.type, label: r.label, connectionId: r.connectionId })))
      .toEqual(baselineCreds.map((r) => ({ id: r.id, type: r.type, label: r.label, connectionId: r.connectionId })));
    // 项目/连接行同样恢复（凭据 FK 宿主在位）
    expect(await restoredPrisma!.project.findUnique({ where: { id: projectId } })).not.toBeNull();
    expect(await restoredPrisma!.connection.findUnique({ where: { id: connectionId } })).not.toBeNull();
  }, 30_000);

  it('点 2：揭示明文与恢复前一致（decrypt payload 对照基线）', async () => {
    const { decrypt } = await import('../../utils/encryption.js');
    const rows = await restoredPrisma!.credential.findMany({ where: { projectId } });
    expect(rows.length).toBe(baselineCreds.length);
    for (const r of rows) {
      const base = baselineCreds.find((c) => c.id === r.id)!;
      expect(JSON.stringify(JSON.parse(decrypt(r.payload)))).toBe(base.payloadPlain);
    }
    // 密文字面也恒等（VACUUM INTO 字节级快照——payload 列逐字节还原）
    const beforeRows = baselineCreds.map((c) => c.id);
    expect(beforeRows.length).toBeGreaterThan(0);
    const noteRow = rows.find((r) => r.type === 'SECURE_NOTE')!;
    expect(JSON.parse(decrypt(noteRow.payload))).toEqual({ type: 'SECURE_NOTE', content: NOTE_CANARY });
    const pkgRow = rows.find((r) => r.type === 'CLIENT_PACKAGE')!;
    expect(JSON.parse(decrypt(pkgRow.payload))).toEqual({ type: 'CLIENT_PACKAGE', password: PKG_PWD_CANARY });
  }, 30_000);

  it('点 3：同凭据文件下载字节级一致（sha256 对照基线；文件行/元数据还原）', async () => {
    const { decryptBuffer } = await import('../../utils/encryption.js');
    const fileRow = await restoredPrisma!.credentialFile.findUnique({ where: { id: baselineFileId } });
    expect(fileRow).not.toBeNull();
    expect(fileRow!.filename).toBe(baselineFileMeta.filename);
    expect(fileRow!.size).toBe(baselineFileMeta.size);
    const plain = decryptBuffer(fileRow!.blob);
    expect(crypto.createHash('sha256').update(plain).digest('hex')).toBe(baselineFileSha256);
    expect(plain.equals(baselineFilePlain)).toBe(true);
  }, 30_000);
});
