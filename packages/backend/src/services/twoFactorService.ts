// packages/backend/src/services/twoFactorService.ts
// 2FA 域（P1-3，票 #30，spec W1-2 修正后方案）：
// - 登录二段：enabled 用户密码通过后发 aud:'mfa' 挑战 token（15 分钟），session 建立时机
//   推迟到 mfa/verify 成功后——绝不提前建 session / 签 access token（spec 修正表 #1）
// - 绑定流：setup 发 secret+URI（不落库）→ confirm 校验一次 TOTP 后才既有 CAS 条件写落库（加密走通用通道）
//   + 生成恢复码一次性返回（OWASP 口径：N 组单次 + hash 存储 + 用后作废，libcheck-auth §2）
// - 批 16（#57/#59）：自助 enable 流（access-token 通道，守卫参数化）+ disable 再验证解绑（事务
//   四件套）+ admin 代解绑（事务三件套，不撤 session）；verify 成败/恢复码使用落审计（爆破可见性）。
import crypto from 'node:crypto';
import { prisma } from '../utils/prisma.js';
import type { Prisma } from '@prisma/client';
import { encrypt, decrypt } from '../utils/encryption.js';
import { signAccessToken, generateRefreshToken, hashRefreshToken } from '../utils/jwt.js';
import { createAppError } from '../utils/appError.js';
import { logger } from '../utils/logger.js';
import { toUserPublic } from './authService.js';
// maskIp 跨层引用（service → middleware 单向，audit.ts 不反向依赖 service 无循环）：
// service 手写审计行须与 auditMiddleware 通道落行同形状（ip 掩码口径一致，审计页统一展示）。
import { maskIp } from '../middleware/audit.js';
import * as OTPAuth from 'otpauth';

/** 恢复码组数（OWASP 常见 8-10 组，取 10） */
const RECOVERY_CODE_COUNT = 10;
/** base32 风格字母表，去除易混淆字符（0/O、1/I/L） */
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** 标准 base32（RFC 4648，A-Z2-7）形状校验，拦截乱码 secret 进 HMAC */
const BASE32_PATTERN = /^[A-Z2-7]+=*$/;
/** 恢复码验证/落库前的归一化：去分隔符 + 大写（用户手输大小写/横杠差异容忍） */
function normalizeRecoveryCode(code: string): string {
  return code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function hashRecoveryCode(code: string): string {
  return crypto.createHash('sha256').update(normalizeRecoveryCode(code)).digest('hex');
}

function generateRecoveryCode(): string {
  const bytes = crypto.randomBytes(10);
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]).join('');
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

function buildTotp(secretBase32: string, label: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: 'RemoteHub',
    label,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
}

/**
 * 绑定/验证共用的前置状态守卫：加载用户 + isActive + admin 开关判定。
 * #57 D2 守卫参数化：requireEnabled 按「通道」区分——挑战流（既有三端点）保持 true 前置
 * （admin 开闸后导流），自助 enable 流（access-token 端点）传 false（目标用户 enabled=false）。
 * 默认 true = 挑战流既有调用点零变化。
 */
async function loadGuardedUser(userId: string, requireBound: boolean, requireEnabled = true) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.isActive) throw createAppError('MFA_002');
  if (requireEnabled && !user.twoFactorEnabled) throw createAppError('MFA_003');
  if (requireBound !== Boolean(user.totpSecret)) throw createAppError('MFA_003');
  return user;
}

/** 守卫通道参数（#57 D2）：自助 enable 流传 { requireEnabled: false }，挑战流调用点零变化 */
export interface MfaChannelOptions {
  requireEnabled?: boolean;
}

