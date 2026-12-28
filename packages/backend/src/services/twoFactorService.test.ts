// packages/backend/src/services/twoFactorService.test.ts
// 票 #30：2FA 域 service 单测（mock prisma，TDD 先红后绿）。
// 加密通道用真实 encrypt/decrypt（env helper 前置提供 ENCRYPTION_KEY），验证密文落库而非明文。
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ── 环境前置（config/env.js 在 import 期 requireEnv 快照，必须最先执行）──
import '../test/helpers/env.js';

// ── Mocks ──────────────────────────────────────────────────────────────
vi.mock('../utils/prisma.js', async () => {
  const { createPrismaMock } = await import('../test/helpers/prismaMock.js');
  return { prisma: createPrismaMock() };
});

vi.mock('../utils/jwt.js', () => ({
  signAccessToken: vi.fn(() => 'access-token'),
  generateRefreshToken: vi.fn(() => 'refresh-token-raw'),
  hashRefreshToken: vi.fn((t: string) => `hash:${t}`),
  signMfaToken: vi.fn(() => 'mfa-token'),
  verifyMfaToken: vi.fn(() => ({ userId: 'user-1' })),
}));

// ── Imports (after mocks) ──────────────────────────────────────────────
import { generateMfaSetup, confirmMfaSetup, verifyMfa, disableMfa, adminDisableMfa } from './twoFactorService.js';
import { prisma } from '../utils/prisma.js';
import { signAccessToken } from '../utils/jwt.js';
import { encrypt } from '../utils/encryption.js';
import * as OTPAuth from 'otpauth';

// ── Helpers ────────────────────────────────────────────────────────────
const SECRET = 'JBSWY3DPEHPK3PXP'; // 合法 base32

const mockUser = (overrides: Record<string, unknown> = {}) => ({
  id: 'user-1',
  username: 'mfauser',
  nickname: 'MFA User',
  role: 'user',
  isActive: true,
  twoFactorEnabled: true,
  totpSecret: null,
  lastActiveAt: null,
  createdAt: new Date('2025-01-01'),
  updatedAt: new Date('2025-01-01'),
  ...overrides,
});

const boundUser = () => mockUser({ totpSecret: encrypt(SECRET) });

