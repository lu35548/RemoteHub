// packages/backend/src/controllers/authController.ts
import type { Request, Response, NextFunction } from 'express';
import * as authService from '../services/authService.js';
import * as passwordResetService from '../services/passwordResetService.js';
import * as twoFactorService from '../services/twoFactorService.js';
import { createAppError, shouldClearRefreshCookie } from '../utils/appError.js';
import { hashRefreshToken } from '../utils/jwt.js';
import { prisma } from '../utils/prisma.js';

// cookie path 扩到 /api/v1（原 /api/v1/auth）：#34 WS upgrade 请求打 /api/v1/ws，
// 浏览器只对 path 前缀匹配的 cookie 随请求携带——path 锁在 /api/v1/auth 时 WS 握手永远拿不到
// refreshToken，upgrade 鉴权通道无从谈起。安全属性（httpOnly/secure/sameSite=strict）不变；
// 业务 API 不读该 cookie，CSRF 面无变化。
const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict' as const,
  path: '/api/v1',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 天
};

const CLEAR_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict' as const,
  path: '/api/v1',
  maxAge: 0,
};

function extractRefreshToken(req: Request): string | undefined {
  return req.cookies?.refreshToken;
}

/** POST /auth/login */
export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { username, password } = req.body;
    if (!username || !password) throw createAppError('AUTH_001');

    const result = await authService.login(username, password);

    // 票 #30：2FA enabled 用户 → mfaPending（不建 session、不落 cookie、不签 access token）
    if (result.mfaPending) {
      res.json({ success: true, data: { mfaPending: true, mfaStage: result.mfaStage, mfaToken: result.mfaToken } });
      return;
    }

    // 更新 session 的 userAgent 和 IP §5.1
    const tokenHash = hashRefreshToken(result.refreshToken);
    await prisma.session.updateMany({
      where: { tokenHash },
      data: {
        userAgent: (req.headers['user-agent'] || '').slice(0, 500),
        ip: req.ip?.slice(0, 45) || null,
      },
    });

    res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);
    res.json({ success: true, data: { accessToken: result.accessToken, user: result.user } });
  } catch (err) { next(err); }
}

/** POST /auth/register（仅 admin）*/
export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await authService.register(req.user.role, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) { next(err); }
}

/** POST /auth/refresh */
export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const token = extractRefreshToken(req);
    if (!token) throw createAppError('AUTH_004');

    const result = await authService.refresh(token);

    if (result.clearCookie) {
      res.cookie('refreshToken', '', CLEAR_COOKIE_OPTIONS);
    } else {
      res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);
    }

    res.json({ success: true, data: { accessToken: result.accessToken } });
  } catch (err) {
    if (shouldClearRefreshCookie(err)) {
      res.cookie('refreshToken', '', CLEAR_COOKIE_OPTIONS);
    }
    next(err);
  }
}

/** POST /auth/logout */
export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const token = extractRefreshToken(req);
    await authService.logout(token);
    res.cookie('refreshToken', '', CLEAR_COOKIE_OPTIONS);
    res.json({ success: true });
  } catch (err) { next(err); }
}

/** GET /auth/me */
export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await authService.getMe(req.user.id);
    res.json({ success: true, data: user });
  } catch (err) { next(err); }
}

/** POST /auth/change-password */
export async function changePassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { oldPassword, newPassword } = req.body;
    if (!oldPassword || !newPassword) {
      throw createAppError('VAL_001', [
        ...(!oldPassword ? [{ field: 'oldPassword', message: '旧密码不能为空' }] : []),
        ...(!newPassword ? [{ field: 'newPassword', message: '新密码不能为空' }] : []),
      ]);
    }
    await authService.changePassword(req.user.id, oldPassword, newPassword);
    res.cookie('refreshToken', '', CLEAR_COOKIE_OPTIONS);
    res.json({ success: true });
  } catch (err) { next(err); }
}

