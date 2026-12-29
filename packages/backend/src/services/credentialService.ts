// packages/backend/src/services/credentialService.ts
// 凭据保管库（spec docs/specs/2026-12-28-credential-vault.md 批次 A）。
// 权限门在路由层（projectRoleMiddleware：列表/下载 viewer+、写/揭示 editor+、admin 直通），
// 本服务只管数据边界 + 校验。审计程序化落行在 controller 层（对齐 adminDataService.writeSystemAudit
// 先例）：揭示/下载响应体含机密或无 envelope，标准 auditMiddleware 通道会把机密塞进 detail.after。
import { prisma } from '../utils/prisma.js';
import type { Prisma } from '@prisma/client';
import { createAppError } from '../utils/appError.js';
import { encrypt, decrypt, encryptBuffer, decryptBuffer } from '../utils/encryption.js';
import { maskIp, redactDetail } from '../middleware/audit.js';
import { logger } from '../utils/logger.js';
import {
  validateCredentialLabel, validateCredentialUsername, validateCredentialDownloadUrl,
  validateCredentialType, validateCredentialPayload, validateNotes,
  CREDENTIAL_FILE_MAX_MB_DEFAULT, CREDENTIAL_FILE_MAX_MB_HARD_LIMIT,
} from '@remotehub/shared';
import type { CredentialPayload, CredentialDetail, AuditAction } from '@remotehub/shared';

type CredentialRow = Prisma.CredentialGetPayload<Record<string, never>>;
/** files include select 子集形状（不含 credentialId/blob——敏感大字段不进内存/审计/DTO） */
type FileLite = { id: string; filename: string; size: number; createdAt: Date };
/** 审计 files 摘要元素（仅文件名——内容/大小都不入审计，spec §10） */
type AuditFileLite = { filename: string };

// ─── 操作人 nickname join（connectionService.resolveUserRefs 同款）───

type UserRef = { id: string; nickname: string };
type UserRefMap = Map<string, UserRef>;

async function resolveUserRefs(ids: string[]): Promise<UserRefMap> {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  if (uniqueIds.length === 0) return new Map();
  const users = await prisma.user.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, nickname: true },
  });
  return new Map(users.map((u) => [u.id, { id: u.id, nickname: u.nickname }]));
}

function getUserRef(userMap: UserRefMap, id: string): UserRef {
  return userMap.get(id) ?? { id, nickname: '已删除用户' };
}

export const CREDENTIAL_FILE_MAX_MB_KEY = 'credential_file_max_mb';

// ─── 列表/详情 ───

/** 项目凭据列表（viewer+；不分页——内网工具项目级凭据量小，对齐 getConnectionStats 先例）。
 * connectionId 可选过滤（连接卡片 chip 场景）。 */
export async function listCredentials(projectId: string, connectionId?: string) {
  const rows = await prisma.credential.findMany({
    where: { projectId, ...(connectionId ? { connectionId } : {}) },
    orderBy: { updatedAt: 'desc' },
    include: filesInclude(),
  });
  const userMap = await resolveUserRefs(rows.flatMap((r) => [r.createdBy, r.updatedBy]));
  return { data: rows.map((r) => toCredentialDetail(r, userMap)) };
}

export async function getCredential(credentialId: string, projectId: string) {
  const row = await prisma.credential.findUnique({
    where: { id: credentialId },
    include: filesInclude(),
  });
  if (!row) throw createAppError('CRED_002');
  // B1 归属校验：resource.projectId ≠ URL 项目（权限锚点）→ 404 不泄露存在性（projectRole.ts:30-39
  // 连接域「资源 id 反查 projectId」先例的对偶——service 层数据边界）
  if (row.projectId !== projectId) throw createAppError('CRED_002');
  const userMap = await resolveUserRefs([row.createdBy, row.updatedBy]);
  return { data: toCredentialDetail(row, userMap) };
}

// ─── 创建/更新/删除 ───

export interface CredentialAuditSnapshot {
  type: string;
  label: string;
  projectId: string;
  connectionId: string | null;
  files?: AuditFileLite[];
}

