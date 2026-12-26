// packages/backend/src/routes/authRoutes.ts
import { Router, type Router as RouterType } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { mfaAuthMiddleware } from '../middleware/mfaAuth.js';
import { roleMiddleware } from '../middleware/role.js';
import { auditMiddleware } from '../middleware/audit.js';
import { forgotPasswordIpLimiter, forgotPasswordUserLimiter } from '../middleware/passwordResetLimiter.js';
import { mfaSetupConfirmLimiter, mfaVerifyLimiter } from '../middleware/mfaLimiter.js';
import * as authController from '../controllers/authController.js';

export const authRoutes: RouterType = Router();

/** #59 skip 判定共用：envelope 是否为 mfaPending 挑战响应（详 login 挂载点注释） */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// 速率限制已在 server.ts 全局注册，此处不再重复。
// 审计挂载（票 #16）：login/logout/change-password/profile 归 security 域；register 记
// USER_CREATE（spec 修正表 #13，行为语义优先于端点命名）。audit 在 authMiddleware 之后
// （要 req.user）、role 之前（403 同样记 failure）。refresh/heartbeat/GET 不审计（spec 排除）。

/**
 * @swagger
 * /api/v1/auth/login:
 *   post:
 *     summary: 登录(限流;2FA enabled 用户返回挑战)
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, password]
 *             properties:
 *               username: { type: string }
 *               password: { type: string, format: password }
 *     responses:
 *       200:
 *         description: 登录成功(accessToken+user);2FA 用户返回 mfaPending 挑战(mfaToken,无 access token)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       429:
 *         $ref: '#/components/responses/RateLimited'
 */
// #59：mfaPending 挑战响应不落 AUTH_LOGIN（无 session 的伪装 success，语义失真）——
// skip 判定摘除；登录成功语义移到二段成功时点（twoFactorService 同事务双行 AUTH_LOGIN+MFA_VERIFY_SUCCESS）
authRoutes.post(
  '/login',
  auditMiddleware({
    action: 'AUTH_LOGIN',
    resource: 'security',
    skip: (envelope) => isRecord(envelope) && (envelope as { data?: { mfaPending?: unknown } }).data?.mfaPending === true,
  }),
  authController.login,
);
/**
 * @swagger
 * /api/v1/auth/register:
 *   post:
 *     summary: 创建用户(admin 专属,限流;审计 USER_CREATE)
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, password, nickname]
 *             properties:
 *               username: { type: string }
 *               password: { type: string, format: password }
 *               role: { type: string, enum: [admin, user], description: 可选,默认 user }
 *               nickname: { type: string, description: 昵称(必填) }
 *     responses:
 *       201:
 *         description: 用户已创建
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       409:
 *         description: 用户名已存在(USER_001)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       429:
 *         $ref: '#/components/responses/RateLimited'
 *       422:
 *         $ref: '#/components/responses/ValidationError'
 */
authRoutes.post('/register', authMiddleware, auditMiddleware({ action: 'USER_CREATE', resource: 'user' }), roleMiddleware('admin'), authController.register);
/**
 * @swagger
 * /api/v1/auth/refresh:
 *   post:
 *     summary: 刷新 access token(限流;refreshToken 走 httpOnly cookie)
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: 新 accessToken
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       429:
 *         $ref: '#/components/responses/RateLimited'
 */
authRoutes.post('/refresh', authController.refresh);
/**
 * @swagger
 * /api/v1/auth/logout:
 *   post:
 *     summary: 登出(撤销当前 session)
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: 已登出
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
authRoutes.post('/logout', authMiddleware, auditMiddleware({ action: 'AUTH_LOGOUT', resource: 'security' }), authController.logout);
/**
 * @swagger
 * /api/v1/auth/me:
 *   get:
 *     summary: 当前用户信息
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: 当前用户(不含密码哈希)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
authRoutes.get('/me', authMiddleware, authController.me);
/**
 * @swagger
 * /api/v1/auth/change-password:
 *   post:
 *     summary: 修改密码(成功后撤销全部 session,必被踢下线——契约非 bug)
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [oldPassword, newPassword]
 *             properties:
 *               oldPassword: { type: string, format: password }
 *               newPassword: { type: string, format: password }
 *     responses:
 *       200:
 *         description: 已修改(所有 session 已撤销)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: 旧密码错误(AUTH_006)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       422:
 *         $ref: '#/components/responses/ValidationError'
 */
authRoutes.post('/change-password', authMiddleware, auditMiddleware({ action: 'AUTH_PASSWORD_CHANGE', resource: 'security' }), authController.changePassword);
/**
 * @swagger
 * /api/v1/auth/profile:
 *   patch:
 *     summary: 更新我的资料
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, description: 可更新字段(如昵称等展示信息) }
 *     responses:
 *       200:
 *         description: 更新后的用户
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       422:
 *         $ref: '#/components/responses/ValidationError'
 */
