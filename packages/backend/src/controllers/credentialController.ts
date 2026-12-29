// packages/backend/src/controllers/credentialController.ts
// 凭据保管库 handler。审计程序化落行（service.writeCredentialAudit）——揭示/下载响应含机密
// 或为二进制流，标准 auditMiddleware envelope 通道会把机密塞进 detail.after（spec §10 机密永不入审计）。
import type { Request, Response, NextFunction } from 'express';
import * as credentialService from '../services/credentialService.js';

/** 从请求取审计辅助信息（ip/UA） */
function auditCtx(req: Request) {
  return { ip: req.ip, userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined };
}

export async function listCredentials(req: Request, res: Response, next: NextFunction) {
  try {
    const projectId = req.params['id'];
    if (typeof projectId !== 'string') throw new Error('缺少 id');
    const connectionId = typeof req.query.connectionId === 'string' ? req.query.connectionId : undefined;
    const result = await credentialService.listCredentials(projectId, connectionId);
    res.json({ success: true, ...result });
  } catch (err) { next(err); }
}

export async function createCredential(req: Request, res: Response, next: NextFunction) {
  try {
    const projectId = req.params['id'];
    if (typeof projectId !== 'string') throw new Error('缺少 id');
    const { data, audit } = await credentialService.createCredential(req.user.id, {
      projectId,
      connectionId: req.body.connectionId ?? null,
      type: req.body.type,
      label: req.body.label,
      username: req.body.username ?? null,
      notes: req.body.notes ?? null,
      downloadUrl: req.body.downloadUrl ?? null,
      payload: req.body.payload,
    });
    await credentialService.writeCredentialAudit({
      userId: req.user.id, action: 'CREDENTIAL_CREATE', resourceId: data.id, detail: { ...audit }, ...auditCtx(req),
    });
    res.status(201).json({ success: true, data });
  } catch (err) { next(err); }
}

export async function getCredential(req: Request, res: Response, next: NextFunction) {
  try {
    const credentialId = req.params['credentialId'];
    const projectId = req.params['id'];
    if (typeof credentialId !== 'string' || typeof projectId !== 'string') throw new Error('缺少路径参数');
    const result = await credentialService.getCredential(credentialId, projectId);
    res.json({ success: true, ...result });
  } catch (err) { next(err); }
}

