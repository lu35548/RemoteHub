// 凭据 export/import 接线（tasks 5.1，spec §9 定稿 Q1/Q2）：
// - 导出携带凭据与文件：payload 密文原样 + blob base64 密文 + 指纹门不变（§9.1）
// - 导入逐文件上限校验：按导入方当前 SystemSetting 上限，超限拒收该文件 + warnings 警告，
//   凭据本体仍导入（不整体失败，§9.2 定稿 Q1）
// - 跨 KEY 导入（含凭据数据在场）422 VAL_001 零写入（AC6，沿用现有指纹门）
// - 旧导出文件（无 credentials 键）导入兼容 = 零凭据（ExportData.version 维持 1，§9.1）
// 「清库」口径同 admin.exportImport：保留操作者 admin（authMiddleware 活凭证），凭据两表显式清。
import '../helpers/env.js';
import request from 'supertest';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setupServerWithDb, teardownServerWithDb, type ServerBootstrap } from '../helpers/serverBootstrap.js';

let b: ServerBootstrap;
let adminToken = '';
let adminId = '';
let editorToken = '';
let projectId = '';
let connectionId = '';

const NOTE_CANARY = 'ROUNDTRIP-NOTE-CANARY';
const PKG_PWD_CANARY = 'ROUNDTRIP-PKG-PWD-CANARY';
const FILE_BYTES = Buffer.alloc(256 * 1024);
const OVERSIZE_BYTES = 2 * 1024 * 1024;
// 上限压到 1MB：真文件(256KB)正常导入；直插文件(2MB)超限拒收——不造 >20MB 大 body，全链小文件
const LIMIT_MB = 1;

/** 前置导出快照形状（测试内消费） */
interface SnapCredential {
  id: string;
  label: string;
  payload: string;
  files: Array<{ filename: string; size: number; blob: string }>;
}

async function apiExport(token: string) {
  return request(b.app).post('/api/v1/admin/export').set('Authorization', `Bearer ${token}`).send({});
}

async function apiImport(token: string, body: unknown) {
  return request(b.app).post('/api/v1/admin/import').set('Authorization', `Bearer ${token}`).send(body as object);
}

/** 业务清库（保留操作者 admin）；凭据两表显式清（connection 级联在 deleteMany 下同样生效，
 * 但显式两步防 adapter 差异），systemSetting **不清**——导入上限校验按「导入方当前」值 */
async function wipeBusinessData(): Promise<void> {
  await b.prisma.credentialFile.deleteMany();
  await b.prisma.credential.deleteMany();
  await b.prisma.projectMember.deleteMany();
  await b.prisma.connection.deleteMany();
  await b.prisma.project.deleteMany();
  await b.prisma.user.deleteMany({ where: { id: { not: adminId } } });
}

/** blob base64（导出文件形状）→ 明文字节 */
function fileBytesFromExport(blobB64: string): Buffer {
  // blob 列存的是「v1 四段 base64 串的 UTF-8 字节」——导出文件里是它的 base64；
  // 先 base64 解码回 v1 串字节，再看 v1: 前缀（密文形态断言用）
  return Buffer.from(blobB64, 'base64');
}

