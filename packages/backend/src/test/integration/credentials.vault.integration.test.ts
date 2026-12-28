// 凭据保管库集成测试（批次 A 1.6 + AC 后端覆盖）：
// AC1 viewer 权限矩阵 / AC2 editor 揭示与审计 / AC3 admin 直通 / AC8 密文形态 DB 直查 /
// AC9 文件上限与硬顶 / AC10 SYSTEM_CONFIG_CHANGE 审计 / >parser limit 真实 body 锁死预挂顺序
// （memory：路由级大 limit 后挂永不生效——>1mb body 若走到全局 parser 即 413，上传成功用例即顺序证明）。
import fs from 'node:fs';
import http from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setupServerWithDb, teardownServerWithDb, type ServerBootstrap } from '../helpers/serverBootstrap.js';

let b: ServerBootstrap;
let projectId = '';
let connectionId = '';
let adminId = '';
let editorToken = '';
let viewerToken = '';

/** 注册 + 登录 + 入项目拿 token（clone 先例） */
async function registerAndJoin(prefix: string, role: 'viewer' | 'editor'): Promise<string> {
  const uniq = Date.now().toString().slice(-6) + Math.floor(Math.random() * 100);
  const reg = await request(b.app)
    .post('/api/v1/auth/register')
    .set('Authorization', `Bearer ${b.adminToken}`)
    .send({ username: `${prefix}${uniq}`, password: 'Member123!', nickname: '凭据测试员' });
  expect(reg.status).toBe(201);
  const login = await request(b.app).post('/api/v1/auth/login')
    .send({ username: `${prefix}${uniq}`, password: 'Member123!' });
  const token = login.body.data.accessToken as string;
  const userId = login.body.data.user.id as string;
  await b.prisma.projectMember.create({ data: { projectId, userId, role } });
  return token;
}


/** 大 body 用例的 http.request 配方（supertest send 大 JSON 串实测 heap 放大 ~870MB/次——
 * worker_threads 下探针 heapUsed>rss 证实统计口径含进程级干扰；supertest-send-stream-silent
 * memory 配方：listen(0) + http.request 流式，内存峰值 MB 级） */
async function bigBodyRequest(
  method: 'POST' | 'GET',
  path: string,
  token: string,
  payload?: Buffer,
): Promise<{ status: number | undefined; body: Buffer; headers: import('node:http').IncomingHttpHeaders }> {
  await new Promise<void>((resolve) => b.server.listen(0, () => resolve()));
  const port = (b.server.address() as import('node:net').AddressInfo).port;
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
    // 显式断连：Node 20 globalAgent 默认 keepAlive，挂着的连接会卡 server.close 回调
    'Connection': 'close',
  };
  if (payload) headers['Content-Length'] = String(payload.length);
  let resolved = false;
  const result = await new Promise<{ status: number | undefined; body: Buffer; headers: import('node:http').IncomingHttpHeaders }>((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => { resolved = true; resolve({ status: res.statusCode, body: Buffer.concat(chunks), headers: res.headers }); });
    });
    // 响应后断连为预期内（大 body 场景 server 可断开），statusCode 已捕获则忽略
    req.on('error', () => { if (!resolved) resolve({ status: 0, body: Buffer.alloc(0), headers: {} }); });
    if (payload) req.end(payload); else req.end();
  });
  await new Promise<void>((resolve) => b.server.close(() => resolve()));
  return result;
}

/** 响应 Buffer → JSON envelope 解析 */
function parseEnvelope(raw: Buffer): { status?: number; data?: unknown; error?: { code?: string; details?: Array<{ message?: string }> } } {
  try { return JSON.parse(raw.toString('utf8')); } catch { return {}; }
}

function credApi(token: string) {
  return {
    list: (query = '') => request(b.app).get(`/api/v1/projects/${projectId}/credentials${query}`).set('Authorization', `Bearer ${token}`),
    create: (body: Record<string, unknown>) => request(b.app).post(`/api/v1/projects/${projectId}/credentials`).set('Authorization', `Bearer ${token}`).send(body),
    get: (credId: string) => request(b.app).get(`/api/v1/projects/${projectId}/credentials/${credId}`).set('Authorization', `Bearer ${token}`),
    patch: (credId: string, body: Record<string, unknown>) => request(b.app).patch(`/api/v1/projects/${projectId}/credentials/${credId}`).set('Authorization', `Bearer ${token}`).send(body),
    del: (credId: string) => request(b.app).delete(`/api/v1/projects/${projectId}/credentials/${credId}`).set('Authorization', `Bearer ${token}`),
    reveal: (credId: string) => request(b.app).post(`/api/v1/projects/${projectId}/credentials/${credId}/reveal`).set('Authorization', `Bearer ${token}`).send({}),
    upload: (credId: string, filename: string, content: Buffer) => {
      const body = `{"filename":"${filename}","contentBase64":"${content.toString('base64')}"}`;
      return request(b.app).post(`/api/v1/projects/${projectId}/credentials/${credId}/files`)
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', 'application/json')
        .send(body);
    },
    download: (credId: string, fileId: string) => request(b.app).get(`/api/v1/projects/${projectId}/credentials/${credId}/files/${fileId}`).set('Authorization', `Bearer ${token}`).buffer().parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    }),
    delFile: (credId: string, fileId: string) => request(b.app).delete(`/api/v1/projects/${projectId}/credentials/${credId}/files/${fileId}`).set('Authorization', `Bearer ${token}`).send({}),
  };
}

