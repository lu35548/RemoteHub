import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { API_BASE, api, getAccessToken, ensureRefreshed } from './client.js';
import { downloadBlob } from '../utils';
import type {
  CredentialDetail, CreateCredentialRequest, UpdateCredentialRequest, CredentialRevealResponse, CredentialFileMeta,
} from '@remotehub/shared';

// ─── 凭据保管库 API 层（add-credential-vault 批次 B）───
// 域类型一律消费 @remotehub/shared（批次 A 已落地：CredentialDetail/CredentialPayload 判别联合/
// Create/UpdateCredentialRequest/CredentialRevealResponse）；本文件只补前端专用形状与 hooks。
// 揭示响应 = payload 判别联合对象（机密字段一次全显，凭据级粒度，spec §10）。

export type {
  CredentialDetail, CredentialFileMeta, CredentialPayload, CreateCredentialRequest, UpdateCredentialRequest,
  CredentialRevealResponse, CredentialType,
} from '@remotehub/shared';

// ─── 查询 / mutations ───

/** 项目凭据列表（通用 + 附加全量，一源两用：凭据 tab 过滤通用 / 连接卡片 chip 按 connectionId 分派）。
 * 项目内凭据为管理数据量级（spec §6.1 UI 无分页控件），走 data 壳非分页数组（列表/详情同形 = shared CredentialDetail）。 */
export function useCredentials(projectId: string | null | undefined) {
  return useQuery({
    queryKey: ['credentials', projectId],
    queryFn: () => api.get<CredentialDetail[]>(`/credentials?projectId=${projectId}`),
    enabled: !!projectId,
  });
}

/** 揭示（spec §5 权限门 editor+；前端不做权限预判，403 由后端裁决） */
export function useRevealCredential() {
  return useMutation({
    mutationFn: (id: string) => api.post<CredentialRevealResponse>(`/credentials/${id}/reveal`),
  });
}

/** CRUD 成功后统一失效项目凭据缓存族（chip 行/凭据 tab 同源刷新） */
function invalidateCredentialCaches(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['credentials'] });
}

export function useCreateCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateCredentialRequest) => api.post<CredentialDetail>('/credentials', data),
    onSuccess: () => invalidateCredentialCaches(qc),
  });
}

export function useUpdateCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateCredentialRequest }) =>
      api.patch<CredentialDetail>(`/credentials/${id}`, data),
    onSuccess: () => invalidateCredentialCaches(qc),
  });
}

export function useDeleteCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/credentials/${id}`),
    onSuccess: () => invalidateCredentialCaches(qc),
  });
}

// ─── 文件管线（spec §7；multipart 真上传带进度，apiRequest 的 fetch 无进度事件故走 XHR）───

/** multipart 真上传（任务 3.4）：XHR upload.onprogress 真进度；失败 reject 后端错误形状（errMsg 可消费），
 * 超限 422 VAL_001 由调用方转 amber 引导（spec §7.1 前端预检 + 后端强制双层）。 */
export function uploadCredentialFile({ credentialId, file, onProgress, signal }: {
  credentialId: string;
  file: File;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<CredentialFileMeta> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/credentials/${credentialId}/files`);
    if (getAccessToken()) xhr.setRequestHeader('Authorization', `Bearer ${getAccessToken()}`);
    xhr.withCredentials = true;
    xhr.responseType = 'json';
    signal?.addEventListener('abort', () => xhr.abort());

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      const body = xhr.response as { data?: CredentialFileMeta; error?: { code?: string; message?: string } } | null;
      if (xhr.status >= 200 && xhr.status < 300 && body?.data) {
        resolve(body.data);
        return;
      }
      reject(body?.error ?? { code: `HTTP_${xhr.status}`, message: `上传失败（HTTP ${xhr.status}）` });
    };
    xhr.onerror = () => reject({ code: 'NETWORK', message: '网络异常，上传失败，请重试' });
    xhr.onabort = () => reject({ code: 'ABORTED', message: '上传已取消' });

    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}

/** 文件下载（全成员含 viewer，spec §5——每次成功下载落 CREDENTIAL_FILE_DOWNLOAD 审计）。
 * 手动 fetch + Bearer（JSON 通道不适用二进制流）；401 时 refresh 一次重试（对齐 client.ts 通道语义）。 */
export async function downloadCredentialFile(credentialId: string, file: Pick<CredentialFileMeta, 'id' | 'filename'>): Promise<void> {
  const fetchBlob = () => {
    const headers: Record<string, string> = {};
    if (getAccessToken()) headers['Authorization'] = `Bearer ${getAccessToken()}`;
    return fetch(`${API_BASE}/credentials/${credentialId}/files/${file.id}/download`, { headers, credentials: 'include' });
  };
  let res = await fetchBlob();
  if (res.status === 401) {
    const newToken = await ensureRefreshed();
    if (newToken) res = await fetchBlob();
  }
  if (!res.ok) {
    let message = `下载失败（HTTP ${res.status}）`;
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      if (err?.error?.message) message = err.error.message;
    } catch {
      // 非 JSON 错误体保持 HTTP 状态兜底文案
    }
    throw { code: `HTTP_${res.status}`, message };
  }
  downloadBlob(await res.blob(), file.filename);
}

/** 单文件删除（spec §7.3：编辑表单内移除 = 凭据更新；端点归属批次 A 裁量，联调对齐） */
export function useDeleteCredentialFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ credentialId, fileId }: { credentialId: string; fileId: string }) =>
      api.delete(`/credentials/${credentialId}/files/${fileId}`),
    onSuccess: () => invalidateCredentialCaches(qc),
  });
}