beforeAll(async () => {
  b = await setupServerWithDb();
  const admin = await b.prisma.user.findUniqueOrThrow({ where: { username: 'admin' } });
  adminId = admin.id;
  adminToken = b.adminToken;

  const project = await b.prisma.project.create({
    data: { name: `凭据导出项目-${Date.now()}`, icon: 'lock', createdBy: adminId, updatedBy: adminId },
  });
  projectId = project.id;
  const conn = await b.prisma.connection.create({
    data: { projectId, name: 'ACME-VPN', host: 'vpn.acme.example', protocol: 'VPN', vpnType: 'CUSTOM', createdBy: adminId, updatedBy: adminId },
  });
  connectionId = conn.id;

  // editor 用户 + 入组（导入后 API 层揭示/下载对照用）
  const uniq = Date.now().toString().slice(-6) + Math.floor(Math.random() * 1000);
  const reg = await request(b.app).post('/api/v1/auth/register')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ username: `credexp${uniq}`, password: 'Member123!', nickname: '凭据导出员' });
  expect(reg.status).toBe(201);
  const login = await request(b.app).post('/api/v1/auth/login').send({ username: `credexp${uniq}`, password: 'Member123!' });
  editorToken = login.body.data.accessToken as string;
  const editorUserId = login.body.data.user.id as string;
  await b.prisma.projectMember.create({ data: { projectId, userId: editorUserId, role: 'editor' } });

  // 上限压到 1MB（本套独立临时库的 SystemSetting；导入方校验按此值）
  const put = await request(b.app).put('/api/v1/admin/settings/credential-file-max')
    .set('Authorization', `Bearer ${adminToken}`).send({ maxMb: LIMIT_MB });
  expect(put.status).toBe(200);

  // 造数：通用凭据（SECURE_NOTE）+ 附加凭据（CLIENT_PACKAGE 挂连接）+ 真上传文件
  const credApi = (token: string) => ({
    create: (body: Record<string, unknown>) => request(b.app).post(`/api/v1/projects/${projectId}/credentials`).set('Authorization', `Bearer ${token}`).send(body),
    upload: (credId: string, filename: string, content: Buffer) => request(b.app)
      .post(`/api/v1/projects/${projectId}/credentials/${credId}/files`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send({ filename, contentBase64: content.toString('base64') }),
  });
  const api = credApi(editorToken);

  const note = await api.create({ type: 'SECURE_NOTE', label: '交接笔记', payload: { type: 'SECURE_NOTE', content: NOTE_CANARY } });
  expect(note.status).toBe(201);
  const pkg = await api.create({
    connectionId, type: 'CLIENT_PACKAGE', label: 'ACME VPN 客户端包',
    username: 'vpnops', downloadUrl: 'https://vendor.example/dl',
    payload: { type: 'CLIENT_PACKAGE', password: PKG_PWD_CANARY },
  });
  expect(pkg.status).toBe(201);
  pkgCredentialId = pkg.body.data.id as string;
  noteCredentialId = note.body.data.id as string;

  for (let i = 0; i < FILE_BYTES.length; i += 4096) FILE_BYTES[i] = i % 251;
  const up = await api.upload(pkgCredentialId, 'installer-lite.zip', FILE_BYTES);
  expect(up.status).toBe(201);

  // 直插超限文件（2MB > 1MB）：真密文 blob（encryptBuffer）——上传端点会 422 拦截，故绕行走 prisma
  const { encryptBuffer } = await import('../../utils/encryption.js');
  await b.prisma.credentialFile.create({
    data: {
      credentialId: pkgCredentialId, filename: 'oversize.zip', size: OVERSIZE_BYTES,
      blob: encryptBuffer(Buffer.alloc(OVERSIZE_BYTES)) as unknown as Uint8Array<ArrayBuffer>,
    },
  });
}, 180_000);

let pkgCredentialId = '';
let noteCredentialId = '';

afterAll(() => teardownServerWithDb(b));

// ─── 导出形状（spec §9.1）───