export async function updateCredential(req: Request, res: Response, next: NextFunction) {
  try {
    const credentialId = req.params['credentialId'];
    const projectId = req.params['id'];
    if (typeof credentialId !== 'string' || typeof projectId !== 'string') throw new Error('缺少路径参数');
    const body = req.body ?? {};
    const { data, before, after } = await credentialService.updateCredential(req.user.id, credentialId, {
      ...(body.connectionId !== undefined ? { connectionId: body.connectionId } : {}),
      ...(body.label !== undefined ? { label: body.label } : {}),
      ...(body.username !== undefined ? { username: body.username } : {}),
      ...(body.notes !== undefined ? { notes: body.notes } : {}),
      ...(body.downloadUrl !== undefined ? { downloadUrl: body.downloadUrl } : {}),
      ...(body.payload !== undefined ? { payload: body.payload } : {}),
    }, projectId);
    await credentialService.writeCredentialAudit({
      userId: req.user.id, action: 'CREDENTIAL_UPDATE', resourceId: credentialId,
      detail: { before, after }, ...auditCtx(req),
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
}

export async function deleteCredential(req: Request, res: Response, next: NextFunction) {
  try {
    const credentialId = req.params['credentialId'];
    const projectId = req.params['id'];
    if (typeof credentialId !== 'string' || typeof projectId !== 'string') throw new Error('缺少路径参数');
    const result = await credentialService.deleteCredential(credentialId, projectId);
    await credentialService.writeCredentialAudit({
      userId: req.user.id, action: 'CREDENTIAL_DELETE', resourceId: result.id, detail: { ...result.audit }, ...auditCtx(req),
    });
    res.json({ success: true, data: { id: result.id } });
  } catch (err) { next(err); }
}

/** 揭示：editor 门（路由层）。响应 data = payload 判别联合（机密字段一次全显）；
 * 落一条 CREDENTIAL_REVEAL（detail 只含元数据，机密永不入审计）。 */
export async function revealCredential(req: Request, res: Response, next: NextFunction) {
  try {
    const credentialId = req.params['credentialId'];
    const projectId = req.params['id'];
    if (typeof credentialId !== 'string' || typeof projectId !== 'string') throw new Error('缺少路径参数');
    // 审计 detail 需要元数据——先取详情（含挂靠）再揭示，两次读换取审计形状精确
    const detail = await credentialService.getCredential(credentialId, projectId);
    const payload = await credentialService.revealCredential(credentialId, projectId);
    await credentialService.writeCredentialAudit({
      userId: req.user.id, action: 'CREDENTIAL_REVEAL', resourceId: credentialId,
      detail: {
        type: detail.data.type, label: detail.data.label,
        projectId: detail.data.projectId, connectionId: detail.data.connectionId,
      }, ...auditCtx(req),
    });
    res.json({ success: true, data: payload });
  } catch (err) { next(err); }
}

export async function uploadFile(req: Request, res: Response, next: NextFunction) {
  try {
    const credentialId = req.params['credentialId'];
    const projectId = req.params['id'];
    if (typeof credentialId !== 'string' || typeof projectId !== 'string') throw new Error('缺少路径参数');
    const { filename, contentBase64 } = req.body ?? {};
    if (typeof contentBase64 !== 'string') {
      res.status(422).json({ success: false, error: { code: 'VAL_001', message: '输入验证失败', details: [{ field: 'contentBase64', message: '文件内容必须以 base64 字符串提供' }] } });
      return;
    }
    const content = Buffer.from(contentBase64, 'base64');
    const result = await credentialService.uploadCredentialFile(credentialId, filename, content, projectId);
    await credentialService.writeCredentialAudit({
      userId: req.user.id, action: 'CREDENTIAL_UPDATE', resourceId: credentialId,
      detail: { before: result.before, after: result.after, reason: `上传文件 ${result.file.filename}` }, ...auditCtx(req),
    });
    res.status(201).json({ success: true, data: result.file });
  } catch (err) { next(err); }
}

export async function downloadFile(req: Request, res: Response, next: NextFunction) {
  try {
    const fileId = req.params['fileId'];
    const credentialId = req.params['credentialId'];
    const projectId = req.params['id'];
    if (typeof fileId !== 'string' || typeof credentialId !== 'string' || typeof projectId !== 'string') throw new Error('缺少路径参数');
    const result = await credentialService.downloadCredentialFile(fileId, credentialId, projectId);
    // 文件名 RFC 5987 双写（connectionController.launchConnection .rdp 先例）
    const asciiFallback = /^[\x20-\x7E]+$/.test(result.filename)
      ? result.filename.replace(/["\\]/g, '_')
      : `file-${fileId}`;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(result.filename)}`,
    );
    await credentialService.writeCredentialAudit({
      userId: req.user.id, action: 'CREDENTIAL_FILE_DOWNLOAD', resourceId: fileId,
      // B4：detail 补 credentialId——审计行可回溯所属凭据（resourceId=fileId 文件级粒度维持）
      detail: { credentialId, filename: result.filename, size: result.size }, ...auditCtx(req),
    });
    res.send(result.blob);
  } catch (err) { next(err); }
}

export async function deleteFile(req: Request, res: Response, next: NextFunction) {
  try {
    const credentialId = req.params['credentialId'];
    const fileId = req.params['fileId'];
    const projectId = req.params['id'];
    if (typeof credentialId !== 'string' || typeof fileId !== 'string' || typeof projectId !== 'string') throw new Error('缺少路径参数');
    const result = await credentialService.deleteCredentialFile(credentialId, fileId, projectId);
    await credentialService.writeCredentialAudit({
      userId: req.user.id, action: 'CREDENTIAL_UPDATE', resourceId: credentialId,
      detail: { before: result.before, after: result.after, reason: `删除文件 ${result.removedFilename}` }, ...auditCtx(req),
    });
    res.json({ success: true, data: { id: result.id } });
  } catch (err) { next(err); }
}

// ─── settings admin 端点（spec §3.3：文件上限读写，非 admin 403 由路由 roleMiddleware 门）───

export async function getCredentialFileMax(req: Request, res: Response, next: NextFunction) {
  try {
    const maxMb = await credentialService.getCredentialFileMaxMb();
    res.json({ success: true, data: { maxMb } });
  } catch (err) { next(err); }
}

export async function setCredentialFileMax(req: Request, res: Response, next: NextFunction) {
  try {
    const { before, after } = await credentialService.setCredentialFileMaxMb(req.body?.maxMb);
    // settings 变更复用 SYSTEM_CONFIG_CHANGE（spec §10 尾注，不新增第六个凭据 action）
    await credentialService.writeCredentialAudit({
      userId: req.user.id, action: 'SYSTEM_CONFIG_CHANGE', resourceId: credentialService.CREDENTIAL_FILE_MAX_MB_KEY,
      detail: { key: credentialService.CREDENTIAL_FILE_MAX_MB_KEY, before, after }, ...auditCtx(req),
    });
    res.json({ success: true, data: { maxMb: after } });
  } catch (err) { next(err); }
}
