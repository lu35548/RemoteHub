// packages/backend/src/test/integration/mfa.integration.test.ts
// 票 #30：2FA 集成测试（supertest + 真实临时 SQLite，serverBootstrap 先例）。
// #67：挑战流 setup/confirm 已砍——绑定前置改走自助流 enable-setup/enable-confirm 真实链路
// （mfaLifecycle.integration.test.ts 覆盖其全分支，本文件只作前置），本文件聚焦 verify 二段
// 登录回归：① mfa token 访问业务 API 必 401 ② 无 aud/多值 aud 必被拒 ③ 绑定用户单密码登录
// 拿不到 access token ④ 已砍端点直调 404 锁。
// 限流抬升（本文件 process.env 注入，env.ts 动态快照时生效）：login 5/min、mfa/verify 5/min
// 会卡连续登录/多次验证的测试节奏。
process.env.RATE_LIMIT_LOGIN_MAX = '1000';
process.env.RATE_LIMIT_MFA_VERIFY_MAX = '1000';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import * as jose from 'jose';
import * as OTPAuth from 'otpauth';
import { setupServerWithDb, teardownServerWithDb, type ServerBootstrap } from '../helpers/serverBootstrap.js';

const TEST_JWT_SECRET = 'integration-test-jwt-secret-0123456789abcdef';