/** PATCH /auth/profile */
export async function updateProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const { nickname } = req.body;
    if (!nickname) throw createAppError('VAL_001', [{ field: 'nickname', message: '昵称不能为空' }]);
    const user = await authService.updateProfile(req.user.id, nickname);
    res.json({ success: true, data: user });
  } catch (err) { next(err); }
}

/** POST /auth/heartbeat —— 刷新当前用户活跃时间（T2） */
export async function heartbeat(req: Request, res: Response, next: NextFunction) {
  try {
    await authService.heartbeat(req.user.id);
    res.json({ success: true, data: null });
  } catch (err) { next(err); }
}

/** GET /auth/online —— 在线用户列表（T2） */
export async function getOnlineUsers(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await authService.getOnlineUsers();
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

/** POST /auth/forgot-password（公开，票 #28）：统一成功响应，不暴露用户存在性 */
export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { username } = req.body as { username?: unknown };
    if (typeof username !== 'string' || username.trim() === '') {
      throw createAppError('VAL_001', [{ field: 'username', message: '用户名不能为空' }]);
    }
    // ip/UA 原样透传（截断归一收口 service）；username 以 trim 后值查询（与 limiter keyGenerator 口径一致）
    await passwordResetService.requestPasswordReset(
      username.trim(),
      req.ip,
      req.headers['user-agent'],
    );
    res.json({ success: true });
  } catch (err) { next(err); }
}

/** POST /auth/reset-password（公开，票 #28）：token + 新密码 → 改密 + 撤全部 session */
export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, newPassword } = req.body as { token?: unknown; newPassword?: unknown };
    const missing: Array<{ field: string; message: string }> = [];
    if (typeof token !== 'string' || token === '') {
      missing.push({ field: 'token', message: 'token 不能为空' });
    }
    if (typeof newPassword !== 'string' || newPassword === '') {
      missing.push({ field: 'newPassword', message: '新密码不能为空' });
    }
    if (missing.length > 0 || typeof token !== 'string' || typeof newPassword !== 'string') {
      throw createAppError('VAL_001', missing);
    }
    await passwordResetService.resetPassword(token, newPassword);
    res.json({ success: true });
  } catch (err) { next(err); }
}

// ─── 2FA（票 #30，mfaAuthMiddleware 守卫：aud:'mfa' 专用 token，与 access 互斥）───

/** POST /auth/mfa/setup：发 secret + otpauth:// URI（stateless，confirm 校验通过才落库） */
export async function mfaSetup(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await twoFactorService.generateMfaSetup(req.user.id);
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

/** POST /auth/mfa/confirm：校验一次 TOTP → secret 密文落库 + 恢复码一次性返回 */
export async function mfaConfirm(req: Request, res: Response, next: NextFunction) {
  try {
    const { secret, token } = req.body as { secret?: unknown; token?: unknown };
    const missing: Array<{ field: string; message: string }> = [];
    if (typeof secret !== 'string' || secret === '') {
      missing.push({ field: 'secret', message: 'secret 不能为空' });
    }
    if (typeof token !== 'string' || token === '') {
      missing.push({ field: 'token', message: '验证码不能为空' });
    }
    if (missing.length > 0 || typeof secret !== 'string' || typeof token !== 'string') {
      throw createAppError('VAL_001', missing);
    }
    const data = await twoFactorService.confirmMfaSetup(req.user.id, secret, token);
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

/** POST /auth/mfa/verify：TOTP 或恢复码 → 换正式 access token + 建 session。
 * 验证码错误走 400 MFA_001（业务校验失败 ≠ 认证失败，RESET_001/AUTH_006 同款教训）；
 * mfa token 无效/过期是 401 MFA_002——前端收到后应重走密码登录。
 * #59：verify 成败落审计（成功 AUTH_LOGIN+MFA_VERIFY_SUCCESS 双行、失败 MFA_VERIFY_FAILURE），
 * ip/userAgent 此处透传（auditMiddleware 通道对双行/换 action 语义不够用，落行在 service）。 */
export async function mfaVerify(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, recoveryCode } = req.body as { token?: unknown; recoveryCode?: unknown };
    const hasToken = typeof token === 'string' && token !== '';
    const hasRecovery = typeof recoveryCode === 'string' && recoveryCode !== '';
    if (!hasToken && !hasRecovery) {
      throw createAppError('VAL_001', [{ field: 'token', message: '请提供动态验证码或恢复码' }]);
    }
    const result = await twoFactorService.verifyMfa(
      req.user.id,
      { token: hasToken ? (token as string) : undefined, recoveryCode: hasRecovery ? (recoveryCode as string) : undefined },
      { ip: req.ip, userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null },
    );

    // session 的 userAgent/IP 归一（login 同款）
    const tokenHash = hashRefreshToken(result.refreshToken);
    await prisma.session.updateMany({
      where: { tokenHash },
      data: {
        userAgent: (req.headers['user-agent'] || '').slice(0, 500),
        ip: req.ip?.slice(0, 45) || null,
      },
    });

    res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);
    res.json({ success: true, data: { accessToken: result.accessToken, user: result.user } });
  } catch (err) { next(err); }
}