describe('导出携带凭据与文件', () => {
  let data: Record<string, unknown>;

  it('admin 导出 → 200 且 credentials 数组形状齐：payload 密文 v1: + blob base64 解码回 v1: 串', async () => {
    const res = await apiExport(adminToken);
    expect(res.status).toBe(200);
    data = res.body.data as Record<string, unknown>;

    const creds = data.credentials as Array<Record<string, unknown>>;
    expect(Array.isArray(creds)).toBe(true);
    expect(creds.length).toBe(2);

    const pkg = creds.find((c) => c.id === pkgCredentialId)!;
    expect(pkg.label).toBe('ACME VPN 客户端包');
    expect(pkg.connectionId).toBe(connectionId);
    // payload 密文原样（含 v1: 四段形态，机密明文不入导出文件明文层——同 encryptedPass 口径）
    expect(typeof pkg.payload).toBe('string');
    expect((pkg.payload as string).startsWith('v1:')).toBe(true);
    expect(pkg.payload as string).not.toContain(PKG_PWD_CANARY);
    expect((pkg.payload as string).split(':')).toHaveLength(4);

    // files：真文件 + 直插超限文件都在（导入端拒收是导入侧语义）
    const files = pkg.files as Array<Record<string, unknown>>;
    expect(files.length).toBe(2);
    expect(files.map((f) => f.filename).sort()).toEqual(['installer-lite.zip', 'oversize.zip']);
    for (const f of files) {
      expect(typeof f.blob).toBe('string');
      // blob = v1 四段串的 UTF-8 字节的 base64——解码后必须回到 v1: 形态
      const decoded = fileBytesFromExport(f.blob as string);
      expect(decoded.toString('utf8').startsWith('v1:')).toBe(true);
      expect(decoded.toString('utf8')).not.toContain('CANARY');
      expect(decoded.toString('utf8').split(':')).toHaveLength(4);
    }
    // size 明文口径 = 加密前字节数
    expect(files.find((f) => f.filename === 'installer-lite.zip')!.size).toBe(FILE_BYTES.length);
    expect(files.find((f) => f.filename === 'oversize.zip')!.size).toBe(OVERSIZE_BYTES);
  }, 60_000);

  it('通用凭据（connectionId=null）随导出；审计 counts 含 credentials 键', async () => {
    const creds = data.credentials as Array<Record<string, unknown>>;
    const note = creds.find((c) => c.id === noteCredentialId)!;
    expect(note.connectionId).toBeNull();
    expect((note.payload as string).startsWith('v1:')).toBe(true);

    const row = await b.prisma.auditLog.findFirst({ where: { action: 'SYSTEM_BACKUP', result: 'success' }, orderBy: { createdAt: 'desc' } });
    const detail = JSON.parse(row!.detail ?? '{}') as { after?: { counts?: Record<string, number> } };
    expect(detail.after?.counts?.credentials).toBe(2);
  }, 30_000);
});

// ─── AC6：跨 KEY 拒绝 ───

describe('跨 KEY 导入拒绝（AC6）', () => {
  it('指纹不匹配（凭据数据在场）→ 422 VAL_001 零写入', async () => {
    const exported = (await apiExport(adminToken)).body.data as Record<string, unknown>;
    const tampered = { ...exported, encryptionKeyFingerprint: 'deadbeef' };

    const before = await b.prisma.credential.count();
    const res = await apiImport(adminToken, tampered);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VAL_001');
    expect(await b.prisma.credential.count()).toBe(before); // 指纹门先于事务，凭据零写入
  }, 60_000);
});

// ─── 全链还原（导出→清库→导入，AC7）───