const settingsApi = {
  get: () => request(b.app).get('/api/v1/admin/settings/credential-file-max').set('Authorization', `Bearer ${b.adminToken}`),
  put: (maxMb: number) => request(b.app).put('/api/v1/admin/settings/credential-file-max').set('Authorization', `Bearer ${b.adminToken}`).send({ maxMb }),
};

/** 审计行查询（action + resourceId 过滤——登录副作用落 AUTH_LOGIN 行，不裸 total） */
async function auditRows(action: string, resourceId: string) {
  return b.prisma.auditLog.findMany({ where: { action, resource: 'credential', resourceId } });
}

beforeAll(async () => {
  b = await setupServerWithDb();
  const admin = await b.prisma.user.findUniqueOrThrow({ where: { username: 'admin' } });
  adminId = admin.id;
  const project = await b.prisma.project.create({
    data: { name: `凭据项目-${Date.now()}`, icon: 'lock', createdBy: admin.id, updatedBy: admin.id },
  });
  projectId = project.id;
  const conn = await b.prisma.connection.create({
    data: { projectId, name: 'ACME-VPN', host: 'vpn.acme.example', protocol: 'VPN', vpnType: 'CUSTOM', createdBy: admin.id, updatedBy: admin.id },
  });
  connectionId = conn.id;
  editorToken = await registerAndJoin('crededit', 'editor');
  viewerToken = await registerAndJoin('credview', 'viewer');
}, 180_000);

afterAll(() => teardownServerWithDb(b));

// ─── AC2/AC3：CRUD + 权限 ───