authRoutes.patch('/profile', authMiddleware, auditMiddleware({ action: 'AUTH_PROFILE_UPDATE', resource: 'security' }), authController.updateProfile);
/**
 * @swagger
 * /api/v1/auth/heartbeat:
 *   post:
 *     summary: 在线心跳(客户端 5s 固定节奏)
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: 已记录
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
authRoutes.post('/heartbeat', authMiddleware, authController.heartbeat);
/**
 * @swagger
 * /api/v1/auth/online:
 *   get:
 *     summary: 在线用户列表(5 分钟窗口)
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: 在线用户数组
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 */
authRoutes.get('/online', authMiddleware, authController.getOnlineUsers);

// 密码重置（票 #28，公开端点）：限流双轨挂路由级（避开 app.use 挂载点剥前缀陷阱，
// 且 server.ts 由并行票占用）；audit 循 login 公开端点先例（userId 落 null），
// 排在 limiter 之后——429 不落审计，与 login 同口径。
/**
 * @swagger
 * /api/v1/auth/forgot-password:
 *   post:
 *     summary: 忘记密码(公开,IP+用户双轨限流;响应恒中性防枚举)
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username]
 *             properties:
 *               username: { type: string }
 *     responses:
 *       200:
 *         description: 恒中性成功(用户存在与否不泄露;重置链接仅经 admin 面板转交)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       429:
 *         $ref: '#/components/responses/RateLimited'
 *       422:
 *         $ref: '#/components/responses/ValidationError'
 */
authRoutes.post(
  '/forgot-password',
  forgotPasswordIpLimiter,
  forgotPasswordUserLimiter,
  auditMiddleware({ action: 'AUTH_PASSWORD_RESET_REQUEST', resource: 'security' }),
  authController.forgotPassword,
);
/**
 * @swagger
 * /api/v1/auth/reset-password:
 *   post:
 *     summary: 重置密码(公开;一次性 token 用后即焚,成功撤销全部 session)
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, newPassword]
 *             properties:
 *               token: { type: string, description: 重置令牌(1 小时有效,最多 3 次/用户) }
 *               newPassword: { type: string, format: password }
 *     responses:
 *       200:
 *         description: 密码已重置(全部 session 撤销)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: 令牌无效/过期/已复用(RESET_001)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       422:
 *         $ref: '#/components/responses/ValidationError'
 */
authRoutes.post(
  '/reset-password',
  auditMiddleware({ action: 'AUTH_PASSWORD_RESET', resource: 'security' }),
  authController.resetPassword,
);

// 2FA（票 #30）：mfaAuthMiddleware 守卫（aud:'mfa' 挑战 token，login 二段签发）。
// 三端点均挂 per-IP 限流（TOTP 爆破节流，libcheck-auth §1；review F3 补 setup/confirm，
// confirm 有 TOTP 猜测面），limiter 在 mfaAuth 之前（429 不消耗 mfa token 验签与查库）；
// 三端点不挂审计（挑战阶段无 session/无业务写操作，session 建立时点已在 login 审计覆盖之外，票面未要求）。
/**
 * @swagger
 * /api/v1/auth/mfa/setup:
 *   post:
 *     summary: 发起 2FA 绑定(mfa 挑战 token;返回 secret+otpauthUri)
 *     description: security 标 bearerAuth 系折中呈现;实际守卫为 mfaAuthMiddleware(aud:'mfa' 短时挑战 token,login 二段签发),非常规 access token。
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: 绑定材料(secret 手输 / otpauthUri 渲染二维码)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       429:
 *         $ref: '#/components/responses/RateLimited'
 */
authRoutes.post('/mfa/setup', mfaSetupConfirmLimiter, mfaAuthMiddleware, authController.mfaSetup);
/**
 * @swagger
 * /api/v1/auth/mfa/confirm:
 *   post:
 *     summary: 确认 2FA 绑定(校验一次 TOTP 后落库,返回恢复码)
 *     description: security 标 bearerAuth 系折中呈现;实际守卫为 mfaAuthMiddleware(aud:'mfa' 短时挑战 token,login 二段签发),非常规 access token。
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [secret, token]
 *             properties:
 *               secret: { type: string }
 *               token: { type: string, description: 6 位 TOTP }
 *     responses:
 *       200:
 *         description: 绑定完成(返回恢复码)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: 验证码错误(MFA_001)或状态冲突(MFA_003)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: 挑战令牌无效/过期(MFA_002)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       429:
 *         $ref: '#/components/responses/RateLimited'
 *       422:
 *         $ref: '#/components/responses/ValidationError'
 */