// ─── 批16 #57：mfa 生命周期自助通道（access-token 守卫，非 mfaAuthMiddleware 挑战通道）───
// 形状/校验与挑战流对应端点同构（复用 twoFactorService 函数）；守卫差异在路由挂载层
// （authMiddleware），service 通道参数 { requireEnabled: false } 见 twoFactorService D2 注释。

/** POST /auth/mfa/enable-setup：自助启用第一步（发 secret + otpauth:// URI，不落库） */
export async function mfaEnableSetup(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await twoFactorService.generateMfaSetup(req.user.id, { requireEnabled: false });
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

/** POST /auth/mfa/enable-confirm：自助启用第二步（校验一次 TOTP → secret 落库 + 置位 twoFactorEnabled
 * + 恢复码一次性返回）。已绑定（totpSecret 已存在）被守卫挡 MFA_003（400 冲突语义）。 */
export async function mfaEnableConfirm(req: Request, res: Response, next: NextFunction) {
  try {
    const { secret, token } = req.body as { secret?: unknown; token?: unknown };
    const missing: Array<{ field: string; message: string }> = [];
    if (typeof secret !== 'string' || secret === '') {
      missing.push({ field: 'secret', message: 'secret 不能为空' });
    }
    if (typeof token !== 'string' || token === '') {
      missing.push({ field: 'token', message: '验证码不能为空' });
    }
    if (missing.length > 0 || typeof secret !== 'string' || typeof token !== 'string') {
      throw createAppError('VAL_001', missing);
    }
    const data = await twoFactorService.confirmMfaSetup(req.user.id, secret, token, { requireEnabled: false });
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

/** POST /auth/mfa/disable：自助解绑（TOTP XOR 恢复码再验证，绝不建新 session）→ 事务四件套
 * （enabled=false + secret=null + 恢复码全删 + 全 session 撤销，对齐改密先例）。
 * XOR 契约：两字段都缺/都给均 422 VAL_001（与 verify 的「TOTP 优先恢复码兜底」不同口径——
 * 解绑是高危操作，显式单因子意图）。 */
export async function mfaDisable(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, recoveryCode } = req.body as { token?: unknown; recoveryCode?: unknown };
    const hasToken = typeof token === 'string' && token !== '';
    const hasRecovery = typeof recoveryCode === 'string' && recoveryCode !== '';
    if (!hasToken && !hasRecovery) {
      throw createAppError('VAL_001', [{ field: 'token', message: '请提供动态验证码或恢复码' }]);
    }
    if (hasToken && hasRecovery) {
      throw createAppError('VAL_001', [{ field: 'recoveryCode', message: '动态验证码与恢复码只能提供其一' }]);
    }
    await twoFactorService.disableMfa(
      req.user.id,
      { token: hasToken ? (token as string) : undefined, recoveryCode: hasRecovery ? (recoveryCode as string) : undefined },
      { ip: req.ip, userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null },
    );
    res.json({ success: true });
  } catch (err) { next(err); }
}
