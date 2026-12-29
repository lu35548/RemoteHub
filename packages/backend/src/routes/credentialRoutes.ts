// packages/backend/src/routes/credentialRoutes.ts
// 凭据保管库路由（批次 A）。嵌套挂载 /api/v1/projects/:id/credentials（server.ts）——
// 复用 projectRoleMiddleware 现有 baseUrl includes('projects') → params.id 分支，零改动中间件。
// 审计**不挂** auditMiddleware：揭示/下载响应含机密或为二进制流，controller 程序化落行
// （先例 adminRoutes + spec §10 机密永不入 detail；触发点=端点成功口径）。
// B5（tasks 5.7 裁决）：揭示/写/下载七条路由挂 credentialDenyAudit——权限门 403 拒绝
// 程序化落 result='failure' 行（detail {attempted, role}，无机密）；列表/详情不挂。
import { Router, type Router as RouterType } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { projectRoleMiddleware } from '../middleware/projectRole.js';
import { credentialDenyAudit } from '../middleware/credentialDenyAudit.js';
import * as credentialController from '../controllers/credentialController.js';
import type { MemberRole } from '@remotehub/shared';

export const credentialRoutes: RouterType = Router({ mergeParams: true });

/**
 * @swagger
 * /api/v1/projects/{id}/credentials:
 *   get:
 *     summary: 项目凭据列表(viewer+,可按 connectionId 过滤附加凭据)
 *     tags: [Credentials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         description: 项目 ID
 *       - in: query
 *         name: connectionId
 *         schema: { type: string }
 *         description: 过滤该连接的附加凭据
 *     responses:
 *       200:
 *         description: 凭据列表(payload 密文不回传)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 */
