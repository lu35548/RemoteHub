// packages/backend/src/test/integration/mfaLifecycle.integration.test.ts
// 批 16（#57/#59）：mfa 生命周期自助通道 + 审计契约集成测试（supertest + 真实临时 SQLite，
// serverBootstrap 先例照抄 mfa.integration.test.ts）。
// 覆盖：enable 流（401 → setup → confirm 置位 + MFA_ENABLE 行）→ 登录二段与 #59 审计
// （mfaPending 不落 AUTH_LOGIN / verify 失败行 / 成功双行 / 恢复码使用行）→ disable 流
// （XOR 校验 + 失败四件套不落 + 成功四件套 + MFA_DISABLE 行）→ admin mfa-reset
// （403/404/成功三件套不撤 session + MFA_ADMIN_DISABLE 行）。
// 限流抬升（env.ts 动态快照时生效，防 5/min 卡测试节奏）：login/mfa 全端点 1000/min。
process.env.RATE_LIMIT_LOGIN_MAX = '1000';
process.env.RATE_LIMIT_MFA_VERIFY_MAX = '1000';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import * as OTPAuth from 'otpauth';
import { setupServerWithDb, teardownServerWithDb, type ServerBootstrap } from '../helpers/serverBootstrap.js';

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

/** 审计经 setImmediate 异步落库（audit.middleware.test.ts 先例照抄） */
async function flushAudit(): Promise<void> {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setTimeout(resolve, 50));
}

const b: Partial<ServerBootstrap> = {};
let adminToken = '';

/** 造一个「确定错误」的 6 位码：取当前真实码翻一个数字（mfa.integration.test.ts 先例） */
function wrongCode(secretBase32: string, username: string): string {
  const code = buildTotp(secretBase32, username).generate();
  return code === '123456' ? '123457' : '123456';
}

/** 注册 + 单因子登录 + enable 全链（setup → confirm），返回 enable 态凭证 */
async function registerAndEnable(username: string, password: string): Promise<{
  userId: string; accessToken: string; codes: string[]; secret: string;
}> {
  const reg = await request(b.app!)
    .post('/api/v1/auth/register')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ username, nickname: `用户-${username}`, password, role: 'user' });
  expect(reg.status).toBe(201);
  const list = await request(b.app!)
    .get('/api/v1/users')
    .set('Authorization', `Bearer ${adminToken}`);
  const userId = list.body.data.find((u: { username: string }) => u.username === username).id as string;
  const login = await request(b.app!).post('/api/v1/auth/login').send({ username, password });
  expect(login.body.data.mfaPending).toBeUndefined();
  const accessToken = login.body.data.accessToken as string;
  expect(accessToken).toBeTruthy();
  const setup = await request(b.app!)
    .post('/api/v1/auth/mfa/enable-setup')
    .set('Authorization', `Bearer ${accessToken}`);
  expect(setup.status).toBe(200);
  const secret = setup.body.data.secret as string;
  const confirm = await request(b.app!)
    .post('/api/v1/auth/mfa/enable-confirm')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ secret, token: buildTotp(secret, username).generate() });
  expect(confirm.status).toBe(200);
  const codes = confirm.body.data.recoveryCodes as string[];
  expect(codes).toHaveLength(10);
  return { userId, accessToken, codes, secret };
}

beforeAll(async () => {
  const boot = await setupServerWithDb();
  Object.assign(b, boot);
  adminToken = boot.adminToken;
}, 120_000);

afterAll(async () => {
  await teardownServerWithDb(b as ServerBootstrap);
});

const PWD1 = 'Lifecycle123!';
const PWD2 = 'Lifecycle456!';

// 跨 describe 共享状态（文件级时序编排:enable → 二段 → disable → admin reset）
let userId1 = '';
let accessToken1 = '';
let secret1 = '';
let codes1: string[] = [];