/** verify/disable 手写审计行的请求上下文（ip/userAgent；auditMiddleware 通道拿不到的由 controller 透传） */
export interface MfaAuditContext {
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * #59 恢复码使用审计行（MFA_RECOVERY_CODE_USED）：fire-and-forget，失败只记日志不破主流程
 * （ipMonitor 先例）。details 含剩余可用数（remaining，CAS 占用后 usedAt=null 计数）。
 */
function writeRecoveryCodeUsedAudit(userId: string, remaining: number, ctx: MfaAuditContext): void {
  void prisma.auditLog
    .create({
      data: {
        userId,
        action: 'MFA_RECOVERY_CODE_USED',
        resource: 'security',
        resourceId: userId,
        result: 'success',
        detail: JSON.stringify({ remaining }),
        ip: maskIp(ctx.ip),
        userAgent: ctx.userAgent?.slice(0, 500) ?? null,
      },
    })
    .catch((err: Error) => logger.error('恢复码使用审计落库失败（不传播）', { userId, error: err.message }));
}

/**
 * verify/disable 共用的第二因子校验段（#57 D3「复用 verifyMfa 底层校验、绕过 session 建立」的抽取面）：
 * TOTP 优先、恢复码兜底（CAS 原子占用，并发复用同码仅一个成功）；不过抛 MFA_001。
 * 恢复码命中时落 MFA_RECOVERY_CODE_USED 审计（含剩余数）。
 * 返回校验方式（totp/recovery），供登录成功行语义扩展；本函数不建 session、不签 token。
 */
async function verifySecondFactorTx(
  tx: Prisma.TransactionClient,
  user: { id: string; username: string; totpSecret: string | null },
  input: { token?: string; recoveryCode?: string },
  ctx: MfaAuditContext = {},
): Promise<{ method: 'totp' | 'recovery' }> {
  let verified = false;
  let viaRecovery = false;
  if (input.token) {
    // 显式收窄（review note）：调用方守卫已保证非 null，此处仅为类型系统显式化；null 视为
    // 状态异常拒绝，杜绝 `!` 断言喂 null 给 decrypt
    if (!user.totpSecret) throw createAppError('MFA_002');
    const totp = buildTotp(decrypt(user.totpSecret), user.username);
    verified = totp.validate({ token: input.token, window: 1 }) !== null;
  }
  if (!verified && input.recoveryCode) {
    // CAS 原子占用（RESET_001 同款守卫）：并发复用同码仅一个成功。
    // #68 F2：占用必须在业务事务内执行——事务任何一步失败（如 session 建立被回滚），
    // 占用随事务一起回滚，恢复码不白耗（修复前占用在事务外，事务失败码已耗不还原）
    const claimed = await tx.twoFactorRecoveryCode.updateMany({
      where: { userId: user.id, codeHash: hashRecoveryCode(input.recoveryCode), usedAt: null },
      data: { usedAt: new Date() },
    });
    verified = claimed.count === 1;
    viaRecovery = verified;
    if (verified) {
      // #59：恢复码使用事件可见性——哪个码被用不可见（hash 单向），剩余数走 details
      const remaining = await tx.twoFactorRecoveryCode.count({
        where: { userId: user.id, usedAt: null },
      });
      writeRecoveryCodeUsedAudit(user.id, remaining, ctx);
    }
  }
  if (!verified) throw createAppError('MFA_001');
  return { method: viaRecovery ? 'recovery' : 'totp' };
}

/** 手写审计行的通用形状（success 口径；失败行不走这里） */
function auditRowData(
  userId: string,
  action: 'AUTH_LOGIN' | 'MFA_VERIFY_SUCCESS',
  ctx: MfaAuditContext,
  method: 'totp' | 'recovery',
) {
  return {
    userId,
    action,
    resource: 'security' as const,
    resourceId: userId,
    result: 'success' as const,
    // #59 code-review E2：接线验证方式——恢复码登录是比 TOTP 更高风险事件，安全侧可从成功行区分
    detail: JSON.stringify({ method }),
    ip: maskIp(ctx.ip),
    userAgent: ctx.userAgent?.slice(0, 500) ?? null,
  };
}

/**
 * 绑定流第一步：生成 secret + otpauth:// URI（stateless 不落库）。
 * secret 只在 confirm 校验通过后落库（票面口径「验证一次 TOTP 后落库」），
 * 未确认即放弃不留脏状态，下次登录仍进绑定页。
 * 挑战流（默认）要求 enabled=true 前置；自助 enable 流传 { requireEnabled: false }。
 */
export async function generateMfaSetup(userId: string, options: MfaChannelOptions = {}) {
  const user = await loadGuardedUser(userId, false, options.requireEnabled ?? true);
  const secret = new OTPAuth.Secret({ size: 20 }).base32;
  const totp = buildTotp(secret, user.username);
  return { secret, otpauthUri: totp.toString() };
}

/**
 * 绑定流第二步：校验一次 TOTP → secret 密文 CAS 条件写落库（事务内守卫）+ 生成恢复码（一次性返回）。
 * #57 D2：置位点在 confirm 事务内（CAS data 同置 twoFactorEnabled=true——绑定完成即启用，
 * 无 enabled+secret=null 中间态）。挑战流用户 enabled 已 true，置位幂等无害。
 */
export async function confirmMfaSetup(userId: string, secret: string, token: string, options: MfaChannelOptions = {}) {
  const user = await loadGuardedUser(userId, false, options.requireEnabled ?? true);
  if (!BASE32_PATTERN.test(secret)) {
    throw createAppError('VAL_001', [{ field: 'secret', message: 'secret 格式无效' }]);
  }
  const delta = buildTotp(secret, user.username).validate({ token, window: 1 });
  if (delta === null) throw createAppError('MFA_001');

  const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, generateRecoveryCode);
  await prisma.$transaction(async (tx) => {
    // 事务内条件写守卫（CAS，对照批 1 resetPassword `usedAt: null` 先例）：loadGuardedUser 的
    // 读-验-写非原子，双端点并发 confirm（各持有效 TOTP）可同时过守卫；`totpSecret 仍为 null`
    // 条件写保证仅一个赢家——输家 count=0 → MFA_003（语义=「已被并发请求绑定」，与 loadGuardedUser
    // 的已绑定 MFA_003 同状态码），杜绝后写覆盖 secret + 双份恢复码并存。
    // 两条件同拍：自助流（enabled=false 起步）CAS 成功即完成「绑定+启用」原子置位；
    // 挑战流（enabled 已 true）置位幂等。
    const claimed = await tx.user.updateMany({
      where: { id: user.id, totpSecret: null },
      data: { totpSecret: encrypt(secret), twoFactorEnabled: true },
    });
    if (claimed.count !== 1) throw createAppError('MFA_003');
    // 恢复码创建须在守卫成功路径内、同一事务，与 secret 写入原子
    await tx.twoFactorRecoveryCode.createMany({
      data: recoveryCodes.map((code) => ({ userId: user.id, codeHash: hashRecoveryCode(code) })),
    });
  });
  return { recoveryCodes };
}