describe('全链还原：导出→清库→导入（AC7）', () => {
  let snap: SnapCredential[];

  it('导出→清库→导入 → 200 + warnings 恰一条含被拒文件名与上限值 + credentials 计数', async () => {
    const exported = (await apiExport(adminToken)).body.data as Record<string, unknown>;
    snap = (exported.credentials as SnapCredential[]).map((c) => ({
      id: c.id, label: c.label, payload: c.payload, files: c.files,
    }));

    await wipeBusinessData();

    const res = await apiImport(adminToken, exported);
    expect(res.status).toBe(200);
    const result = res.body.data as { credentials: number; warnings: string[] };
    expect(result.credentials).toBe(2);
    // 超限拒收警告（spec §9.3 文案：含凭据 label、文件名、大小、上限值）
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('ACME VPN 客户端包');
    expect(result.warnings[0]).toContain('oversize.zip');
    expect(result.warnings[0]).toContain('2.0 MB');
    expect(result.warnings[0]).toContain(`${LIMIT_MB}MB`);
  }, 120_000);

  it('凭据本体还原：payload 密文字面恒等 + 明文元数据还原 + 揭示明文与恢复前一致', async () => {
    const { decrypt } = await import('../../utils/encryption.js');
    const rows = await b.prisma.credential.findMany();
    expect(rows.length).toBe(2);
    for (const s of snap) {
      const row = rows.find((r) => r.id === s.id)!;
      expect(row).toBeDefined();
      expect(row.payload).toBe(s.payload); // 密文字文原样（不重加密，幂等重导恒等）
      expect(row.label).toBe(s.label);
      const parsed = JSON.parse(decrypt(row.payload)) as Record<string, unknown>;
      // 揭示明文与恢复前一致（AC11 同款口径在导入链路的等价验证）
      if (row.type === 'SECURE_NOTE') expect(parsed.content).toBe(NOTE_CANARY);
      if (row.type === 'CLIENT_PACKAGE') expect(parsed.password).toBe(PKG_PWD_CANARY);
    }
    const pkg = rows.find((r) => r.id === pkgCredentialId)!;
    expect(pkg.connectionId).toBe(connectionId); // 附加挂靠还原
  }, 30_000);

  it('文件还原：未超限文件字节级一致（sha256 对照）+ 可下载；超限文件被拒收（列表无此项，AC7）', async () => {
    const { decryptBuffer } = await import('../../utils/encryption.js');
    const pkgFiles = await b.prisma.credentialFile.findMany({ where: { credentialId: pkgCredentialId } });
    // AC7：超限文件拒收（凭据文件列表中不存在）；未超限文件正常导入
    expect(pkgFiles.map((f) => f.filename).sort()).toEqual(['installer-lite.zip']);
    const kept = pkgFiles.find((f) => f.filename === 'installer-lite.zip')!;
    expect(kept.size).toBe(FILE_BYTES.length);
    const plain = decryptBuffer(kept.blob);
    expect(crypto.createHash('sha256').update(plain).digest('hex'))
      .toBe(crypto.createHash('sha256').update(FILE_BYTES).digest('hex'));

    // API 层可下载（members 随导入文件还原，此处兜底 upsert 防前序用例差异）
    const editor = await b.prisma.user.findFirst({ where: { username: { startsWith: 'credexp' } } });
    await b.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: editor!.id } },
      create: { projectId, userId: editor!.id, role: 'editor' },
      update: { role: 'editor' },
    });
    const dl = await request(b.app)
      .get(`/api/v1/projects/${projectId}/credentials/${pkgCredentialId}/files/${kept.id}`)
      .set('Authorization', `Bearer ${editorToken}`);
    expect(dl.status).toBe(200);
    expect(dl.body).toBeInstanceOf(Buffer);
    expect((dl.body as Buffer).equals(FILE_BYTES)).toBe(true);

    // 揭示 API 明文一致（AC7 链路收口）
    const reveal = await request(b.app)
      .post(`/api/v1/projects/${projectId}/credentials/${pkgCredentialId}/reveal`)
      .set('Authorization', `Bearer ${editorToken}`).send({});
    expect(reveal.status).toBe(200);
    expect(reveal.body.data.password).toBe(PKG_PWD_CANARY);
  }, 60_000);

  it('旧导出文件兼容：无 credentials 键 → 200 零凭据导入 warnings 空', async () => {
    const exported = (await apiExport(adminToken)).body.data as Record<string, unknown>;
    const legacy = { ...exported };
    delete legacy.credentials;

    await wipeBusinessData();
    const res = await apiImport(adminToken, legacy);
    expect(res.status).toBe(200);
    const result = res.body.data as { credentials: number; warnings: string[] };
    expect(result.credentials).toBe(0);
    expect(result.warnings).toEqual([]);
    expect(await b.prisma.credential.count()).toBe(0);
  }, 120_000);
});

// ─── 导入校验负例 ───

describe('导入校验：credentials 形状与引用完整性（VAL_001 快速失败零写入）', () => {
  it('credentials 非数组 / 悬空 projectId / 悬空 connectionId / 非法 type / 文件缺 blob → 422 零落库', async () => {
    const exported = (await apiExport(adminToken)).body.data as Record<string, unknown>;
    const baseCred = ((exported.credentials as Array<Record<string, unknown>>)[0] ?? {}) as Record<string, unknown>;
    const mini = (): Record<string, unknown> => ({
      ...exported,
      credentials: [{ ...baseCred, id: 'bad-cred-1' }],
    });
    const cases: Array<[string, (d: Record<string, unknown>) => void]> = [
      ['credentials 非数组', (d) => { d.credentials = 'nope'; }],
      ['悬空 projectId', (d) => { ((d.credentials as Array<Record<string, unknown>>)[0] as Record<string, unknown>).projectId = 'no-such-project'; }],
      ['悬空 connectionId', (d) => { ((d.credentials as Array<Record<string, unknown>>)[0] as Record<string, unknown>).connectionId = 'no-such-conn'; }],
      ['非法 type', (d) => { ((d.credentials as Array<Record<string, unknown>>)[0] as Record<string, unknown>).type = 'SECRET_MATRIX'; }],
      ['payload 非字符串', (d) => { ((d.credentials as Array<Record<string, unknown>>)[0] as Record<string, unknown>).payload = 123; }],
      ['文件缺 blob', (d) => {
        const c0 = (d.credentials as Array<Record<string, unknown>>)[0] as Record<string, unknown>;
        c0.files = [{ filename: 'x.bin', size: 3 }];
      }],
    ];
    for (const [name, mutate] of cases) {
      const payload = mini();
      mutate(payload);
      const res = await apiImport(adminToken, payload);
      expect(res.status, `应 422：${name}`).toBe(422);
      expect(res.body.error.code).toBe('VAL_001');
    }
    // 零落库（校验先于事务）
    expect(await b.prisma.credential.count({ where: { id: 'bad-cred-1' } })).toBe(0);
  }, 60_000);
});