authRoutes.post('/mfa/confirm', mfaSetupConfirmLimiter, mfaAuthMiddleware, authController.mfaConfirm);
/**
 * @swagger
 * /api/v1/auth/mfa/verify:
 *   post:
 *     summary: 2FA 挑战验证(成功换发 access token)
 *     description: security 标 bearerAuth 系折中呈现;实际守卫为 mfaAuthMiddleware(aud:'mfa' 短时挑战 token,login 二段签发),非常规 access token。
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token]
 *             properties:
 *               token: { type: string, description: 6 位 TOTP 或恢复码 }
 *     responses:
 *       200:
 *         description: 验证通过(accessToken+user)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: 验证码或恢复码错误(MFA_001)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: 挑战令牌无效/过期(MFA_002)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       429:
 *         $ref: '#/components/responses/RateLimited'
 *       422:
 *         $ref: '#/components/responses/ValidationError'
 */
authRoutes.post('/mfa/verify', mfaVerifyLimiter, mfaAuthMiddleware, authController.mfaVerify);

// ─── 批16 #57/#59：mfa 生命周期自助通道（access-token 守卫 = authMiddleware，非挑战通道）───
// enable 流挂 mfaSetupConfirmLimiter（防 TOTP 空间猜测，语义同「mfa 流程防爆破」）；
// disable 挂 mfaVerifyLimiter（同 verify 的爆破节流口径）。enable-confirm 落 MFA_ENABLE、
// disable 落 MFA_DISABLE（成败都记，auditMiddleware 通道）；verify 端点的审计在 service 层
// 双行/失败行（authController.mfaVerify 注释），不挂 auditMiddleware。

/**
 * @swagger
 * /api/v1/auth/mfa/enable-setup:
 *   post:
 *     summary: 发起 2FA 自助启用(access token;返回 secret+otpauthUri)
 *     description: 面向已登录用户的应用内启用通道(#57);守卫为常规 authMiddleware。已绑定(totpSecret 已存在)用户调用返回 400 MFA_003。
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: 绑定材料(secret 手输 / otpauthUri 渲染二维码)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: 已完成绑定或 2FA 状态冲突(MFA_003)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       429:
 *         $ref: '#/components/responses/RateLimited'
 */
authRoutes.post('/mfa/enable-setup', mfaSetupConfirmLimiter, authMiddleware, authController.mfaEnableSetup);
/**
 * @swagger
 * /api/v1/auth/mfa/enable-confirm:
 *   post:
 *     summary: 确认 2FA 自助启用(校验一次 TOTP 后落库并置位启用,返回恢复码;落 MFA_ENABLE 审计)
 *     description: 事务内置位 twoFactorEnabled=true(绑定完成即启用,无中间态);成功落 MFA_ENABLE 审计行。已绑定用户返回 400 MFA_003。
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [secret, token]
 *             properties:
 *               secret: { type: string }
 *               token: { type: string, description: 6 位 TOTP }
 *     responses:
 *       200:
 *         description: 启用完成(返回恢复码)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: 验证码错误(MFA_001)或状态冲突/已绑定(MFA_003)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       429:
 *         $ref: '#/components/responses/RateLimited'
 *       422:
 *         $ref: '#/components/responses/ValidationError'
 */
authRoutes.post(
  '/mfa/enable-confirm',
  mfaSetupConfirmLimiter,
  authMiddleware,
  auditMiddleware({ action: 'MFA_ENABLE', resource: 'security', getResourceId: (req) => req.user?.id }),
  authController.mfaEnableConfirm,
);
/**
 * @swagger
 * /api/v1/auth/mfa/disable:
 *   post:
 *     summary: 自助解绑 2FA(TOTP 或恢复码再验证;事务四件套+全 session 撤销;落 MFA_DISABLE 审计)
 *     description: 再验证复用 verify 底层校验但绝不建新 session。解绑后全部会话被踢,需重新登录。
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               token: { type: string, description: 6 位 TOTP(与 recoveryCode 二选一,不可同给) }
 *               recoveryCode: { type: string, description: 恢复码(与 token 二选一,不可同给) }
 *     responses:
 *       200:
 *         description: 解绑完成(全 session 撤销)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       400:
 *         description: 再验证失败(MFA_001)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       429:
 *         $ref: '#/components/responses/RateLimited'
 *       422:
 *         description: token 与 recoveryCode 都缺或同给(VAL_001)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/responses/ValidationError'
 */
authRoutes.post(
  '/mfa/disable',
  mfaVerifyLimiter,
  authMiddleware,
  auditMiddleware({ action: 'MFA_DISABLE', resource: 'security', getResourceId: (req) => req.user?.id }),
  authController.mfaDisable,
);