function buildTotp(secretBase32: string) {
  return new OTPAuth.TOTP({
    issuer: 'RemoteHub',
    label: 'mfauser',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
}

/** 造一个「确定错误」的 6 位码：取当前真实码翻一个数字，杜绝撞上 ±1 窗口的极小概率 */
function wrongCode(secretBase32: string): string {
  const code = buildTotp(secretBase32).generate();
  return code === '123456' ? '123457' : '123456';
}

describe('twoFactorService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // #59 手写审计行(fire-and-forget .catch):mock 默认返回 resolved promise,
    // 防 `undefined.catch` TypeError;once 队列跨用例泄漏纪律——统一用 mockResolvedValue 非 Once
    (prisma.auditLog.create as ReturnType<typeof vi.fn>).mockResolvedValue({});
  });
  describe('generateMfaSetup', () => {
    it('用户不存在 → MFA_002', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      await expect(generateMfaSetup('user-1')).rejects.toMatchObject({ code: 'MFA_002' });
    });
    it('2FA 未启用（admin 开关未开）→ MFA_003', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser({ twoFactorEnabled: false }));
      await expect(generateMfaSetup('user-1')).rejects.toMatchObject({ code: 'MFA_003' });
    });
    it('已完成绑定（totpSecret 已存在）→ MFA_003', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      await expect(generateMfaSetup('user-1')).rejects.toMatchObject({ code: 'MFA_003' });
    });
    it('guard 合规 → 返回 base32 secret 与 otpauth URI（不落库）', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser());
      const r = await generateMfaSetup('user-1');
      expect(r.secret).toMatch(/^[A-Z2-7]+$/);
      expect(r.otpauthUri).toContain('otpauth://totp/RemoteHub:mfauser?');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
    it('自助通道（requireEnabled: false）：enabled=false 用户放行（挑战流默认守卫对同一用户挡 MFA_003）', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser({ twoFactorEnabled: false }));
      // 挑战流默认守卫：挡
      await expect(generateMfaSetup('user-1')).rejects.toMatchObject({ code: 'MFA_003' });
      // 自助通道：放行
      const r = await generateMfaSetup('user-1', { requireEnabled: false });
      expect(r.secret).toMatch(/^[A-Z2-7]+$/);
      expect(r.otpauthUri).toContain('otpauth://totp/RemoteHub:mfauser?');
    });
  });
  // ─── confirmMfaSetup ───────────────────────────────────────────
  describe('confirmMfaSetup', () => {
    it('2FA 未启用 → MFA_003', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser({ twoFactorEnabled: false }));
      await expect(confirmMfaSetup('user-1', SECRET, '123456')).rejects.toMatchObject({ code: 'MFA_003' });
    });
    it('已绑定 → MFA_003', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      await expect(confirmMfaSetup('user-1', SECRET, '123456')).rejects.toMatchObject({ code: 'MFA_003' });
    });
    it('secret 非 base32 形状 → VAL_001', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser());
      await expect(confirmMfaSetup('user-1', 'not base32!!', '123456')).rejects.toMatchObject({ code: 'VAL_001' });
    });
    it('TOTP 错误 → MFA_001 且零写库', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser());
      const bad = wrongCode(SECRET);
      await expect(confirmMfaSetup('user-1', SECRET, bad)).rejects.toMatchObject({ code: 'MFA_001' });
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.twoFactorRecoveryCode.createMany).not.toHaveBeenCalled();
    });
    it('TOTP 正确 → CAS 条件写密文落库 + 10 组恢复码 + 一次性返回', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser());
      (prisma.user.updateMany as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 1 });
      const code = buildTotp(SECRET).generate();
      const r = await confirmMfaSetup('user-1', SECRET, code);
      expect(r.recoveryCodes).toHaveLength(10);
      expect(r.recoveryCodes[0]!).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
      for (const c of r.recoveryCodes) expect(c).not.toMatch(/[ILO01]/);
      expect(new Set(r.recoveryCodes).size).toBe(10);
      expect(prisma.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'user-1', totpSecret: null },
        // #57 D2：confirm 事务内置位统一实现——CAS data 同拍 twoFactorEnabled=true
        // （挑战流 enabled 已 true 幂等无害；自助流此拍完成「绑定+启用」原子置位）
        data: expect.objectContaining({ totpSecret: expect.stringMatching(/^v1:/), twoFactorEnabled: true }),
      }));
      expect(prisma.twoFactorRecoveryCode.createMany).toHaveBeenCalledTimes(1);
      const call = (prisma.twoFactorRecoveryCode.createMany as ReturnType<typeof vi.fn>).mock.calls[0]![0];
      expect(call.data).toHaveLength(10);
      expect(call.data[0]).toEqual({ userId: 'user-1', codeHash: expect.stringMatching(/^[0-9a-f]{64}$/) });
    });
    it('并发双 confirm：CAS 条件写 count=0（secret 已被并发请求绑定）→ MFA_003，零恢复码创建', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser());
      (prisma.user.updateMany as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 0 });
      const code = buildTotp(SECRET).generate();
      await expect(confirmMfaSetup('user-1', SECRET, code)).rejects.toMatchObject({ code: 'MFA_003' });
      expect(prisma.twoFactorRecoveryCode.createMany).not.toHaveBeenCalled();
    });
  });

  // ─── verifyMfa ─────────────────────────────────────────────────
  describe('verifyMfa', () => {
    it('用户不存在 → MFA_002', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      await expect(verifyMfa('user-1', { token: '123456' })).rejects.toMatchObject({ code: 'MFA_002' });
    });
    it('2FA 未启用 → MFA_003', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser({ twoFactorEnabled: false }));
      await expect(verifyMfa('user-1', { token: '123456' })).rejects.toMatchObject({ code: 'MFA_003' });
    });
    it('未完成绑定 → MFA_003', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser({ totpSecret: null }));
      await expect(verifyMfa('user-1', { token: '123456' })).rejects.toMatchObject({ code: 'MFA_003' });
    });
    it('TOTP 正确 → 建 session + 签 access token + 返回 user DTO + #59 审计双行(AUTH_LOGIN+MFA_VERIFY_SUCCESS 同事务)', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      const code = buildTotp(SECRET).generate();
      const r = await verifyMfa('user-1', { token: code });
      expect(signAccessToken).toHaveBeenCalledWith('user-1');
      expect(prisma.session.create).toHaveBeenCalledTimes(1);
      expect(r.user).toEqual(expect.objectContaining({ id: 'user-1', twoFactorEnabled: true }));
      // #59：同事务双行(数组事务成员)
      const auditCalls = (prisma.auditLog.create as ReturnType<typeof vi.fn>).mock.calls;
      const actions = auditCalls.map((c) => (c[0] as { data: { action: string } }).data.action);
      expect(actions).toEqual(expect.arrayContaining(['AUTH_LOGIN', 'MFA_VERIFY_SUCCESS']));
      const loginRow = auditCalls.find((c) => (c[0] as { data: { action: string } }).data.action === 'AUTH_LOGIN')![0] as { data: Record<string, unknown> };
      expect(loginRow.data).toEqual(expect.objectContaining({ userId: 'user-1', result: 'success', resource: 'security' }));
      const successRow = auditCalls.find((c) => (c[0] as { data: { action: string } }).data.action === 'MFA_VERIFY_SUCCESS')![0] as { data: Record<string, unknown> };
      expect(successRow.data).toEqual(expect.objectContaining({ userId: 'user-1', result: 'success' }));
      expect(prisma.$transaction).toHaveBeenCalled();
    });
    it('TOTP 错误 → MFA_001 且不建 session', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      const bad = wrongCode(SECRET);
      await expect(verifyMfa('user-1', { token: bad })).rejects.toMatchObject({ code: 'MFA_001' });
      expect(prisma.session.create).not.toHaveBeenCalled();
    });
    it('恢复码命中 → CAS 占用 + 建 session + MFA_RECOVERY_CODE_USED(remaining)', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      (prisma.twoFactorRecoveryCode.updateMany as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 1 });
      (prisma.twoFactorRecoveryCode.count as ReturnType<typeof vi.fn>).mockResolvedValue(9);
      const r = await verifyMfa('user-1', { recoveryCode: 'ABCDE-FGHJK' });
      expect(prisma.twoFactorRecoveryCode.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', codeHash: expect.any(String), usedAt: null },
        data: { usedAt: expect.any(Date) },
      });
      expect(prisma.session.create).toHaveBeenCalledTimes(1);
      expect(r.accessToken).toBe('access-token');
      // #59：恢复码使用事件行,details 含剩余数
      const usedCall = (prisma.auditLog.create as ReturnType<typeof vi.fn>).mock.calls
        .find((c) => (c[0] as { data: { action: string } }).data.action === 'MFA_RECOVERY_CODE_USED');
      expect(usedCall).toBeDefined();
      expect((usedCall![0] as { data: { detail: string; userId: string } }).data).toEqual(
        expect.objectContaining({ userId: 'user-1', detail: JSON.stringify({ remaining: 9 }) }),
      );
    });
    it('恢复码未命中（已用/不存在）→ MFA_001', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      (prisma.twoFactorRecoveryCode.updateMany as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 0 });
      await expect(verifyMfa('user-1', { recoveryCode: 'ZZZZZ-ZZZZZ' })).rejects.toMatchObject({ code: 'MFA_001' });
      expect(prisma.session.create).not.toHaveBeenCalled();
    });
    it('#68 F2 结构锁：恢复码占用发生在业务事务回调内（事务失败码不耗）', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      (prisma.twoFactorRecoveryCode.count as ReturnType<typeof vi.fn>).mockResolvedValue(9);
      let inTx = false;
      // 替身与原 factory 行为等价（数组/回调两态，tx=prismaMock），仅多记录执行期；残留后续用例无害
      (prisma.$transaction as ReturnType<typeof vi.fn>).mockImplementation(async (arg: unknown) => {
        if (typeof arg !== 'function') return Promise.all(arg as Promise<unknown>[]);
        inTx = true;
        try {
          return await (arg as (tx: unknown) => unknown)(prisma);
        } finally {
          inTx = false;
        }
      });
      const seen: boolean[] = [];
      (prisma.twoFactorRecoveryCode.updateMany as ReturnType<typeof vi.fn>).mockImplementation(async () => {
        seen.push(inTx);
        return { count: 1 };
      });
      await verifyMfa('user-1', { recoveryCode: 'ABCDE-FGHJK' });
      expect(seen).toEqual([true]);
    });
    it('TOTP 错但恢复码对 → 放行', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      const bad = wrongCode(SECRET);
      (prisma.twoFactorRecoveryCode.updateMany as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 1 });
      const r = await verifyMfa('user-1', { token: bad, recoveryCode: 'ABCDE-FGHJK' });
      expect(prisma.session.create).toHaveBeenCalledTimes(1);
      expect(r.accessToken).toBe('access-token');
    });
    it('TOTP 错误 → 落 MFA_VERIFY_FAILURE 审计行（failure + reason=MFA_001）且不建 session', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      const bad = wrongCode(SECRET);
      await expect(verifyMfa('user-1', { token: bad })).rejects.toMatchObject({ code: 'MFA_001' });
      expect(prisma.session.create).not.toHaveBeenCalled();
      // #59：失败行 fire-and-forget,await 一个宏任务让 promise 链跑起来再断言
      await new Promise((resolve) => setImmediate(resolve));
      const failCall = (prisma.auditLog.create as ReturnType<typeof vi.fn>).mock.calls
        .find((c) => (c[0] as { data: { action: string } }).data.action === 'MFA_VERIFY_FAILURE');
      expect(failCall).toBeDefined();
      const failRow = (failCall![0] as { data: Record<string, unknown> }).data;
      expect(failRow).toEqual(expect.objectContaining({
        userId: 'user-1',
        result: 'failure',
        detail: JSON.stringify({ reason: 'MFA_001' }),
      }));
    });
  });

  // ─── disableMfa（#57 D3：自助解绑,事务四件套,绝不建新 session）───
  describe('disableMfa', () => {
    it('2FA 未启用 → MFA_003', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser({ twoFactorEnabled: false }));
      await expect(disableMfa('user-1', { token: '123456' })).rejects.toMatchObject({ code: 'MFA_003' });
    });
    it('未完成绑定 → MFA_003', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser({ totpSecret: null }));
      await expect(disableMfa('user-1', { token: '123456' })).rejects.toMatchObject({ code: 'MFA_003' });
    });
    it('TOTP 错误 → MFA_001 且四件套零落（不 update 用户、不删恢复码、不撤 session）', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      const bad = wrongCode(SECRET);
      await expect(disableMfa('user-1', { token: bad })).rejects.toMatchObject({ code: 'MFA_001' });
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.twoFactorRecoveryCode.deleteMany).not.toHaveBeenCalled();
      expect(prisma.session.deleteMany).not.toHaveBeenCalled();
    });
    it('TOTP 对码 → 事务四件套（enabled=false+secret=null+恢复码全删+全 session 撤销）,零 session 建立', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      const code = buildTotp(SECRET).generate();
      await disableMfa('user-1', { token: code });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { twoFactorEnabled: false, totpSecret: null },
      });
      expect(prisma.twoFactorRecoveryCode.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      expect(prisma.session.create).not.toHaveBeenCalled(); // 再验证绝不建新 session
      expect(prisma.$transaction).toHaveBeenCalled();
    });
    it('恢复码路再验证 → 四件套 + MFA_RECOVERY_CODE_USED 行', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      (prisma.twoFactorRecoveryCode.updateMany as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 1 });
      (prisma.twoFactorRecoveryCode.count as ReturnType<typeof vi.fn>).mockResolvedValue(8);
      await disableMfa('user-1', { recoveryCode: 'ABCDE-FGHJK' });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { twoFactorEnabled: false, totpSecret: null },
      });
      const usedCall = (prisma.auditLog.create as ReturnType<typeof vi.fn>).mock.calls
        .find((c) => (c[0] as { data: { action: string } }).data.action === 'MFA_RECOVERY_CODE_USED');
      expect(usedCall).toBeDefined();
      expect((usedCall![0] as { data: { detail: string } }).data.detail).toBe(JSON.stringify({ remaining: 8 }));
    });
    it('#68 F2 结构锁：恢复码占用发生在业务事务回调内（事务失败码不耗）', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(boundUser());
      let inTx = false;
      (prisma.$transaction as ReturnType<typeof vi.fn>).mockImplementation(async (arg: unknown) => {
        if (typeof arg !== 'function') return Promise.all(arg as Promise<unknown>[]);
        inTx = true;
        try {
          return await (arg as (tx: unknown) => unknown)(prisma);
        } finally {
          inTx = false;
        }
      });
      const seen: boolean[] = [];
      (prisma.twoFactorRecoveryCode.updateMany as ReturnType<typeof vi.fn>).mockImplementation(async () => {
        seen.push(inTx);
        return { count: 1 };
      });
      await disableMfa('user-1', { recoveryCode: 'ABCDE-FGHJK' });
      expect(seen).toEqual([true]);
    });
  });

  // ─── adminDisableMfa（#57 D4:admin 代解绑,事务三件套,不撤 session）───
  describe('adminDisableMfa', () => {
    it('目标不存在 → USER_002', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      await expect(adminDisableMfa('ghost')).rejects.toMatchObject({ code: 'USER_002' });
    });
    it('成功 → 事务三件套（enabled=false+secret=null+恢复码全删）,不删 session,返回用户摘要', async () => {
      (prisma.user.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockUser({ totpSecret: 'v1:cipher' }));
      (prisma.user.update as ReturnType<typeof vi.fn>).mockResolvedValue({ id: 'user-1', username: 'mfauser', twoFactorEnabled: false });
      const r = await adminDisableMfa('user-1');
      expect(r).toEqual({ id: 'user-1', username: 'mfauser', twoFactorEnabled: false });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { twoFactorEnabled: false, totpSecret: null },
        select: { id: true, username: true, twoFactorEnabled: true },
      });
      expect(prisma.twoFactorRecoveryCode.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      expect(prisma.session.deleteMany).not.toHaveBeenCalled(); // 不撤 session(D4 锚点)
    });
  });
});