describe('mfa 生命周期（批 16：#57 自助通道 + #59 审计契约）', () => {
  describe('enable 流（自助启用全链）', () => {
    it('未认证 → 401（enable-setup / enable-confirm / disable 三端点均 authMiddleware 守卫）', async () => {
      const r1 = await request(b.app!).post('/api/v1/auth/mfa/enable-setup');
      expect(r1.status).toBe(401);
      expect(r1.body.error.code).toBe('AUTH_002');
      const r2 = await request(b.app!).post('/api/v1/auth/mfa/enable-confirm').send({ secret: 'JBSWY3DPEHPK3PXP', token: '123456' });
      expect(r2.status).toBe(401);
      const r3 = await request(b.app!).post('/api/v1/auth/mfa/disable').send({ token: '123456' });
      expect(r3.status).toBe(401);
    });

    it('注册 u1 + 单因子登录拿 access token（无 mfaPending）', async () => {
      const reg = await request(b.app!)
        .post('/api/v1/auth/register')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ username: 'lfauser1', nickname: '生命周期用户1', password: PWD1, role: 'user' });
      expect(reg.status).toBe(201);
      const list = await request(b.app!)
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${adminToken}`);
      userId1 = list.body.data.find((u: { username: string }) => u.username === 'lfauser1').id;
      const login = await request(b.app!).post('/api/v1/auth/login').send({ username: 'lfauser1', password: PWD1 });
      expect(login.status).toBe(200);
      expect(login.body.data.mfaPending).toBeUndefined();
      expect(login.body.data.accessToken).toBeTruthy();
      accessToken1 = login.body.data.accessToken;
    });

    it('enable-setup → secret + otpauth:// URI（不落库，挑战流 setup 形状同构）', async () => {
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/enable-setup')
        .set('Authorization', `Bearer ${accessToken1}`);
      expect(res.status).toBe(200);
      secret1 = res.body.data.secret;
      expect(secret1).toMatch(/^[A-Z2-7]+=*$/);
      expect(res.body.data.otpauthUri).toContain('otpauth://totp/RemoteHub:lfauser1?');
      const dbUser = await b.prisma!.user.findUnique({ where: { id: userId1 } });
      expect(dbUser!.totpSecret).toBeNull(); // 未确认即放弃不留脏状态
      expect(dbUser!.twoFactorEnabled).toBe(false);
    });

    it('enable-confirm 缺字段 → 422 VAL_001', async () => {
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/enable-confirm')
        .set('Authorization', `Bearer ${accessToken1}`)
        .send({});
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VAL_001');
    });

    it('enable-confirm 错码 → 400 MFA_001 且零写库', async () => {
      const bad = wrongCode(secret1, 'lfauser1');
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/enable-confirm')
        .set('Authorization', `Bearer ${accessToken1}`)
        .send({ secret: secret1, token: bad });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('MFA_001');
      const dbUser = await b.prisma!.user.findUnique({ where: { id: userId1 } });
      expect(dbUser!.totpSecret).toBeNull();
      expect(await b.prisma!.twoFactorRecoveryCode.count({ where: { userId: userId1 } })).toBe(0);
    });

    it('enable-confirm 对码 → 置位 twoFactorEnabled=true + 10 恢复码 + MFA_ENABLE 审计行', async () => {
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/enable-confirm')
        .set('Authorization', `Bearer ${accessToken1}`)
        .send({ secret: secret1, token: buildTotp(secret1, 'lfauser1').generate() });
      expect(res.status, `enable-confirm 响应: ${JSON.stringify(res.body)}`).toBe(200);
      codes1 = res.body.data.recoveryCodes;
      expect(codes1).toHaveLength(10);
      // D2：绑定完成即启用，无 enabled+secret=null 中间态
      const dbUser = await b.prisma!.user.findUnique({ where: { id: userId1 } });
      expect(dbUser!.twoFactorEnabled).toBe(true);
      expect(dbUser!.totpSecret).toMatch(/^v1:/);
      expect(await b.prisma!.twoFactorRecoveryCode.count({ where: { userId: userId1 } })).toBe(10);
      await flushAudit();
      // 审计断言 result 过滤:前置用例(A.3 缺字段/A.4 错码)的 failure 行已落,勿裸 action 等式
      // (memory「integration 审计副作用污染计数」)
      const rows = await b.prisma!.auditLog.findMany({ where: { action: 'MFA_ENABLE', result: 'success' } });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.userId).toBe(userId1);
      expect(rows[0]!.resourceId).toBe(userId1);
      // 批16 code-review F1(security):10 组恢复码随响应进 detail.after,必须整值脱敏——
      // SENSITIVE_FIELDS 补 'recoveryCodes' 的回归锁(明细明文=绕过 2FA 凭证落审计表)
      const detail = JSON.parse(rows[0]!.detail ?? '{}') as { after?: { recoveryCodes?: unknown } };
      expect(detail.after?.recoveryCodes).toBe('[REDACTED]');
    });

    it('已绑定后 enable-setup / enable-confirm → 400 MFA_003（守卫挡重复绑定）', async () => {
      const s = await request(b.app!)
        .post('/api/v1/auth/mfa/enable-setup')
        .set('Authorization', `Bearer ${accessToken1}`);
      expect(s.status).toBe(400);
      expect(s.body.error.code).toBe('MFA_003');
      const c = await request(b.app!)
        .post('/api/v1/auth/mfa/enable-confirm')
        .set('Authorization', `Bearer ${accessToken1}`)
        .send({ secret: 'JBSWY3DPEHPK3PXP', token: buildTotp('JBSWY3DPEHPK3PXP', 'lfauser1').generate() });
      expect(c.status).toBe(400);
      expect(c.body.error.code).toBe('MFA_003');
    });

    it('mfa token 冒充 access token 调自助端点 → 401（aud 互斥不破）', async () => {
      const login = await request(b.app!).post('/api/v1/auth/login').send({ username: 'lfauser1', password: PWD1 });
      const mfaToken = login.body.data.mfaToken as string;
      expect(login.body.data.mfaPending).toBe(true);
      const r = await request(b.app!)
        .post('/api/v1/auth/mfa/enable-setup')
        .set('Authorization', `Bearer ${mfaToken}`);
      expect(r.status).toBe(401);
    });
  });

  describe('登录二段与 #59 审计', () => {
    it('u1 挑战登录 → mfaPending=true 不落 AUTH_LOGIN 行（#59 第一段摘除）', async () => {
      const baseline = await b.prisma!.auditLog.count({ where: { action: 'AUTH_LOGIN' } });
      const login = await request(b.app!).post('/api/v1/auth/login').send({ username: 'lfauser1', password: PWD1 });
      expect(login.status).toBe(200);
      expect(login.body.data.mfaPending).toBe(true);
      expect(login.body.data.mfaStage).toBe('verify'); // 自助启用完成绑定,无 setup 中间态
      expect(login.body.data.accessToken).toBeUndefined();
      expect(login.headers['set-cookie']).toBeUndefined();
      await flushAudit();
      const after = await b.prisma!.auditLog.count({ where: { action: 'AUTH_LOGIN' } });
      const dump = after !== baseline
        ? JSON.stringify(await b.prisma!.auditLog.findMany({ where: { action: 'AUTH_LOGIN' } }))
        : 'ok';
      expect(after, `AUTH_LOGIN 基线 ${baseline} → ${after}: ${dump}`).toBe(baseline);
    });

    it('verify 错码 → 400 MFA_001 + MFA_VERIFY_FAILURE 行（userId 实名,reason=MFA_001）', async () => {
      const login = await request(b.app!).post('/api/v1/auth/login').send({ username: 'lfauser1', password: PWD1 });
      const mfaToken = login.body.data.mfaToken as string;
      // 错码用 enable 时持有的 secret1 原文同源构造（当前真实对码翻一位）
      const bad = wrongCode(secret1, 'lfauser1');
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/verify')
        .set('Authorization', `Bearer ${mfaToken}`)
        .send({ token: bad });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('MFA_001');
      await flushAudit();
      const rows = await b.prisma!.auditLog.findMany({ where: { action: 'MFA_VERIFY_FAILURE' } });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.userId).toBe(userId1);
      expect(rows[0]!.result).toBe('failure');
      expect(JSON.parse(rows[0]!.detail ?? '{}')).toEqual({ reason: 'MFA_001' });
    });

    it('verify 对码 → session + Set-Cookie + AUTH_LOGIN(实名)与 MFA_VERIFY_SUCCESS 双行', async () => {
      const login = await request(b.app!).post('/api/v1/auth/login').send({ username: 'lfauser1', password: PWD1 });
      const mfaToken = login.body.data.mfaToken as string;
      const authBaseline = await b.prisma!.auditLog.count({ where: { action: 'AUTH_LOGIN' } });
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/verify')
        .set('Authorization', `Bearer ${mfaToken}`)
        .send({ token: buildTotp(secret1, 'lfauser1').generate() });
      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toBeTruthy();
      expect(res.headers['set-cookie']).toBeTruthy();
      // session 基线:A.3 单因子登录已建 1 个(authService.login 单因子分支),verify +1 → 2
      expect(await b.prisma!.session.count({ where: { userId: userId1 } })).toBe(2);
      await flushAudit();
      // 登录语义行（实名 userId——与 middleware 通道 login 行 userId=null 不同口径,契约锚点）
      const authRows = await b.prisma!.auditLog.findMany({ where: { action: 'AUTH_LOGIN', userId: userId1 } });
      expect(authRows.length).toBe(1);
      expect(authRows[0]!.result).toBe('success');
      expect(await b.prisma!.auditLog.count({ where: { action: 'AUTH_LOGIN' } })).toBe(authBaseline + 1);
      // 校验语义行
      const succRows = await b.prisma!.auditLog.findMany({ where: { action: 'MFA_VERIFY_SUCCESS' } });
      expect(succRows).toHaveLength(1);
      expect(succRows[0]!.userId).toBe(userId1);
      expect(succRows[0]!.result).toBe('success');
    });

    it('verify 恢复码 → 成功 + MFA_RECOVERY_CODE_USED 行(detail.remaining=9)', async () => {
      const login = await request(b.app!).post('/api/v1/auth/login').send({ username: 'lfauser1', password: PWD1 });
      const mfaToken = login.body.data.mfaToken as string;
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/verify')
        .set('Authorization', `Bearer ${mfaToken}`)
        .send({ recoveryCode: codes1[0] });
      expect(res.status).toBe(200);
      expect(await b.prisma!.session.count({ where: { userId: userId1 } })).toBe(3); // A.3(1)+B.3(1)+B.4(1)
      await flushAudit();
      const rows = await b.prisma!.auditLog.findMany({
        where: { action: 'MFA_RECOVERY_CODE_USED', detail: JSON.stringify({ remaining: 9 }) },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.userId).toBe(userId1);
      expect(rows[0]!.result).toBe('success');
    });
  });

  describe('disable 流（自助解绑）', () => {
    let disableToken = '';

    beforeAll(async () => {
      // u1 现有 session 属于 verify 交换的 access token(30min 有效),disable 端点守卫需要 access token——
      // verify 响应的 accessToken 即可用;为隔离性重新单因子登录拿一枚（enabled=true 时登录进挑战流,
      // 故用 verify 交换出的 accessToken——从上一 describe 的响应拿不到,此处重新走 verify 换新 token）
      const login = await request(b.app!).post('/api/v1/auth/login').send({ username: 'lfauser1', password: PWD1 });
      const mfaToken = login.body.data.mfaToken as string;
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/verify')
        .set('Authorization', `Bearer ${mfaToken}`)
        .send({ token: buildTotp(secret1, 'lfauser1').generate() });
      disableToken = res.body.data.accessToken as string;
      expect(disableToken).toBeTruthy();
    });

    it('disable 都缺/都给 → 422 VAL_001（XOR 契约）', async () => {
      const none = await request(b.app!)
        .post('/api/v1/auth/mfa/disable')
        .set('Authorization', `Bearer ${disableToken}`)
        .send({});
      expect(none.status).toBe(422);
      expect(none.body.error.code).toBe('VAL_001');
      const both = await request(b.app!)
        .post('/api/v1/auth/mfa/disable')
        .set('Authorization', `Bearer ${disableToken}`)
        .send({ token: buildTotp(secret1, 'lfauser1').generate(), recoveryCode: codes1[1] });
      expect(both.status).toBe(422);
      expect(both.body.error.code).toBe('VAL_001');
    });

    it('disable 错码 → 400 MFA_001 且四件套零落（enabled/secret/恢复码/session 全不变）', async () => {
      const bad = wrongCode(secret1, 'lfauser1');
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/disable')
        .set('Authorization', `Bearer ${disableToken}`)
        .send({ token: bad });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('MFA_001');
      const dbUser = await b.prisma!.user.findUnique({ where: { id: userId1 } });
      expect(dbUser!.twoFactorEnabled).toBe(true);
      expect(dbUser!.totpSecret).toMatch(/^v1:/);
      // 恢复码计「未用」:B.4 已消耗 codes1[0](usedAt 置位),总行 10、未用 9
      expect(await b.prisma!.twoFactorRecoveryCode.count({ where: { userId: userId1, usedAt: null } })).toBe(9);
      expect(await b.prisma!.session.count({ where: { userId: userId1 } })).toBe(4); // A.3+B.3+B.4+C beforeAll 各 1,disable 失败零写
      await flushAudit();
      const failRows = await b.prisma!.auditLog.findMany({ where: { action: 'MFA_DISABLE', result: 'failure' } });
      expect(failRows.length).toBeGreaterThanOrEqual(1);
      expect(JSON.parse(failRows[failRows.length - 1]!.detail ?? '{}')).toEqual({ reason: 'MFA_001' });
    });

    it('disable 恢复码再验证 → 事务四件套 + MFA_DISABLE success 行 + MFA_RECOVERY_CODE_USED(remaining=8)', async () => {
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/disable')
        .set('Authorization', `Bearer ${disableToken}`)
        .send({ recoveryCode: codes1[1] });
      expect(res.status).toBe(200);
      // 四件套逐项
      const dbUser = await b.prisma!.user.findUnique({ where: { id: userId1 } });
      expect(dbUser!.twoFactorEnabled).toBe(false);
      expect(dbUser!.totpSecret).toBeNull();
      expect(await b.prisma!.twoFactorRecoveryCode.count({ where: { userId: userId1 } })).toBe(0);
      expect(await b.prisma!.session.count({ where: { userId: userId1 } })).toBe(0); // 全 session 撤销
      await flushAudit();
      const okRows = await b.prisma!.auditLog.findMany({ where: { action: 'MFA_DISABLE', result: 'success' } });
      expect(okRows).toHaveLength(1);
      expect(okRows[0]!.userId).toBe(userId1);
      expect(okRows[0]!.resourceId).toBe(userId1);
      const usedRows = await b.prisma!.auditLog.findMany({
        where: { action: 'MFA_RECOVERY_CODE_USED', detail: JSON.stringify({ remaining: 8 }) },
      });
      expect(usedRows).toHaveLength(1);
    });

    it('解绑后 u1 重新登录 → 单因子直达（无 mfaPending,全 session 已撤）', async () => {
      const login = await request(b.app!).post('/api/v1/auth/login').send({ username: 'lfauser1', password: PWD1 });
      expect(login.status).toBe(200);
      expect(login.body.data.mfaPending).toBeUndefined();
      expect(login.body.data.accessToken).toBeTruthy();
    });
  });

  describe('admin mfa-reset（#57 D4）', () => {
    let userId2 = '';
    let accessToken2 = '';

    beforeAll(async () => {
      const u2 = await registerAndEnable('lfauser2', PWD2);
      userId2 = u2.userId;
      accessToken2 = u2.accessToken;
      // 建一个 session（登录后的 access token 不对应 session,verify 换发才建——u2 走 verify 建 session）
      const login = await request(b.app!).post('/api/v1/auth/login').send({ username: 'lfauser2', password: PWD2 });
      const mfaToken = login.body.data.mfaToken as string;
      const res = await request(b.app!)
        .post('/api/v1/auth/mfa/verify')
        .set('Authorization', `Bearer ${mfaToken}`)
        .send({ token: buildTotp(u2.secret, 'lfauser2').generate() });
      expect(res.status).toBe(200);
      // u2 session 基线:registerAndEnable 单因子 login 建的 1 个 + beforeAll verify 换发的 1 个
      expect(await b.prisma!.session.count({ where: { userId: userId2 } })).toBe(2);
    });

    it('非 admin 调 mfa-reset → 403 AUTH_003', async () => {
      const res = await request(b.app!)
        .post(`/api/v1/admin/users/${userId2}/mfa-reset`)
        .set('Authorization', `Bearer ${accessToken2}`);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('AUTH_003');
    });

    it('admin 调未知用户 → 404 USER_002', async () => {
      const res = await request(b.app!)
        .post('/api/v1/admin/users/nonexistent-user-id/mfa-reset')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('USER_002');
    });

    it('admin 成功 → 事务三件套 + 不撤 session + MFA_ADMIN_DISABLE 行(resourceId=目标)', async () => {
      const res = await request(b.app!)
        .post(`/api/v1/admin/users/${userId2}/mfa-reset`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual(expect.objectContaining({ id: userId2, username: 'lfauser2', twoFactorEnabled: false }));
      const dbUser = await b.prisma!.user.findUnique({ where: { id: userId2 } });
      expect(dbUser!.twoFactorEnabled).toBe(false);
      expect(dbUser!.totpSecret).toBeNull();
      expect(await b.prisma!.twoFactorRecoveryCode.count({ where: { userId: userId2 } })).toBe(0);
      // D4 锚点：不撤 session（u2 的现存会话不受影响）
      expect(await b.prisma!.session.count({ where: { userId: userId2 } })).toBe(2);
      await flushAudit();
      // result 过滤:D.1(403)/D.2(404)已各落 failure 行
      const rows = await b.prisma!.auditLog.findMany({ where: { action: 'MFA_ADMIN_DISABLE', result: 'success' } });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.result).toBe('success');
      expect(rows[0]!.resourceId).toBe(userId2);
      expect(rows[0]!.userId).not.toBeNull(); // 操作者(admin)实名
    });

    it('被代解绑用户重新登录 → 单因子直达（无 mfaPending）', async () => {
      const login = await request(b.app!).post('/api/v1/auth/login').send({ username: 'lfauser2', password: PWD2 });
      expect(login.status).toBe(200);
      expect(login.body.data.mfaPending).toBeUndefined();
      expect(login.body.data.accessToken).toBeTruthy();
    });
  });
});
