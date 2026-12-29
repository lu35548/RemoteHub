// packages/backend/src/middleware/credentialDenyAudit.ts
// B5（tasks 5.7，2026-12-29 裁决）：凭据域权限拒绝落审计——揭示/写/下载的权限门（projectRoleMiddleware）
// 拒绝时程序化落一条 result='failure' 行，detail 最小形状 { attempted, role }（天然无机密——
// 成功响应包络的机密泄漏顾虑不适用于拒绝场景；对齐 CONTEXT.md「审计含成败」域语义与
// import 403 留痕先例）。列表端点不挂（viewer+ 元数据可见，被拒=非成员，403 响应本身无副作用）。
//
// 实现口径：挂载于 authMiddleware 之后、projectRoleMiddleware 之前（权限门直接 res.status(403).json
// 返回、不经过后续中间件，故只能在其**之前**拦）；res 'finish' 事件后判定 statusCode===403 落行
// （fire-and-forget，失败仅日志不传播——对齐 writeCredentialAudit 失败语义）。
// role 取项目成员角色（member.role）；非成员记 'non-member'（无项目角色可记）。
// admin 直通永不 403；authMiddleware 的 401 不落（无 userId）；禁用用户 403（AUTH_005）同落——
// 禁用账号未遂访问亦是安全信号。
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { prisma } from '../utils/prisma.js';
import { writeCredentialAudit } from '../services/credentialService.js';
import type { AuditAction } from '@remotehub/shared';

export function credentialDenyAudit(attempted: string, action: AuditAction): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.on('finish', () => {
      if (res.statusCode !== 403 || !req.user) return;
      const projectId = typeof req.params['id'] === 'string' ? req.params['id'] : undefined;
      if (!projectId) return;
      const credentialId = typeof req.params['credentialId'] === 'string' ? req.params['credentialId'] : undefined;
      const userId = req.user.id;
      const ip = req.ip;
      const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
      void (async () => {
        try {
          const member = await prisma.projectMember.findUnique({
            where: { projectId_userId: { projectId, userId } },
            select: { role: true },
          });
          await writeCredentialAudit({
            userId,
            action,
            resourceId: credentialId ?? projectId, // create 无凭据 id——锚定项目
            result: 'failure',
            detail: { attempted, role: member?.role ?? 'non-member' },
            ip,
            userAgent: ua,
          });
        } catch {
          // 落行失败仅日志（writeCredentialAudit 内部已兜），不影响已发出的 403 响应
        }
      })();
    });
    next();
  };
}
