import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { API_BASE, api, getAccessToken, ensureRefreshed } from './client.js';
import { downloadBlob } from '../utils';
import type {
  CredentialDetail, CreateCredentialRequest, UpdateCredentialRequest, CredentialRevealResponse, CredentialFileMeta,
} from '@remotehub/shared';

// ─── 凭据保管库 API 层（add-credential-vault 批次 B）───
// 域类型一律消费 @remotehub/shared（CredentialDetail/CredentialPayload 判别联合/
// Create·UpdateCredentialRequest/CredentialRevealResponse）；本文件只补前端专用形状与 hooks。
// 端点契约 = 批次 A 工作树实现（credentialRoutes.ts）：嵌套挂载 /projects/:id/credentials（mergeParams）；
// 上传走专属 140mb parser（server.ts:59）收 base64 JSON {filename, contentBase64}（100MB 硬顶 →
// base64 ≈133MB < 140mb，膨胀余量已核）；下载 = GET files/:fileId（无 /download 后缀）。

export type {
  CredentialDetail, CredentialFileMeta, CredentialPayload, CreateCredentialRequest, UpdateCredentialRequest,
  CredentialRevealResponse, CredentialType,
} from '@remotehub/shared';

/** 嵌套凭据路径单一真相源（列表/详情/揭示/文件管线共用前缀） */
const credentialsPath = (projectId: string, credentialId?: string, suffix = '') =>
  `/projects/${projectId}/credentials${credentialId ? `/${credentialId}` : ''}${suffix}`;

// ─── 查询 / mutations（审查 B1：全部嵌套路径；变量参数携 projectId）───

/** 项目凭据列表（通用 + 附加全量，一源两用：凭据 tab 过滤通用 / 连接卡片 chip 按 connectionId 分派）。
 * data 壳非分页数组（列表/详情同形 = shared CredentialDetail）；可选 connectionId 过滤。 */
export function useCredentials(projectId: string | null | undefined) {
  return useQuery({
    queryKey: ['credentials', projectId],
    queryFn: () => api.get<CredentialDetail[]>(credentialsPath(projectId!)),
    enabled: !!projectId,
  });
}

/** 揭示（spec §5 权限门 editor+；前端不做权限预判，403 由后端裁决） */
export function useRevealCredential() {
  return useMutation({
    mutationFn: ({ projectId, credentialId }: { projectId: string; credentialId: string }) =>
      api.post<CredentialRevealResponse>(credentialsPath(projectId, credentialId, '/reveal')),
  });
}

/** CRUD 成功后统一失效项目凭据缓存族（chip 行/凭据 tab 同源刷新） */
function invalidateCredentialCaches(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['credentials'] });
}

export function useCreateCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateCredentialRequest) => api.post<CredentialDetail>(credentialsPath(data.projectId), data),
    onSuccess: () => invalidateCredentialCaches(qc),
  });
}

export function useUpdateCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, credentialId, data }: { projectId: string; credentialId: string; data: UpdateCredentialRequest }) =>
      api.patch<CredentialDetail>(credentialsPath(projectId, credentialId), data),
    onSuccess: () => invalidateCredentialCaches(qc),
  });
}

export function useDeleteCredential() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, credentialId }: { projectId: string; credentialId: string }) =>
      api.delete(credentialsPath(projectId, credentialId)),
    onSuccess: () => invalidateCredentialCaches(qc),
  });
}

// ─── 文件管线（spec §7；base64 JSON 通道，XHR onprogress 真进度）───

/** File → base64（剥 dataURL 前缀；100MB 硬顶 → ≈133MB base64 < 140mb parser 上限） */
function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject({ code: 'READ', message: '文件读取失败，请重试' });
    reader.readAsDataURL(file);
  });
}

/** 真上传（任务 3.4 + 审查 B1/M2/M3）：base64 JSON {filename, contentBase64} 走后端专属 140mb parser；
 * XHR upload.onprogress 真进度（反映 base64 body 字节）；失败 reject 后端错误形状（errMsg 可消费），
 * 超限 422 VAL_001 由调用方转 amber 引导（spec §7.1 前端预检 + 后端强制双层）；401 refresh 一次重试
 * （与下载对称，审查 M2）；无 abort 通道（组件卸载不中断上传，审查 M3 移除死代码 signal）。 */
export function uploadCredentialFile({ projectId, credentialId, file, onProgress }: {
  projectId: string;
  credentialId: string;
  file: File;
  onProgress?: (pct: number) => void;
}): Promise<CredentialFileMeta> {
  return readFileAsBase64(file).then((contentBase64) => new Promise((resolve, reject) => {
    const attempt = (retried: boolean) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}${credentialsPath(projectId, credentialId, '/files')}`);
      if (getAccessToken()) xhr.setRequestHeader('Authorization', `Bearer ${getAccessToken()}`);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.withCredentials = true;
      xhr.responseType = 'json';

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        // 401 → refresh 一次重试（对齐 client.ts/apiRequest 与下载通道语义，审查 M2）
        if (xhr.status === 401 && !retried) {
          void ensureRefreshed().then((newToken) => {
            if (newToken) attempt(true);
            else reject({ code: 'HTTP_401', message: '登录状态过期，请重新登录' });
          });
          return;
        }
        const body = xhr.response as { data?: CredentialFileMeta; error?: { code?: string; message?: string } } | null;
        if (xhr.status >= 200 && xhr.status < 300 && body?.data) {
          resolve(body.data);
          return;
        }
        reject(body?.error ?? { code: `HTTP_${xhr.status}`, message: `上传失败（HTTP ${xhr.status}）` });
      };
      xhr.onerror = () => reject({ code: 'NETWORK', message: '网络异常，上传失败，请重试' });
      xhr.onabort = () => reject({ code: 'ABORTED', message: '上传已取消' });

      xhr.send(JSON.stringify({ filename: file.name, contentBase64 }));
    };
    attempt(false);
  }));
}

/** 文件下载（全成员含 viewer，spec §5——每次成功下载落 CREDENTIAL_FILE_DOWNLOAD 审计）。
 * 手动 fetch + Bearer（JSON 通道不适用二进制流）；401 时 refresh 一次重试（对齐 client.ts 通道语义）。 */
export async function downloadCredentialFile(projectId: string, credentialId: string, file: Pick<CredentialFileMeta, 'id' | 'filename'>): Promise<void> {
  const fetchBlob = () => {
    const headers: Record<string, string> = {};
    if (getAccessToken()) headers['Authorization'] = `Bearer ${getAccessToken()}`;
    return fetch(`${API_BASE}${credentialsPath(projectId, credentialId, `/files/${file.id}`)}`, { headers, credentials: 'include' });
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

/** 单文件删除（spec §7.3：编辑表单内移除 = 凭据更新） */
export function useDeleteCredentialFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ projectId, credentialId, fileId }: { projectId: string; credentialId: string; fileId: string }) =>
      api.delete(credentialsPath(projectId, credentialId, `/files/${fileId}`)),
    onSuccess: () => invalidateCredentialCaches(qc),
  });
}