/** 创建凭据（editor+）。返回 detail + 审计快照（controller 落 CREDENTIAL_CREATE）。 */
export async function createCredential(
  userId: string,
  data: {
    projectId: string;
    connectionId?: string | null;
    type: string;
    label: string;
    username?: string | null;
    notes?: string | null;
    downloadUrl?: string | null;
    payload: unknown;
  },
): Promise<{ data: CredentialDetail; audit: CredentialAuditSnapshot }> {
  // B2 归档写禁制（服务层 gate——tasks 5.6 裁决：路由层 gate 挂错会静默失效，服务层无挂载点问题；
  // 判定口径对齐 archivedWriteGate 先例：仅拦 status==='archived'，项目缺失不拦）
  await ensureProjectWritable(data.projectId);
  const errors: Array<{ field: string; message: string }> = [];
  const vType = validateCredentialType(data.type ?? '');
  if (!vType.valid) errors.push({ field: 'type', message: vType.message });
  const vLabel = validateCredentialLabel(data.label ?? '');
  if (!vLabel.valid) errors.push({ field: 'label', message: vLabel.message });
  const vUsername = validateCredentialUsername(data.username ?? null);
  if (!vUsername.valid) errors.push({ field: 'username', message: vUsername.message });
  const vNotes = validateNotes(data.notes ?? null);
  if (!vNotes.valid) errors.push({ field: 'notes', message: vNotes.message });
  const vUrl = validateCredentialDownloadUrl(data.downloadUrl ?? null);
  if (!vUrl.valid) errors.push({ field: 'downloadUrl', message: vUrl.message });
  const vPayload = validateCredentialPayload(data.payload);
  if (!vPayload.valid) errors.push({ field: 'payload', message: vPayload.message });
  if (errors.length > 0) throw createAppError('VAL_001', errors);

  // 挂靠校验：connectionId 提供时必须指向同项目连接（对齐 validateVpnDependency 同项目先例；
  // 不存在 CONN_002、跨项目 VAL_001）
  if (data.connectionId) {
    const conn = await prisma.connection.findUnique({ where: { id: data.connectionId } } as never);
    if (!conn) throw createAppError('CONN_002');
    if (conn.projectId !== data.projectId) {
      throw createAppError('VAL_001', [{ field: 'connectionId', message: '挂靠的连接不在同一项目' }]);
    }
  }

  const labelWarning = await checkLabelDup(data.projectId, data.connectionId ?? null, data.label.trim(), null);
  const payloadJson = JSON.stringify(data.payload);

  const row = await prisma.credential.create({
    data: {
      projectId: data.projectId,
      connectionId: data.connectionId ?? null,
      type: data.type,
      label: data.label.trim(),
      username: data.username ?? null,
      notes: data.notes ?? null,
      downloadUrl: data.downloadUrl ?? null,
      payload: encrypt(payloadJson),
      createdBy: userId,
      updatedBy: userId,
    },
    include: filesInclude(),
  });
  const userMap = await resolveUserRefs([row.createdBy, row.updatedBy]);
  return { data: withWarning(toCredentialDetail(row, userMap), labelWarning), audit: toAuditSnapshot(row) };
}

/** 更新凭据（editor+）。projectId 不可改（spec §5 挂靠变更仅项目内）；connectionId 变更 = 挂靠变更。
 * payload 不传 = 保留原密文。返回 detail + before/after 审计快照（controller 落 CREDENTIAL_UPDATE）。 */