// ─── #98：导入端按实际解码字节数执行单文件上限（绕过负例）───

describe('#98 绕过负例：f.size 自报小值携大 blob', () => {
  it('size 报 1000 但 blob 实际解码超上限 → 该文件拒收 + warnings 恰一条 + 无 DB 行 + 同批诚实文件入库可下载', async () => {
    const { encryptBuffer } = await import('../../utils/encryption.js');

    // 谎报文件：1.5MB 真字节加密 → blob 解码后 ≈2.1MB（> 1MB 上限），f.size 却报 1000
    const liePlain = Buffer.alloc(1536 * 1024, 0x3c);
    const lieBlob = encryptBuffer(liePlain).toString('base64');
    expect(Buffer.from(lieBlob, 'base64').length).toBeGreaterThan(LIMIT_MB * 1024 * 1024);

    // 诚实文件：64KB 真字节（blob 解码后远小于上限，f.size 与实际一致）
    const honestBytes = Buffer.alloc(64 * 1024, 0x5a);
    const honestBlob = encryptBuffer(honestBytes).toString('base64');

    // 手工构造导出文件形状：fresh export 保 users/projects/conns/members 引用完整性，仅换 credentials
    const exported = (await apiExport(adminToken)).body.data as Record<string, unknown>;
    const payload = { ...exported, credentials: [{
      id: 'bypass-cred-98', label: '旁路凭据', type: 'SECURE_NOTE',
      projectId, connectionId: null,
      payload: 'v1:AA:BB:CC', createdBy: adminId, updatedBy: adminId,
      notes: null, username: null, encryptedPass: null, totpSecret: null, downloadUrl: null,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      files: [
        { filename: 'honest.zip', size: honestBytes.length, blob: honestBlob },
        { filename: 'lie.zip', size: 1000, blob: lieBlob },
      ],
    }] };

    const res = await apiImport(adminToken, payload);
    expect(res.status).toBe(200);
    const result = res.body.data as { credentials: number; warnings: string[] };
    expect(result.credentials).toBe(1);
    // 谎报文件拒收警告：恰一条，含凭据 label、文件名、上限值（文案口径同超限正例）
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('旁路凭据');
    expect(result.warnings[0]).toContain('lie.zip');
    expect(result.warnings[0]).toContain(`上限 ${LIMIT_MB}MB`);

    // 谎报文件无 DB 行；诚实文件入库
    expect(await b.prisma.credentialFile.count({ where: { credentialId: 'bypass-cred-98', filename: 'lie.zip' } })).toBe(0);
    const honestRow = await b.prisma.credentialFile.findFirst({ where: { credentialId: 'bypass-cred-98', filename: 'honest.zip' } });
    expect(honestRow).not.toBeNull();

    // 同批诚实文件可下载且字节级一致（成员兜底 upsert 同既有用例口径）
    const editor = await b.prisma.user.findFirst({ where: { username: { startsWith: 'credexp' } } });
    await b.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: editor!.id } },
      create: { projectId, userId: editor!.id, role: 'editor' },
      update: { role: 'editor' },
    });
    const dl = await request(b.app)
      .get(`/api/v1/projects/${projectId}/credentials/bypass-cred-98/files/${honestRow!.id}`)
      .set('Authorization', `Bearer ${editorToken}`);
    expect(dl.status).toBe(200);
    expect(dl.body).toBeInstanceOf(Buffer);
    expect((dl.body as Buffer).equals(honestBytes)).toBe(true);
  }, 120_000);
});