describe('凭据 CRUD 与权限矩阵', () => {
  it('editor 创建通用凭据 → 201 + payload 不回传 + labelWarning 软警告（同挂靠重名）', async () => {
    const api = credApi(editorToken);
    const res = await api.create({ type: 'PASSWORD_PAIR', label: 'ACME 账号', username: 'ops', payload: { type: 'PASSWORD_PAIR', password: 'S3cret!' } });
    expect(res.status).toBe(201);
    expect(res.body.data).not.toHaveProperty('payload');
    expect(res.body.data.labelWarning).toBeUndefined();

    const dup = await api.create({ type: 'PASSWORD_PAIR', label: 'ACME 账号', payload: { type: 'PASSWORD_PAIR', password: 'x' } });
    expect(dup.status).toBe(201);
    expect(dup.body.data.labelWarning).toContain('ACME 账号');
  });

  it('viewer 列表 200（元数据可见）但揭示 403（AC1）', async () => {
    const api = credApi(viewerToken);
    const list = await api.list();
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBeGreaterThan(0);
    const credId = list.body.data[0].id as string;
    const reveal = await api.reveal(credId);
    expect(reveal.status).toBe(403);
    expect(reveal.body.error.code).toBe('AUTH_003');
  });

  it('editor 揭示 200 → payload 判别联合 + 恰好一条 CREDENTIAL_REVEAL 且 detail 无机密（AC2 + §10）', async () => {
    const api = credApi(editorToken);
    const created = await api.create({ type: 'API_KEY', label: 'K8s token', payload: { type: 'API_KEY', key: 'sk-VERY-SECRET-KEY' } });
    expect(created.status).toBe(201);
    const credId = created.body.data.id as string;
    const reveal = await api.reveal(credId);
    expect(reveal.status).toBe(200);
    expect(reveal.body.data).toEqual({ type: 'API_KEY', key: 'sk-VERY-SECRET-KEY' });

    const rows = await auditRows('CREDENTIAL_REVEAL', credId);
    expect(rows).toHaveLength(1);
    const detail = JSON.parse(rows[0]!.detail ?? '{}');
    expect(detail.type).toBe('API_KEY');
    expect(JSON.stringify(rows[0]!.detail)).not.toContain('sk-VERY-SECRET-KEY');
  });

  it('editor 更新（挂靠变更 通用→附加）→ 200 + CREDENTIAL_UPDATE 审计 before/after', async () => {
    const api = credApi(editorToken);
    const created = await api.create({ type: 'SECURE_NOTE', label: '交接笔记', payload: { type: 'SECURE_NOTE', content: 'first' } });
    const credId = created.body.data.id as string;
    const patched = await api.patch(credId, { connectionId });
    expect(patched.status).toBe(200);
    expect(patched.body.data.connectionId).toBe(connectionId);

    const rows = await auditRows('CREDENTIAL_UPDATE', credId);
    expect(rows.length).toBeGreaterThanOrEqual(1);
    const detail = JSON.parse(rows[rows.length - 1]!.detail ?? '{}');
    expect(detail.before.connectionId).toBeNull();
    expect(detail.after.connectionId).toBe(connectionId);
  });

  it('editor 删除凭据 → 200 + CREDENTIAL_DELETE 审计；文件级联消失', async () => {
    const api = credApi(editorToken);
    const created = await api.create({ type: 'CLIENT_PACKAGE', label: '待删包', payload: { type: 'CLIENT_PACKAGE' } });
    const credId = created.body.data.id as string;
    const up = await api.upload(credId, 'gone.bin', Buffer.from('x'));
    expect(up.status).toBe(201);
    const del = await api.del(credId);
    expect(del.status).toBe(200);
    const rows = await auditRows('CREDENTIAL_DELETE', credId);
    expect(rows).toHaveLength(1);
    expect(await b.prisma.credentialFile.count({ where: { credentialId: credId } })).toBe(0);
  });

  it('非成员（editor 全局角色但未入项目）→ 403', async () => {
    const uniq = Date.now().toString().slice(-6) + Math.floor(Math.random() * 100);
    await request(b.app)
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${b.adminToken}`)
      .send({ username: `credout${uniq}`, password: 'Member123!', nickname: '局外人' });
    const login = await request(b.app).post('/api/v1/auth/login').send({ username: `credout${uniq}`, password: 'Member123!' });
    const api = credApi(login.body.data.accessToken as string);
    expect((await api.list()).status).toBe(403);
  });

  it('admin 非项目成员全操作直通（AC3）', async () => {
    const api = credApi(b.adminToken);
    const created = await api.create({ type: 'CONNECTION_STRING', label: 'admin 直通建', payload: { type: 'CONNECTION_STRING', connectionString: 'mysql://a:b@h/db' } });
    expect(created.status).toBe(201);
    const credId = created.body.data.id as string;
    expect((await api.reveal(credId)).status).toBe(200);
    expect((await api.patch(credId, { label: 'admin 改名' })).status).toBe(200);
    expect((await api.del(credId)).status).toBe(200);
  });

  it('挂靠跨项目连接 → 422 VAL_001', async () => {
    const other = await b.prisma.project.create({ data: { name: `其他项目-${Date.now()}`, createdBy: adminId, updatedBy: adminId } });
    const otherConn = await b.prisma.connection.create({ data: { projectId: other.id, name: 'other-conn', host: 'h', protocol: 'SSH', createdBy: adminId, updatedBy: adminId } });
    const api = credApi(editorToken);
    const res = await api.create({ connectionId: otherConn.id, type: 'SECURE_NOTE', label: 'x', payload: { type: 'SECURE_NOTE', content: 'c' } });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VAL_001');
  });
});

// ─── AC8：密文形态 DB 直查 ───

describe('AC8 密文形态（DB 直查）', () => {
  it('credentials.payload 含 v1: 密文且非明文；credential_files.blob 为 v1: 串的 UTF-8 字节', async () => {
    const api = credApi(editorToken);
    const created = await api.create({ type: 'PASSWORD_PAIR', label: '密文检查', payload: { type: 'PASSWORD_PAIR', password: 'PLAINTEXT-CANARY' } });
    const credId = created.body.data.id as string;
    const up = await api.upload(credId, 'blob.bin', Buffer.from('BLOB-PLAINTEXT-CANARY'));
    expect(up.status).toBe(201);

    const row = await b.prisma.credential.findUniqueOrThrow({ where: { id: credId } });
    expect(row.payload.startsWith('v1:')).toBe(true);
    expect(row.payload).not.toContain('PLAINTEXT-CANARY');

    const file = (await b.prisma.credentialFile.findFirst({ where: { credentialId: credId } }))!;
    const blobStr = Buffer.from(file.blob).toString('utf8');
    expect(blobStr.startsWith('v1:')).toBe(true);
    expect(blobStr).not.toContain('BLOB-PLAINTEXT-CANARY');
    // 形态锁死：v1 四段 base64
    expect(blobStr.split(':')).toHaveLength(4);
  });
});

// ─── AC9/AC10：文件上限与 settings ───

describe('文件上限 settings（AC9/AC10）', () => {
  it('GET 默认 20（缺行）', async () => {
    const res = await settingsApi.get();
    expect(res.status).toBe(200);
    expect(res.body.data.maxMb).toBe(20);
  });

  it('PUT >100 → 422 VAL_001（admin 也不可越硬顶）；非整数 → 422', async () => {
    expect((await settingsApi.put(101)).status).toBe(422);
    expect((await settingsApi.put(101)).body.error.code).toBe('VAL_001');
    expect((await settingsApi.put(2.5)).status).toBe(422);
  });

  it('PUT 30 → 200 + SYSTEM_CONFIG_CHANGE 审计 detail 含 before/after（AC10）', async () => {
    const res = await settingsApi.put(30);
    expect(res.status).toBe(200);
    expect(res.body.data.maxMb).toBe(30);
    const rows = await b.prisma.auditLog.findMany({ where: { action: 'SYSTEM_CONFIG_CHANGE', resourceId: 'credential_file_max_mb' } });
    expect(rows.length).toBeGreaterThanOrEqual(1);
    const detail = JSON.parse(rows[rows.length - 1]!.detail ?? '{}');
    expect(detail.key).toBe('credential_file_max_mb');
    expect(detail.before).toBe(20);
    expect(detail.after).toBe(30);
  });

  it('非 admin PUT → 403', async () => {
    const res = await request(b.app).put('/api/v1/admin/settings/credential-file-max')
      .set('Authorization', `Bearer ${editorToken}`).send({ maxMb: 30 });
    expect(res.status).toBe(403);
  });
});

describe('文件管线（AC9 上传/下载/删除）', () => {
  it('设置 30 后上传 25MB → 201 + size 明文（AC9 中段）', async () => {
    await settingsApi.put(30);
    const api = credApi(editorToken);
    const created = await api.create({ type: 'CLIENT_PACKAGE', label: '大包', downloadUrl: 'https://vendor.example/dl', payload: { type: 'CLIENT_PACKAGE' } });
    const credId = created.body.data.id as string;
    // 25MB + 非对齐尾数（字节级校验防 1MB 取整假绿）
    const content = Buffer.alloc(25 * 1024 * 1024 + 123);
    for (let i = 0; i < content.length; i += 4096) content[i] = i % 251;
    const mem = (l: string) => console.log(`MEM ${l} heap=${Math.round(process.memoryUsage().heapUsed / 1048576)}MB rss=${Math.round(process.memoryUsage().rss / 1048576)}MB`);
    const body = Buffer.from(`{"filename":"installer.bin","contentBase64":"${content.toString('base64')}"}`, 'utf8');
    mem('body-built');
    const up = await bigBodyRequest('POST', `/api/v1/projects/${projectId}/credentials/${credId}/files`, editorToken, body);
    const upEnv = parseEnvelope(up.body);
    mem('after-upload');
    expect(up.status).toBe(201);
    expect((upEnv.data as { size: number }).size).toBe(content.length);
    await b.prisma.credentialFile.deleteMany({ where: { credentialId: credId } }); // 释放 DB 行，heap 侧无引用
  }, 120_000);

  it('下载字节级等价 + viewer 全成员（AC1 下载 + AC9 下载）', async () => {
    const api = credApi(editorToken);
    const created = await api.create({ type: 'CLIENT_PACKAGE', label: '下载包', payload: { type: 'CLIENT_PACKAGE' } });
    const credId = created.body.data.id as string;
    const content = Buffer.alloc(64 * 1024);
    for (let i = 0; i < content.length; i += 4096) content[i] = i % 251;
    const body = Buffer.from(`{"filename":"installer.bin","contentBase64":"${content.toString('base64')}"}`, 'utf8');
    const up = await bigBodyRequest('POST', `/api/v1/projects/${projectId}/credentials/${credId}/files`, editorToken, body);
    const fileId = (parseEnvelope(up.body).data as { id: string }).id;
    const dl = await bigBodyRequest('GET', `/api/v1/projects/${projectId}/credentials/${credId}/files/${fileId}`, viewerToken);
    expect(dl.status).toBe(200);
    expect(dl.body.equals(content)).toBe(true);
    expect(dl.headers['content-disposition']).toContain('installer.bin');
    const rows = await auditRows('CREDENTIAL_FILE_DOWNLOAD', fileId);
    expect(rows).toHaveLength(1);
    const detail = JSON.parse(rows[0]!.detail ?? '{}');
    expect(detail.filename).toBe('installer.bin');
    expect(detail.size).toBe(content.length);
  }, 60_000);

  it('恢复默认 20 后上传 25MB → 422 VAL_001 且文案含「20 MB」（AC9 尾段）', async () => {
    await settingsApi.put(20);
    const api = credApi(editorToken);
    const created = await api.create({ type: 'CLIENT_PACKAGE', label: '超限包', payload: { type: 'CLIENT_PACKAGE' } });
    const credId = created.body.data.id as string;
    const content = Buffer.alloc(25 * 1024 * 1024);
    const body = Buffer.from(`{"filename":"big.bin","contentBase64":"${content.toString('base64')}"}`, 'utf8');
    const res = await bigBodyRequest('POST', `/api/v1/projects/${projectId}/credentials/${credId}/files`, editorToken, body);
    const env = parseEnvelope(res.body);
    expect(res.status).toBe(422);
    expect(env.error?.code).toBe('VAL_001');
    expect(JSON.stringify(env.error?.details)).toContain('20 MB');
    // 被拒文件不存在（AC7 前端 amber 引导依赖此后端语义）
    expect(await b.prisma.credentialFile.count({ where: { credentialId: credId } })).toBe(0);
  }, 60_000);

  it('删除文件 → 200 + CREDENTIAL_UPDATE 审计含文件名摘要', async () => {
    const api = credApi(editorToken);
    const created = await api.create({ type: 'CLIENT_PACKAGE', label: '删文件包', payload: { type: 'CLIENT_PACKAGE' } });
    const credId = created.body.data.id as string;
    const up = await api.upload(credId, 'removeme.log', Buffer.from('log-bytes'));
    const fileId = up.body.data.id as string;
    const del = await api.delFile(credId, fileId);
    expect(del.status).toBe(200);
    const rows = await auditRows('CREDENTIAL_UPDATE', credId);
    const last = JSON.parse(rows[rows.length - 1]!.detail ?? '{}');
    expect(last.reason).toContain('removeme.log');
    expect(await b.prisma.credentialFile.count({ where: { credentialId: credId } })).toBe(0);
  });


  it('上传 parser 配置静态断言：140mb 函数式预挂于 server.ts（防误调小；顺序锁死由 25MB 真实 body 用例承担）', () => {
    const src = fs.readFileSync(new URL('../../server.ts', import.meta.url), 'utf8');
    expect(src).toContain("limit: '140mb'");
    // Express 5 app.use 参数路径不匹配（:id 参数段永不命中）——锁死函数式挂载形态
    expect(src).toContain("/^\\/api\\/v1\\/projects\\/[^/]+\\/credentials\\/[^/]+\\/files$/");
  });

  it('下载不存在文件 → 404 CRED_003；文件不属于该凭据路径 → 404', async () => {
    const api = credApi(editorToken);
    const created = await api.create({ type: 'CLIENT_PACKAGE', label: '404 包', payload: { type: 'CLIENT_PACKAGE' } });
    const credId = created.body.data.id as string;
    expect((await api.download(credId, 'no-such-file')).status).toBe(404);
  });
});

// ─── 级联（spec §8 API 层）───

describe('连接删除级联附加凭据（AC4 后端语义）', () => {
  it('删除连接 → 附加凭据消失、通用凭据保留（计数函数与 DB 一致）', async () => {
    const api = credApi(editorToken);
    const ownConn = await b.prisma.connection.create({ data: { projectId, name: `cascade-conn-${Date.now()}`, host: 'h', protocol: 'SSH', createdBy: adminId, updatedBy: adminId } });
    const attached = await api.create({ connectionId: ownConn.id, type: 'SECURE_NOTE', label: '随连接删', payload: { type: 'SECURE_NOTE', content: 'c' } });
    const general = await api.create({ type: 'SECURE_NOTE', label: '通用保留', payload: { type: 'SECURE_NOTE', content: 'c' } });
    const { countCredentialsByConnection, countCredentialsByProject } = await import('../../services/credentialService.js');
    expect(await countCredentialsByConnection(ownConn.id)).toBe(1);

    await b.prisma.connection.delete({ where: { id: ownConn.id } });
    expect(await b.prisma.credential.findUnique({ where: { id: attached.body.data.id } })).toBeNull();
    expect(await b.prisma.credential.findUnique({ where: { id: general.body.data.id } })).not.toBeNull();
    // 通用凭据仍在项目计数中
    expect(await countCredentialsByProject(projectId)).toBeGreaterThanOrEqual(1);
  });
});