export async function updateCredential(
  userId: string,
  credentialId: string,
  data: {
    connectionId?: string | null;
    label?: string;
    username?: string | null;
    notes?: string | null;
    downloadUrl?: string | null;
    payload?: unknown;
  },
  projectId: string,
): Promise<{ data: CredentialDetail; before: CredentialAuditSnapshot; after: CredentialAuditSnapshot; labelWarning?: string }> {
  const current = await prisma.credential.findUnique({
    where: { id: credentialId },
    include: filesInclude(),
  });
  if (!current) throw createAppError('CRED_002');
  if (current.projectId !== projectId) throw createAppError('CRED_002');
  // B2 归档写禁制（先 404 存在性/归属，后 409 状态——同 archivedWriteGate「先权限后状态」语义）
  await ensureProjectWritable(current.projectId);

  const errors: Array<{ field: string; message: string }> = [];
  if (data.label !== undefined) {
    const v = validateCredentialLabel(data.label);
    if (!v.valid) errors.push({ field: 'label', message: v.message });
  }
  if (data.username !== undefined) {
    const v = validateCredentialUsername(data.username);
    if (!v.valid) errors.push({ field: 'username', message: v.message });
  }
  if (data.notes !== undefined) {
    const v = validateNotes(data.notes);
    if (!v.valid) errors.push({ field: 'notes', message: v.message });
  }
  if (data.downloadUrl !== undefined) {
    const v = validateCredentialDownloadUrl(data.downloadUrl);
    if (!v.valid) errors.push({ field: 'downloadUrl', message: v.message });
  }
  if (data.payload !== undefined) {
    const v = validateCredentialPayload(data.payload);
    if (!v.valid) errors.push({ field: 'payload', message: v.message });
    // 双保险（审查 B 加项）：payload 判别 type 必须与凭据列 type 一致——UpdateCredentialRequest
    // 契约无 type 字段（前端编辑态禁改类型），防未来其他调用方造出列 type=A、payload type=B
    // 的脏数据（该状态下揭示结果与前端分派永不匹配）。type 缺失由 validateCredentialPayload 拒绝。
    const payloadType = (data.payload as { type?: unknown } | null | undefined)?.type;
    if (typeof payloadType === 'string' && payloadType !== current.type) {
      errors.push({ field: 'payload', message: 'payload 类型与凭据类型不一致' });
    }
  }
  if (errors.length > 0) throw createAppError('VAL_001', errors);

  // 挂靠变更校验（合并视图：显式传 connectionId 时才校验目标）
  if (data.connectionId !== undefined && data.connectionId) {
    const conn = await prisma.connection.findUnique({ where: { id: data.connectionId } } as never);
    if (!conn) throw createAppError('CONN_002');
    if (conn.projectId !== current.projectId) {
      throw createAppError('VAL_001', [{ field: 'connectionId', message: '挂靠的连接不在同一项目' }]);
    }
  }

  // label 软查重：label 变更时按目标挂靠查；label 未变但挂靠变更时按新挂靠查
  const targetConnectionId = data.connectionId !== undefined ? (data.connectionId || null) : current.connectionId;
  const effectiveLabel = data.label !== undefined ? data.label.trim() : current.label.trim();
  const labelWarning = await checkLabelDup(current.projectId, targetConnectionId, effectiveLabel, credentialId);

  const updateData: Prisma.CredentialUncheckedUpdateInput = { updatedBy: userId };
  if (data.label !== undefined) updateData.label = data.label.trim();
  if (data.username !== undefined) updateData.username = data.username;
  if (data.notes !== undefined) updateData.notes = data.notes;
  if (data.downloadUrl !== undefined) updateData.downloadUrl = data.downloadUrl;
  if (data.connectionId !== undefined) updateData.connectionId = data.connectionId || null;
  if (data.payload !== undefined) updateData.payload = encrypt(JSON.stringify(data.payload));

  const row = await prisma.credential.update({
    where: { id: credentialId },
    data: updateData,
    include: filesInclude(),
  });
  const userMap = await resolveUserRefs([row.createdBy, row.updatedBy]);
  return {
    data: withWarning(toCredentialDetail(row, userMap), labelWarning),
    before: toAuditSnapshot(current),
    after: toAuditSnapshot(row),
    ...(labelWarning ? { labelWarning } : {}),
  };
}

// ─── 删除/揭示 ───

/** 手动删除凭据（文件 FK cascade）。返回删除前快照（controller 落 CREDENTIAL_DELETE——
 * 级联删除不落本行，见 spec §8）。 */
export async function deleteCredential(credentialId: string, projectId: string): Promise<{ id: string; audit: CredentialAuditSnapshot }> {
  const row = await prisma.credential.findUnique({ where: { id: credentialId } });
  if (!row) throw createAppError('CRED_002');
  if (row.projectId !== projectId) throw createAppError('CRED_002');
  await ensureProjectWritable(row.projectId);
  await prisma.credential.delete({ where: { id: credentialId } });
  return { id: credentialId, audit: toAuditSnapshot(row) };
}