/** 登录二段：TOTP 优先、恢复码兜底 → 建正式 session + 签 access token。
 * #59 审计契约：mfaPending 第一段不再落 AUTH_LOGIN（auditMiddleware skip 摘除伪装 success）；
 * 二段成功=AUTH_LOGIN（实名 userId）与 MFA_VERIFY_SUCCESS 同事务双行（一行登录语义保趋势口径、
 * 一行校验语义供安全消费）；二段失败落 MFA_VERIFY_FAILURE（fire-and-forget）。 */
export async function verifyMfa(userId: string, input: { token?: string; recoveryCode?: string }, ctx: MfaAuditContext = {}) {
  const user = await loadGuardedUser(userId, true);

  try {
    // #59：session 建立与双审计行同事务——session 成功而审计缺席=登录趋势漏计。
    // #68 F2：第二因子校验（含恢复码占用）也并入同事务——任何一步失败全量回滚，
    // 恢复码不白耗（修复前占用在事务外，session 事务失败时码已耗不还原）。
    return await prisma.$transaction(async (tx) => {
      const { method } = await verifySecondFactorTx(tx, user, input, ctx);
      const refreshToken = generateRefreshToken();
      await tx.session.create({
        data: {
          userId: user.id,
          tokenHash: hashRefreshToken(refreshToken),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
      await tx.auditLog.create({ data: auditRowData(user.id, 'AUTH_LOGIN', ctx, method) });
      await tx.auditLog.create({ data: auditRowData(user.id, 'MFA_VERIFY_SUCCESS', ctx, method) });
      const accessToken = await signAccessToken(user.id);
      return { accessToken, refreshToken, user: toUserPublic(user) };
    });
  } catch (err) {
    // #59：二段失败落 MFA_VERIFY_FAILURE（爆破可见性核心行）。fire-and-forget：审计失败
    // 不改写业务错误（MFA_001 照抛）；ip 掩码/userAgent 截断与 auditMiddleware 行同形状。
    void prisma.auditLog
      .create({
        data: {
          userId,
          action: 'MFA_VERIFY_FAILURE',
          resource: 'security',
          resourceId: userId,
          result: 'failure',
          detail: JSON.stringify({ reason: err instanceof Error && 'code' in err ? String((err as { code: unknown }).code) : 'UNKNOWN' }),
          ip: maskIp(ctx.ip),
          userAgent: ctx.userAgent?.slice(0, 500) ?? null,
        },
      })
      .catch((e: Error) => logger.error('MFA_VERIFY_FAILURE 审计落库失败（不传播）', { userId, error: e.message }));
    throw err;
  }
}

/**
 * 自助解绑（#57 D3，access-token 通道）：TOTP XOR 恢复码再验证（复用 verifySecondFactor，
 * 绝不建新 session）→ 事务四件套：twoFactorEnabled=false + totpSecret=null + 恢复码全删
 * （与 confirm 不清旧码对称，堵旧码跨周期残留）+ 全 session 撤销（对齐改密先例）。
 * disable 本身成败走 auditMiddleware（MFA_DISABLE，路由挂载）；恢复码路的使用事件
 * 由 verifySecondFactor 落 MFA_RECOVERY_CODE_USED。
 */
export async function disableMfa(userId: string, input: { token?: string; recoveryCode?: string }, ctx: MfaAuditContext = {}) {
  const user = await loadGuardedUser(userId, true);
  // #68 F2：再验证（含恢复码占用）与四件套同事务——占用 CAS 失败抛 MFA_001 全量回滚，
  // 事务失败（如 session 撤销异常）占用同样回滚，恢复码不白耗
  await prisma.$transaction(async (tx) => {
    await verifySecondFactorTx(tx, user, input, ctx);
    await tx.user.update({ where: { id: userId }, data: { twoFactorEnabled: false, totpSecret: null } });
    await tx.twoFactorRecoveryCode.deleteMany({ where: { userId } });
    await tx.session.deleteMany({ where: { userId } });
  });
}

/**
 * admin 代解绑（#57 D4，循 reset-link 先例的 MFA 专属端点）：事务三件套——twoFactorEnabled=false
 * + totpSecret=null + 恢复码全删；**不撤 session**（现存 session 无 mfa 语义，被解绑用户下次
 * 登录直接跳过二段）。幂等：未启用用户调用同样清三件套（no-op 无害）。目标不存在 404 USER_002。
 */
export async function adminDisableMfa(targetId: string) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetId } });
    if (!target) throw createAppError('USER_002');
    const updated = await tx.user.update({
      where: { id: targetId },
      data: { twoFactorEnabled: false, totpSecret: null },
      select: { id: true, username: true, twoFactorEnabled: true },
    });
    await tx.twoFactorRecoveryCode.deleteMany({ where: { userId: targetId } });
    return updated;
  });
}