credentialRoutes.get('/', authMiddleware, projectRoleMiddleware('viewer' as MemberRole), credentialController.listCredentials);
/**
 * @swagger
 * /api/v1/projects/{id}/credentials:
 *   post:
 *     summary: 创建凭据(editor+,payload 明文入参服务端整包加密)
 *     tags: [Credentials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *         description: 项目 ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [type, label, payload]
 *             properties:
 *               connectionId: { type: string, nullable: true, description: 挂靠连接(空=通用凭据) }
 *               type: { type: string, enum: [PASSWORD_PAIR, API_KEY, PRIVATE_KEY, SECURE_NOTE, CONNECTION_STRING, CLIENT_PACKAGE] }
 *               label: { type: string }
 *               username: { type: string, nullable: true }
 *               notes: { type: string, nullable: true }
 *               downloadUrl: { type: string, nullable: true }
 *               payload: { type: object, description: per-type 机密字段判别联合(明文,服务端整包 JSON 加密) }
 *     responses:
 *       201:
 *         description: 凭据已创建(payload 不回传)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       422:
 *         description: 校验失败(VAL_001)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
credentialRoutes.post('/', authMiddleware, credentialDenyAudit('create', 'CREDENTIAL_CREATE'), projectRoleMiddleware('editor' as MemberRole), credentialController.createCredential);
/**
 * @swagger
 * /api/v1/projects/{id}/credentials/{credentialId}:
 *   get:
 *     summary: 凭据详情(viewer+,payload 不回传)
 *     tags: [Credentials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: credentialId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: 凭据详情
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: 凭据不存在(CRED_002)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
credentialRoutes.get('/:credentialId', authMiddleware, projectRoleMiddleware('viewer' as MemberRole), credentialController.getCredential);
/**
 * @swagger
 * /api/v1/projects/{id}/credentials/{credentialId}:
 *   patch:
 *     summary: 更新凭据(editor+,含挂靠变更;payload 不传=保留原密文)
 *     tags: [Credentials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: credentialId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: 更新后的凭据
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: 凭据不存在(CRED_002)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       422:
 *         description: 校验失败(VAL_001)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
credentialRoutes.patch('/:credentialId', authMiddleware, credentialDenyAudit('update', 'CREDENTIAL_UPDATE'), projectRoleMiddleware('editor' as MemberRole), credentialController.updateCredential);
/**
 * @swagger
 * /api/v1/projects/{id}/credentials/{credentialId}:
 *   delete:
 *     summary: 删除凭据(editor+,文件级联删除)
 *     tags: [Credentials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: credentialId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: 已删除
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: 凭据不存在(CRED_002)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
credentialRoutes.delete('/:credentialId', authMiddleware, credentialDenyAudit('delete', 'CREDENTIAL_DELETE'), projectRoleMiddleware('editor' as MemberRole), credentialController.deleteCredential);
/**
 * @swagger
 * /api/v1/projects/{id}/credentials/{credentialId}/reveal:
 *   post:
 *     summary: 揭示凭据机密(editor+,凭据级一次全显;每次落 CREDENTIAL_REVEAL 审计)
 *     tags: [Credentials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: credentialId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: payload 判别联合(机密字段全显)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         description: 权限不足(viewer 不可揭示,AUTH_003)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: 凭据不存在(CRED_002)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
credentialRoutes.post('/:credentialId/reveal', authMiddleware, credentialDenyAudit('reveal', 'CREDENTIAL_REVEAL'), projectRoleMiddleware('editor' as MemberRole), credentialController.revealCredential);
/**
 * @swagger
 * /api/v1/projects/{id}/credentials/{credentialId}/files:
 *   post:
 *     summary: 上传凭据文件(editor+,base64 JSON;超限 422 VAL_001;落 CREDENTIAL_UPDATE 审计)
 *     description: 专属大 body parser(服务端预挂于全局 parser 之前);上限读系统设置(默认 20MB,硬顶 100MB)。
 *     tags: [Credentials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: credentialId
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [filename, contentBase64]
 *             properties:
 *               filename: { type: string }
 *               contentBase64: { type: string, description: 文件内容 base64(超限判定以解码后字节数为准) }
 *     responses:
 *       201:
 *         description: 文件元数据(不含 blob)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: 凭据不存在(CRED_002)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       413:
 *         description: 请求体超过解析器上限(SYS_003)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       422:
 *         description: 超过单文件上限(VAL_001,details 携带上限文案)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
credentialRoutes.post('/:credentialId/files', authMiddleware, credentialDenyAudit('upload', 'CREDENTIAL_UPDATE'), projectRoleMiddleware('editor' as MemberRole), credentialController.uploadFile);
/**
 * @swagger
 * /api/v1/projects/{id}/credentials/{credentialId}/files/{fileId}:
 *   get:
 *     summary: 下载凭据文件(viewer+,全成员含 viewer;每次落 CREDENTIAL_FILE_DOWNLOAD 审计)
 *     tags: [Credentials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: credentialId
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: fileId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: 明文文件流(Content-Disposition 原文件名)
 *         content:
 *           application/octet-stream:
 *             schema: { type: string, format: binary }
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: 文件不存在(CRED_003)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
credentialRoutes.get('/:credentialId/files/:fileId', authMiddleware, credentialDenyAudit('download', 'CREDENTIAL_FILE_DOWNLOAD'), projectRoleMiddleware('viewer' as MemberRole), credentialController.downloadFile);
/**
 * @swagger
 * /api/v1/projects/{id}/credentials/{credentialId}/files/{fileId}:
 *   delete:
 *     summary: 删除凭据文件(editor+,= 凭据编辑;落 CREDENTIAL_UPDATE 审计含文件名摘要)
 *     tags: [Credentials]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: credentialId
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: fileId
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: 已删除
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         description: 文件不存在(CRED_003)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
credentialRoutes.delete('/:credentialId/files/:fileId', authMiddleware, credentialDenyAudit('deleteFile', 'CREDENTIAL_UPDATE'), projectRoleMiddleware('editor' as MemberRole), credentialController.deleteFile);