/** 揭示（凭据级一次揭示全部机密字段，spec §6.3）：decrypt + JSON.parse。
 * 归档项目揭示不禁（B2：归档=读可写禁）。库内密文损坏/非法 JSON 属服务端数据问题 → SYS_001。 */
export async function revealCredential(credentialId: string, projectId: string): Promise<CredentialPayload> {
  const row = await prisma.credential.findUnique({ where: { id: credentialId } });
  if (!row) throw createAppError('CRED_002');
  if (row.projectId !== projectId) throw createAppError('CRED_002');
  try {
    const parsed: unknown = JSON.parse(decrypt(row.payload));
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('payload 非对象');
    return parsed as CredentialPayload;
  } catch {
    throw createAppError('SYS_001');
  }
}

// ─── 文件上限设置（spec §3.3）───

/** 上传上限（MB）：缺行默认 20，硬顶 100 防御性钳制（spec §3.3 双重校验——防绕过设置端的写入口）。
 * B6：库值非数字（parseInt NaN 穿透）守卫回默认。 */
export async function getCredentialFileMaxMb(): Promise<number> {
  const row = await prisma.systemSetting.findUnique({ where: { key: CREDENTIAL_FILE_MAX_MB_KEY } });
  const v = row ? parseInt(row.value, 10) : CREDENTIAL_FILE_MAX_MB_DEFAULT;
  return Number.isFinite(v)
    ? Math.min(Math.max(1, v), CREDENTIAL_FILE_MAX_MB_HARD_LIMIT)
    : CREDENTIAL_FILE_MAX_MB_DEFAULT;
}

/** admin 设置文件上限：范围 1–100，越顶 422 VAL_001（admin 也不可越）。
 * 返回 before/after 供 controller 落 SYSTEM_CONFIG_CHANGE（detail { key, before, after }）。 */
export async function setCredentialFileMaxMb(value: unknown): Promise<{ before: number; after: number }> {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > CREDENTIAL_FILE_MAX_MB_HARD_LIMIT) {
    throw createAppError('VAL_001', [{
      field: 'maxMb',
      message: `文件上限必须是 1–${CREDENTIAL_FILE_MAX_MB_HARD_LIMIT} 的整数（MB）`,
    }]);
  }
  const before = await getCredentialFileMaxMb();
  await prisma.systemSetting.upsert({
    where: { key: CREDENTIAL_FILE_MAX_MB_KEY },
    update: { value: String(value) },
    create: { key: CREDENTIAL_FILE_MAX_MB_KEY, value: String(value) },
  });
  return { before, after: value };
}

// ─── 文件管线（spec §7）───

/** 上传文件（editor+）：超限判定以加密前明文字节数为准（spec §7.1）。
 * 返回文件元数据 + before/after files 摘要（controller 落 CREDENTIAL_UPDATE，detail 含文件名摘要）。 */
export async function uploadCredentialFile(
  credentialId: string,
  filename: string,
  content: Buffer,
  projectId: string,
): Promise<{ file: CredentialFileMetaShape; before: CredentialAuditSnapshot; after: CredentialAuditSnapshot }> {
  const credential = await prisma.credential.findUnique({
    where: { id: credentialId },
    include: filesInclude(),
  });
  if (!credential) throw createAppError('CRED_002');
  if (credential.projectId !== projectId) throw createAppError('CRED_002');
  await ensureProjectWritable(credential.projectId);

  const name = (filename ?? '').trim();
  if (!name) throw createAppError('VAL_001', [{ field: 'filename', message: '文件名不能为空' }]);

  const maxMb = await getCredentialFileMaxMb();
  if (content.length > maxMb * 1024 * 1024) {
    throw createAppError('VAL_001', [{ field: 'file', message: `超过单文件上限 ${maxMb} MB` }]);
  }

  const file = await prisma.credentialFile.create({
    data: {
      credentialId,
      filename: name,
      size: content.length,
      blob: encryptBuffer(content) as unknown as Uint8Array<ArrayBuffer>,
    },
  });

  return {
    file: toFileMeta(file),
    before: toAuditSnapshot(credential),
    after: toAuditSnapshotWithFiles(credential, [...filesOf(credential), { filename: name }]),
  };
}