function buildTotp(secretBase32: string, username: string) {
  return new OTPAuth.TOTP({
    issuer: 'RemoteHub',
    label: username,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
}

const b: Partial<ServerBootstrap> = {};
let adminToken = '';
let userId = '';
let mfaToken = '';
let boundSecret = '';
let recoveryCodes: string[] = [];

beforeAll(async () => {
  const boot = await setupServerWithDb();
  Object.assign(b, boot);
  adminToken = boot.adminToken;
}, 120_000);

afterAll(async () => {
  await teardownServerWithDb(b as ServerBootstrap);
});

describe('2FA 集成（#67 后：verify 二段登录回归 + 安全三件套 + 已砍端点 404 锁）', () => {
  it('步骤 0：admin 建用户 + PATCH twoFactorEnabled 废弃字段 422（#57 D4 锁）', async () => {
    const reg = await request(b.app!)
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ username: 'mfauser', nickname: 'MFA 用户', password: 'MfaUser123!' });
    expect(reg.status).toBe(201);
    const list = await request(b.app!)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(list.status).toBe(200);
    userId = list.body.data.find((u: { username: string }) => u.username === 'mfauser').id;
    // #57 D4：PATCH twoFactorEnabled 字段已废弃——true/false 同罪 422 VAL_001，
    // API 面不再能制造「enabled=true 且 secret=null」的遗留态。
    const patTrue = await request(b.app!)
      .patch(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ twoFactorEnabled: true });
    expect(patTrue.status).toBe(422);
    expect(patTrue.body.error.code).toBe('VAL_001');
    const patFalse = await request(b.app!)
      .patch(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ twoFactorEnabled: false });
    expect(patFalse.status).toBe(422);
    const dbAfter = await b.prisma!.user.findUnique({ where: { id: userId } });
    expect(dbAfter!.twoFactorEnabled).toBe(false);
  });
  it('绑定前置：自助流 enable-setup → enable-confirm 对码直绑（挑战流 setup/confirm 已砍 #67）', async () => {
    // 单因子登录拿 access token（绑定前无 mfaPending）
    const login = await request(b.app!)
      .post('/api/v1/auth/login')
      .send({ username: 'mfauser', password: 'MfaUser123!' });
    expect(login.status).toBe(200);
    expect(login.body.data.mfaPending).toBeUndefined();
    const accessToken = login.body.data.accessToken as string;
    expect(accessToken).toBeTruthy();
    // enable-setup：发 secret（不落库）
    const setup = await request(b.app!)
      .post('/api/v1/auth/mfa/enable-setup')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(setup.status).toBe(200);
    boundSecret = setup.body.data.secret;
    expect(boundSecret).toMatch(/^[A-Z2-7]+=*$/);
    expect(setup.body.data.otpauthUri).toContain(`otpauth://totp/RemoteHub:mfauser?`);
    // enable-confirm 对码：置位 enabled=true + secret 密文落库 + 10 恢复码一次性返回
    const totp = buildTotp(boundSecret, 'mfauser');
    const confirm = await request(b.app!)
      .post('/api/v1/auth/mfa/enable-confirm')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ secret: boundSecret, token: totp.generate() });
    expect(confirm.status).toBe(200);
    recoveryCodes = confirm.body.data.recoveryCodes;
    expect(recoveryCodes).toHaveLength(10);
    const dbUser = await b.prisma!.user.findUnique({ where: { id: userId } });
    expect(dbUser!.twoFactorEnabled).toBe(true);
    expect(dbUser!.totpSecret).not.toBeNull();
    expect(dbUser!.totpSecret).toMatch(/^v1:/);
    expect(await b.prisma!.twoFactorRecoveryCode.count({ where: { userId } })).toBe(10);
  });
  // ─── 安全三件套 ────────────────────────────────────────────────
  it('安全③ 绑定用户单密码登录 → mfaPending（mfaStage=verify），无 accessToken、不建 session', async () => {
    // 基线:绑定前置用例的单因子登录已建 1 个 session;挑战登录不得再增
    const sessionsBefore = await b.prisma!.session.count({ where: { userId } });
    const res = await request(b.app!)
      .post('/api/v1/auth/login')
      .send({ username: 'mfauser', password: 'MfaUser123!' });
    expect(res.status).toBe(200);
    expect(res.body.data.mfaPending).toBe(true);
    expect(res.body.data.mfaStage).toBe('verify');
    expect(res.body.data.accessToken).toBeUndefined();
    expect(res.body.data.mfaToken).toBeTruthy();
    // review F7：挑战阶段绝不建 session——响应无 Set-Cookie（不落 refresh cookie）
    expect(res.headers['set-cookie']).toBeUndefined();
    mfaToken = res.body.data.mfaToken;
    expect(await b.prisma!.session.count({ where: { userId } })).toBe(sessionsBefore);
  });
  it('安全① mfa token 访问业务 API → 401（users 列表与 /auth/me 双证）', async () => {
    const r1 = await request(b.app!)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${mfaToken}`);
    expect(r1.status).toBe(401);
    const r2 = await request(b.app!)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${mfaToken}`);
    expect(r2.status).toBe(401);
  });
  it('安全② 无 aud / 多值 aud token → 访问业务 API 必 401', async () => {
    const secret = new TextEncoder().encode(TEST_JWT_SECRET);
    const noAud = await new jose.SignJWT({ userId })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(secret);
    const multiAud = await new jose.SignJWT({ userId })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience(['access', 'mfa'])
      .setAudience(['access', 'mfa'])
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(secret);
    const r1 = await request(b.app!)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${noAud}`);
    expect(r1.status).toBe(401);
    const r2 = await request(b.app!)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${multiAud}`);
    expect(r2.status).toBe(401);
  });
  it('安全② 补充：多值 aud 冒充 mfa token 调 mfa/verify → 401（#67 后 setup/confirm 已砍，改指向 verify）', async () => {
    const secret = new TextEncoder().encode(TEST_JWT_SECRET);
    const multiAudMfa = await new jose.SignJWT({ userId })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience(['mfa'])
      .setIssuedAt()
      .setExpirationTime('15m')
      .sign(secret);
    const res = await request(b.app!)
      .post('/api/v1/auth/mfa/verify')
      .set('Authorization', `Bearer ${multiAudMfa}`);
    expect(res.status).toBe(401);
  });
  it('#67 已砍端点直调 → 404（有效 mfaToken 佐证非认证层拦截，是路由不存在）', async () => {
    const setup = await request(b.app!)
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${mfaToken}`);
    expect(setup.status).toBe(404);
    const confirm = await request(b.app!)
      .post('/api/v1/auth/mfa/confirm')
      .set('Authorization', `Bearer ${mfaToken}`)
      .send({ secret: boundSecret, token: '123456' });
    expect(confirm.status).toBe(404);
  });
  it('mfa/verify 错码 → 400 MFA_001', async () => {
    const totp = buildTotp(boundSecret, 'mfauser');
    const bad = totp.generate() === '123456' ? '123457' : '123456';
    const res = await request(b.app!)
      .post('/api/v1/auth/mfa/verify')
      .set('Authorization', `Bearer ${mfaToken}`)
      .send({ token: bad });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MFA_001');
  });
  it('mfa/verify 对码 → access token + user DTO + refresh cookie + session', async () => {
    const totp = buildTotp(boundSecret, 'mfauser');
    const res = await request(b.app!)
      .post('/api/v1/auth/mfa/verify')
      .set('Authorization', `Bearer ${mfaToken}`)
      .send({ token: totp.generate() });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.username).toBe('mfauser');
    expect(res.headers['set-cookie']).toBeTruthy();
    const sess = await b.prisma!.session.count({ where: { userId } });
    expect(sess).toBe(2); // 绑定前置的单因子登录 1 + 本次 TOTP verify 1
    const me = await request(b.app!)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${res.body.data.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.username).toBe('mfauser');
  });
  it('二段登录 mfaStage=verify（绑定完成后）', async () => {
    const res = await request(b.app!)
      .post('/api/v1/auth/login')
      .send({ username: 'mfauser', password: 'MfaUser123!' });
    expect(res.status).toBe(200);
    expect(res.body.data.mfaPending).toBe(true);
    expect(res.body.data.mfaStage).toBe('verify');
    mfaToken = res.body.data.mfaToken;
  });
  it('恢复码登录成功一次，复用 → 400', async () => {
    const v1 = await request(b.app!)
      .post('/api/v1/auth/mfa/verify')
      .set('Authorization', `Bearer ${mfaToken}`)
      .send({ recoveryCode: recoveryCodes[0] });
    expect(v1.status).toBe(200);
    expect(v1.body.data.accessToken).toBeTruthy();
    expect(await b.prisma!.session.count({ where: { userId } })).toBe(3); // 1(前置登录)+2(TOTP/恢复码 verify)
    const reuse = await request(b.app!)
      .post('/api/v1/auth/mfa/verify')
      .set('Authorization', `Bearer ${mfaToken}`)
      .send({ recoveryCode: recoveryCodes[0] });
    expect(reuse.status).toBe(400);
    expect(reuse.body.error.code).toBe('MFA_001');
    expect(await b.prisma!.session.count({ where: { userId } })).toBe(3);
  });
  it('错误恢复码 → 400', async () => {
    const res = await request(b.app!)
      .post('/api/v1/auth/mfa/verify')
      .set('Authorization', `Bearer ${mfaToken}`)
      .send({ recoveryCode: 'ZZZZZ-ZZZZZ' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MFA_001');
  });
  it('无效/过期 mfa token → 401 MFA_002', async () => {
    const garbage = await request(b.app!)
      .post('/api/v1/auth/mfa/verify')
      .set('Authorization', 'Bearer garbage-token');
    expect(garbage.status).toBe(401);
    expect(garbage.body.error.code).toBe('MFA_002');
    const secret = new TextEncoder().encode(TEST_JWT_SECRET);
    const expired = await new jose.SignJWT({ userId })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('mfa')
      .setIssuedAt()
      .setExpirationTime('-1s')
      .sign(secret);
    const res = await request(b.app!)
      .post('/api/v1/auth/mfa/verify')
      .set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('MFA_002');
  });
  it('#57 D4：admin mfa-reset → 三件套（enabled=false+secret=null+恢复码全删）+ 不撤 session + 登录回归单因子', async () => {
    // 本用例执行时 mfauser 已有 3 个 session（前置单因子登录 1 + TOTP/恢复码两路 verify 各 1）——D4 锚点：
    // mfa-reset 不撤 session,重置后计数不变
    const sessionsBefore = await b.prisma!.session.count({ where: { userId } });
    expect(sessionsBefore).toBe(3);
    const off = await request(b.app!)
      .post(`/api/v1/admin/users/${userId}/mfa-reset`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(off.status).toBe(200);
    expect(off.body.data.twoFactorEnabled).toBe(false);
    expect(off.body.data.username).toBe('mfauser');
    expect(await b.prisma!.twoFactorRecoveryCode.count({ where: { userId } })).toBe(0);
    const dbUser = await b.prisma!.user.findUnique({ where: { id: userId } });
    expect(dbUser!.totpSecret).toBeNull();
    expect(await b.prisma!.session.count({ where: { userId } })).toBe(3); // 不撤 session
    const login = await request(b.app!)
      .post('/api/v1/auth/login')
      .send({ username: 'mfauser', password: 'MfaUser123!' });
    expect(login.status).toBe(200);
    expect(login.body.data.mfaPending).toBeUndefined();
    expect(login.body.data.accessToken).toBeTruthy();
  });
});