type CredentialFileMetaShape = { id: string; filename: string; size: number; createdAt: string };

/** 删除文件（editor+）= 凭据编辑（CREDENTIAL_UPDATE，detail 含文件名摘要）。
 * B1：join credential 反查 projectId 归属校验；B2：归档 gate；B3：重读带 files include 修审计快照。 */
export async function deleteCredentialFile(
  credentialId: string,
  fileId: string,
  projectId: string,
): Promise<{ id: string; removedFilename: string; before: CredentialAuditSnapshot; after: CredentialAuditSnapshot }> {
  const file = await prisma.credentialFile.findUnique({
    where: { id: fileId },
    include: { credential: { select: { projectId: true } } },
  });
  // 文件 404 语义不泄露存在性/归属（不存在 / 不属于该凭据路径 / 跨项目 三态同码）
  if (!file || file.credentialId !== credentialId || file.credential.projectId !== projectId) throw createAppError('CRED_003');
  await ensureProjectWritable(file.credential.projectId);
  await prisma.credentialFile.delete({ where: { id: fileId } });
  // B3：重读凭据带 files include——before 才含全部现存文件、after 才是真实剩余列表
  const credential = await prisma.credential.findUnique({ where: { id: credentialId }, include: filesInclude() });
  if (!credential) throw createAppError('CRED_002');
  const remaining = (credential.files ?? []).filter((f) => f.id !== fileId).map((f) => ({ filename: f.filename }));
  return {
    id: fileId,
    removedFilename: file.filename,
    before: toAuditSnapshotWithFiles(credential, [...filesOf(credential), { filename: file.filename }]),
    after: toAuditSnapshotWithFiles(credential, remaining),
  };
}

/** 下载：服务端 decryptBuffer 输出明文流（viewer+；审计在 controller——CREDENTIAL_FILE_DOWNLOAD）。
 * B1：join credential 三重校验（存在 / 属于该凭据路径 / 项目归属）——同码 404 不泄露存在性。 */
export async function downloadCredentialFile(
  fileId: string,
  credentialId: string,
  projectId: string,
): Promise<{ filename: string; size: number; blob: Buffer }> {
  const file = await prisma.credentialFile.findUnique({
    where: { id: fileId },
    include: { credential: { select: { projectId: true } } },
  });
  if (!file || file.credentialId !== credentialId || file.credential.projectId !== projectId) throw createAppError('CRED_003');
  return { filename: file.filename, size: file.size, blob: decryptBuffer(file.blob) };
}

// ─── 级联计数（批次 C 接线消费：CONNECTION_DELETE/PROJECT_DELETE detail.credentialCount 与 #97 确认框同源）───

export async function countCredentialsByProject(projectId: string): Promise<number> {
  return prisma.credential.count({ where: { projectId } });
}

export async function countCredentialsByConnection(connectionId: string): Promise<number> {
  return prisma.credential.count({ where: { connectionId } });
}

// ─── 审计（程序化落行，不挂 auditMiddleware——机密不入 detail，先例 adminDataService.writeSystemAudit）───

/** 形状对齐 auditMiddleware.writeAuditLog（ip 掩码 / detail JSON / userAgent 截断 / redactDetail 脱敏），
 * await 落行后再响应（失败仅日志，不传播）。spec §10 触发点口径 = 端点成功，每次一条。
 * result='failure'（B5/tasks 5.7）：权限门拒绝点落行——揭示/写/下载的未遂操作留痕（detail 最小形状
 * { attempted, role }，天然无机密；成功路径程序化落行维持不变）。 */
export async function writeCredentialAudit(params: {
  userId: string;
  action: AuditAction; // 五个 CREDENTIAL_* + SYSTEM_CONFIG_CHANGE（settings 复用，spec §10 尾注）
  resourceId: string;
  detail: Record<string, unknown>;
  result?: 'success' | 'failure'; // 缺省 success（现有调用点零改动）
  ip?: string;
  userAgent?: string;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId,
        action: params.action,
        resource: 'credential',
        resourceId: params.resourceId,
        result: params.result ?? 'success',
        detail: JSON.stringify(redactDetail(params.detail)),
        ip: maskIp(params.ip) ?? null,
        userAgent: params.userAgent?.slice(0, 500) ?? null,
      },
    });
  } catch (err) {
    logger.error('凭据审计落库失败（不传播，主请求不受影响）', {
      action: params.action,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// ─── Private helpers ───

/** B2 归档写禁制（tasks 5.6 裁决：服务层 gate）：项目 status==='archived' → 409 CRED_004。
 * 判定口径对齐 archivedWriteGate 先例：仅拦 archived（「一律冻结」语义），项目缺失不拦
 * （存在性由既有 404 语义负责）；先 404 归属后 409 状态——无权者不泄露归档状态。 */
async function ensureProjectWritable(projectId: string): Promise<void> {
  const p = await prisma.project.findUnique({ where: { id: projectId }, select: { status: true } });
  if (p?.status === 'archived') throw createAppError('CRED_004');
}

/** label 同挂靠软查重（spec §3.5：应用层警告，无 DB 唯一索引——SQLite NULL 不参与 @@unique）。
 * excludeId 用于 update 排除自身。返回警告文案或 null。 */
async function checkLabelDup(projectId: string, connectionId: string | null, label: string, excludeId: string | null): Promise<string | null> {
  const dup = await prisma.credential.findFirst({
    where: { projectId, connectionId: connectionId ?? null, label, ...(excludeId ? { id: { not: excludeId } } : {}) },
  });
  if (!dup) return null;
  return `同挂靠下已存在同名凭据「${dup.label}」`;
}

function filesInclude() {
  // select 子集 = FileLite 形状（不含 credentialId/blob——大字段不进审计/DTO/内存）
  return { files: { select: { id: true, filename: true, size: true, createdAt: true } } };
}

function filesOf(row: CredentialRow & { files?: FileLite[] }): AuditFileLite[] {
  return (row.files ?? []).map((f) => ({ filename: f.filename }));
}

/** 审计快照：**机密/payload 内容永不入审计**（spec §10）——只取明文元数据子集 */
function toAuditSnapshot(row: CredentialRow & { files?: FileLite[] }): CredentialAuditSnapshot {
  const snap: CredentialAuditSnapshot = {
    type: row.type,
    label: row.label,
    projectId: row.projectId,
    connectionId: row.connectionId,
  };
  if (row.files) snap.files = filesOf(row);
  return snap;
}

/** files 覆盖版快照（上传/删除文件的 before/after 摘要） */
function toAuditSnapshotWithFiles(row: CredentialRow & { files?: FileLite[] }, files: AuditFileLite[]): CredentialAuditSnapshot {
  return { ...toAuditSnapshot(row), files };
}

function withWarning(detail: CredentialDetail, warning: string | null): CredentialDetail {
  return warning ? { ...detail, labelWarning: warning } : detail;
}

function toFileMeta(f: FileLite): { id: string; filename: string; size: number; createdAt: string } {
  return { id: f.id, filename: f.filename, size: f.size, createdAt: f.createdAt.toISOString() };
}

/** DB 行 → shared CredentialDetail DTO（payload 密文不回传，机密走揭示端点） */
function toCredentialDetail(
  row: CredentialRow & { files?: Array<{ id: string; filename: string; size: number; createdAt: Date }> },
  userMap: UserRefMap,
): CredentialDetail {
  return {
    id: row.id,
    projectId: row.projectId,
    connectionId: row.connectionId,
    type: row.type as CredentialDetail['type'],
    label: row.label,
    username: row.username,
    notes: row.notes,
    downloadUrl: row.downloadUrl,
    files: (row.files ?? []).map(toFileMeta),
    createdBy: getUserRef(userMap, row.createdBy),
    updatedBy: getUserRef(userMap, row.updatedBy),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
