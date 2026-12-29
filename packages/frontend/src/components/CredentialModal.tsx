import React, { useRef, useState } from 'react';
import { Trash2, Pencil, Eye, EyeOff, Lock, Upload, Download, FileWarning, Loader2, X } from 'lucide-react';
import type { ConnectionListItem } from '@remotehub/shared';
import type { CredentialDetail, CreateCredentialRequest, UpdateCredentialRequest, CredentialPayload, CredentialFileMeta } from '../api/credentialQueries';
import { useRevealCredential, useDeleteCredential, useDeleteCredentialFile, uploadCredentialFile, downloadCredentialFile } from '../api/credentialQueries';
import { Modal, useUI } from './UIComponents';
import { CREDENTIAL_TYPE_META } from '@remotehub/shared';
import { CREDENTIAL_TYPE_ICONS } from '../constants';
import { errMsg, formatSize } from '../utils';

// ─── 凭据 Modal（add-credential-vault 批次 B，任务 3.3/3.4）───
// 交互基准 = prototypes/credential-ui.html（实机拍板：chip→二级 Modal / 揭示 confirm 弹框含审计提示 /
// 凭据级一次揭示 + toast / 超限 amber 引导 downloadUrl / viewer lock）。样式自拟对齐现有 Modal 风格。
// 域类型消费 shared（CredentialPayload 判别联合带 type 判别字段，批次 A 契约）。

interface CredentialModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 新建挂靠的项目（编辑时不可变：spec §5 跨项目移动 v1 不做） */
  projectId: string;
  /** 项目内连接（挂靠下拉选项：通用 ↔ 附加变更通道，spec §5） */
  connections: ConnectionListItem[];
  /** null = 新建（新建态文件区不可用：文件端点需 credentialId，保存后再编辑上传） */
  editing: CredentialDetail | null;
  /** editor+ 视角（揭示/写操作同门，spec §5；viewer=false → 机密区 lock 提示、无写入口） */
  canEdit: boolean;
  /** 新建传 CreateCredentialRequest（payload 必填）、编辑传 UpdateCredentialRequest（payload 可选 = 保持原值）；
   * 形状由 isNew 分支保证，App 层按 editingId 分派 mutation */
  onSave: (data: CreateCredentialRequest | UpdateCredentialRequest, editingId?: string) => Promise<CredentialDetail>;
  /** 本地预检上限（MB）：App 持有 settings 值时传入；undefined = 不预检，超限靠后端 422 VAL_001 兜底转 amber */
  fileLimitMb?: number;
}

/** 编辑态表单：通用字段（类型无关，切换类型保留）+ per-type 机密字段（切换类型整体重置——spec §3.4 切换不留旧值） */
interface CredentialFormState {
  type: CredentialDetail['type'];
  label: string;
  connectionId: string; // '' = 项目通用
  username: string;
  notes: string;
  downloadUrl: string;
  // per-type 机密字段（仅当前类型对应字段参与提交；切类型重置为空串）
  secretPassword: string;
  secretKey: string;
  secretPem: string;
  secretPassphrase: string;
  secretContent: string;
  secretConnectionString: string;
}

const SECRET_FIELD_KEYS = ['secretPassword', 'secretKey', 'secretPem', 'secretPassphrase', 'secretContent', 'secretConnectionString'] as const;

const emptyForm = (): CredentialFormState => ({
  type: 'PASSWORD_PAIR',
  label: '',
  connectionId: '',
  username: '',
  notes: '',
  downloadUrl: '',
  secretPassword: '',
  secretKey: '',
  secretPem: '',
  secretPassphrase: '',
  secretContent: '',
  secretConnectionString: '',
});

const formFromDetail = (c: CredentialDetail): CredentialFormState => ({
  type: c.type,
  label: c.label,
  connectionId: c.connectionId ?? '',
  username: c.username ?? '',
  notes: c.notes ?? '',
  downloadUrl: c.downloadUrl ?? '',
  // 机密字段不回填（payload 密文不回传、无明文可回填——对齐 ConnectionModal 密码留空保持先例）
  secretPassword: '',
  secretKey: '',
  secretPem: '',
  secretPassphrase: '',
  secretContent: '',
  secretConnectionString: '',
});

/** per-type 机密字段 → shared payload 判别联合（含 type 判别字段；编辑时全空 = null = 不提交保持原值） */
const buildPayload = (f: CredentialFormState): CredentialPayload | null => {
  switch (f.type) {
    case 'PASSWORD_PAIR':
      return f.secretPassword ? { type: 'PASSWORD_PAIR', password: f.secretPassword } : null;
    case 'API_KEY':
      return f.secretKey ? { type: 'API_KEY', key: f.secretKey } : null;
    case 'PRIVATE_KEY':
      if (!f.secretPem) return null;
      return f.secretPassphrase
        ? { type: 'PRIVATE_KEY', pem: f.secretPem, passphrase: f.secretPassphrase }
        : { type: 'PRIVATE_KEY', pem: f.secretPem };
    case 'SECURE_NOTE':
      return f.secretContent ? { type: 'SECURE_NOTE', content: f.secretContent } : null;
    case 'CONNECTION_STRING':
      return f.secretConnectionString ? { type: 'CONNECTION_STRING', connectionString: f.secretConnectionString } : null;
    case 'CLIENT_PACKAGE':
      return f.secretPassword ? { type: 'CLIENT_PACKAGE', password: f.secretPassword } : null;
  }
};

const CredentialModal: React.FC<CredentialModalProps> = ({
  isOpen, onClose, projectId, connections, editing, canEdit, onSave, fileLimitMb,
}) => {
  const { toast, confirm } = useUI();
  const revealMutation = useRevealCredential();
  const deleteMutation = useDeleteCredential();
  const deleteFileMutation = useDeleteCredentialFile();

  const isNew = editing === null;
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [form, setForm] = useState<CredentialFormState>(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  // 揭示态：已取回的 payload。「隐藏」仅遮罩不撤销审计；再次点「揭示」= 新一次揭示动作
  // （重新走确认弹框 + 调端点，落新一条审计——对齐原型交互与 spec「每次揭示一条审计行」口径）
  const [revealedPayload, setRevealedPayload] = useState<CredentialPayload | null>(null);
  // 文件区（编辑态镜像，上传/移除即时生效——文件端点直连后端，不走保存按钮）
  const [files, setFiles] = useState<CredentialFileMeta[]>([]);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  // 超限 amber 态：拦截提示 + 引导聚焦 downloadUrl（AC15；本地预检 fileLimitMb 或后端 422 兜底触发）
  const [overLimit, setOverLimit] = useState<{ filename: string; sizeText: string; message: string } | null>(null);
  const downloadUrlRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 打开态初始化（render 期比较 prev 模式——react-hooks v7 禁 effect 内同步 setState，App M2 同款先例）：
  // 新建 → 编辑空表单；编辑 → 从 detail 回填（机密字段不回填）。
  // viewer+新建 = 无效态防线（上游入口已挡）：保持 view 模式渲染 lock 提示，不出可提交表单
  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(null);
  const openKey = isOpen ? `${editing?.id ?? 'new'}:${canEdit ? 'e' : 'v'}` : null;
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey);
    if (openKey) {
      setMode(isNew && canEdit ? 'edit' : 'view');
      setForm(isNew ? emptyForm() : formFromDetail(editing));
      setRevealedPayload(null);
      setFiles(editing?.files ?? []);
      setUploadPct(null);
      setOverLimit(null);
    }
  }

  /** 切换类型：重排字段区 + per-type 已填值整体清空（通用字段 label/挂靠保留——对齐原型实机行为） */
  const handleTypeChange = (next: CredentialFormState['type']) => {
    if (next === form.type) return;
    setForm((f) => {
      const cleared = { ...f, type: next };
      for (const k of SECRET_FIELD_KEYS) cleared[k] = '';
      return cleared;
    });
    setOverLimit(null);
  };

  const setField = (key: keyof CredentialFormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const value = e.target.value;
      setForm((f) => ({ ...f, [key]: value }));
    };

  // ── 揭示流（三取舍拍板：confirm 弹框含审计提示 → 凭据级一次揭示 + toast，AC12）──
  const handleReveal = async () => {
    if (!editing) return;
    confirm({
      title: '揭示明文',
      message: '明文将显示在屏幕上。揭示操作将记录审计日志（操作者 · 时间 · 凭据）。',
      confirmText: '确认揭示',
      onConfirm: async () => {
        try {
          const payload = await revealMutation.mutateAsync({ projectId, credentialId: editing.id });
          setRevealedPayload(payload);
          toast('info', '已揭示明文', '本次揭示已记录审计日志');
        } catch (err) {
          toast('error', '揭示失败', errMsg(err, '无法获取凭据明文'));
        }
      },
    });
  };

  // ── 文件区：真上传（进度/失败反馈）+ 超限 amber 拦截聚焦 downloadUrl（任务 3.4，AC15）──
  const triggerOverLimit = (filename: string, size: number, message: string) => {
    setOverLimit({ filename, sizeText: formatSize(size), message });
    // amber 引导：聚焦「下载链接（超限大安装包）」字段（原型 credential-ui.html:912-914 拍板交互）
    requestAnimationFrame(() => downloadUrlRef.current?.focus());
  };

  const handleFilesSelected = async (selected: FileList | null) => {
    if (!selected?.length || !editing) return;
    const file = selected[0];
    if (!file) return;
    fileInputRef.current!.value = ''; // 允许重选同一文件
    const localViolation = fileLimitMb != null && file.size > fileLimitMb * 1024 * 1024
      ? `${file.name} (${formatSize(file.size)}) 超过单文件上限 ${fileLimitMb} MB，无法入库——请改用「下载链接」字段分发`
      : null;
    if (localViolation) {
      toast('error', '超过单文件上限', localViolation);
      triggerOverLimit(file.name, file.size, localViolation);
      return;
    }
    setOverLimit(null);
    setUploadPct(0);
    try {
      const saved = await uploadCredentialFile({ projectId, credentialId: editing.id, file, onProgress: setUploadPct });
      setFiles((prev) => [...prev, saved]);
      toast('success', '上传成功', `${saved.filename} (${formatSize(saved.size)}) 已入库`);
    } catch (err) {
      // 后端强制兜底（422 VAL_001）：同样转 amber 引导（spec §7.1 前端预检 + 后端强制双层）。
      // 走查 F1：details[0].message（「超过单文件上限 X MB」）是非 admin 知道真实上限的唯一通道
      // （settings 是 admin 门）——优先消费，envelope 通用 message（「输入验证失败」）仅兜底
      const e = err as { message?: string; details?: Array<{ message?: string }> };
      const reason = e.details?.[0]?.message || e.message || '文件超过单文件上限';
      triggerOverLimit(file.name, file.size, reason);
      toast('error', '上传失败', reason);
    } finally {
      setUploadPct(null);
    }
  };

  const handleRemoveFile = (f: CredentialFileMeta) => {
    if (!editing) return;
    confirm({
      title: '移除文件',
      message: `确定从凭据中移除文件「${f.filename}」吗？此操作不可恢复。`,
      variant: 'danger',
      confirmText: '确认移除',
      onConfirm: async () => {
        try {
          await deleteFileMutation.mutateAsync({ projectId, credentialId: editing.id, fileId: f.id });
          setFiles((prev) => prev.filter((x) => x.id !== f.id));
          toast('success', '已移除', `文件「${f.filename}」已删除`);
        } catch (err) {
          toast('error', '移除失败', errMsg(err, '无法删除文件'));
        }
      },
    });
  };

  const handleDownload = async (f: CredentialFileMeta) => {
    if (!editing) return;
    try {
      await downloadCredentialFile(projectId, editing.id, f);
      toast('success', '开始下载', `${f.filename} 已开始下载`);
    } catch (err) {
      toast('error', '下载失败', errMsg(err as { message?: string }, '文件下载失败，请重试'));
    }
  };

  // ── 保存 / 删除 ──
  const handleSave = async () => {
    if (!form.label.trim()) {
      toast('error', '保存失败', '凭据名称不能为空');
      return;
    }
    // M1（审查 B）：PRIVATE_KEY 只填口令不填 PEM → buildPayload 返 null → 口令静默未改但提示成功；
    // 阻断并要求整组提交（payload 整包加密模型下单字段增量更新不存在）
    if (form.type === 'PRIVATE_KEY' && !isNew && form.secretPassphrase && !form.secretPem) {
      toast('error', '保存失败', '修改口令需连同私钥内容一并填写');
      return;
    }
    const payload = buildPayload(form);
    if (isNew && payload === null) {
      const requiredLabels: Record<CredentialFormState['type'], string> = {
        PASSWORD_PAIR: '密码', API_KEY: 'Key / 令牌', PRIVATE_KEY: '私钥内容 (PEM)',
        SECURE_NOTE: '笔记内容', CONNECTION_STRING: '连接串', CLIENT_PACKAGE: '登录密码',
      };
      toast('error', '保存失败', `${requiredLabels[form.type]}不能为空`);
      return;
    }
    setIsSaving(true);
    try {
      await onSave( // prettier-ignore
        isNew
          ? { // 新建：完整 CreateCredentialRequest（payload 已由上方校验保证非空）
            projectId,
            connectionId: form.connectionId || null,
            type: form.type,
            label: form.label.trim(),
            username: form.username || null,
            notes: form.notes || null,
            downloadUrl: form.downloadUrl || null,
            payload: payload!,
          }
          : { // 编辑：UpdateCredentialRequest（payload 不传 = 保持原密文不动；label 恒提交）
            connectionId: form.connectionId || null,
            label: form.label.trim(),
            username: form.username || null,
            notes: form.notes || null,
            downloadUrl: form.downloadUrl || null,
            ...(payload !== null ? { payload } : {}),
          } as CreateCredentialRequest | UpdateCredentialRequest,
        isNew ? undefined : editing!.id,
      );
      onClose();
    } catch (err) {
      toast('error', '保存失败', errMsg(err, '无法写入凭据数据'));
    } finally {
      setIsSaving(false);
    }
  };

  /** M8：保存中禁 X 与遮罩关闭（Modal 遮罩 onClick 与 X 按钮共用此守卫） */
  const guardedClose = () => {
    if (!isSaving) onClose();
  };

  const handleDelete = () => {
    if (!editing) return;
    const mountName = connections.find((c) => c.id === editing.connectionId)?.name;
    confirm({
      title: '删除凭据',
      message: `确定删除凭据「${editing.label}」吗？此操作不可恢复。${mountName ? `该凭据挂靠于连接「${mountName}」，删除不影响连接本体。` : ''}`,
      variant: 'danger',
      confirmText: '确认删除',
      onConfirm: async () => {
        try {
          await deleteMutation.mutateAsync({ projectId, credentialId: editing.id });
          toast('success', '已删除', `凭据「${editing.label}」已删除`);
          onClose();
        } catch (err) {
          toast('error', '删除失败', errMsg(err, '无法删除凭据'));
        }
      },
    });
  };

  // ── 渲染 helpers ──

  /** 明文元数据行（viewer 可见） */
  const plainRow = (label: string, value?: string | null, mono = false) => (
    <div className="bg-slate-950/50 border border-white/5 rounded-lg px-3 py-2.5">
      <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">{label}</div>
      <div className={`text-sm text-slate-200 break-all ${mono ? 'font-mono' : ''}`}>{value || '—'}</div>
    </div>
  );

  /** 机密行（审查 M4）：未揭示 = •••• + 揭示入口（仅 editor+ 渲染，AC1）；揭示后有值显形 + 审计提示（AC12），
   * 揭示后空值（如 CLIENT_PACKAGE 未设密码/PRIVATE_KEY 无口令）= 「（未设置）」且不再出揭示钮（不白耗审计行） */
  const secretRow = (label: string, value: string | undefined) => {
    const revealed = revealedPayload !== null;
    const shown = revealed && !!value;
    const unset = revealed && !value; // 揭示后确认无值：不再提供揭示入口（M4 不白耗审计行）
    return (
      <div className="bg-slate-950/50 border border-white/5 rounded-lg px-3 py-2.5">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">{label}</span>
          {canEdit && !unset && (
            shown ? (
              <button type="button" onClick={() => setRevealedPayload(null)} className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-200 px-2 py-0.5 rounded-md hover:bg-white/5 transition-colors">
                <EyeOff size={12} /> 隐藏
              </button>
            ) : (
              <button type="button" onClick={handleReveal} className="flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 px-2 py-0.5 rounded-md transition-colors">
                <Eye size={12} /> 揭示
              </button>
            )
          )}
        </div>
        <div className={`text-sm break-all font-mono ${shown ? 'text-emerald-300' : 'text-slate-400 select-none'}`}>
          {shown ? value : revealed ? '（未设置）' : '••••••••••••'}
        </div>
        {revealedPayload !== null && (
          <div className="flex items-center gap-1 text-[10px] text-slate-500 mt-1.5">
            <Lock size={10} className="text-emerald-500" />
            已揭示 · 本次操作已记录审计日志（操作者 · 时间 · 凭据）
          </div>
        )}
      </div>
    );
  };

  /** viewer 机密区 lock 提示（原型 credential-ui.html:879 文案；AC1：无揭示入口 + lock 提示） */
  const viewerLockNote = (
    <div className="flex items-center gap-2 text-[11px] text-slate-400 bg-slate-800/50 border border-white/5 rounded-lg px-3 py-2.5">
      <Lock size={13} className="text-slate-500 flex-shrink-0" />
      viewer 角色仅可见元数据（名称/类型/挂靠/更新记录），揭示明文需 editor 及以上权限
    </div>
  );

  /** 查看态：per-type 字段区（payload 判别联合按 type 消费） */
  const renderViewBody = () => {
    if (!editing) return null;
    const p = revealedPayload;
    const rows: React.ReactNode[] = [];
    const push = (node: React.ReactNode) => rows.push(<div key={rows.length}>{node}</div>);

    if (editing.type === 'PASSWORD_PAIR') {
      if (editing.username) push(plainRow('用户名', editing.username));
      push(secretRow('密码', p?.type === 'PASSWORD_PAIR' ? p.password : undefined));
    } else if (editing.type === 'API_KEY') {
      push(secretRow('Key / 令牌', p?.type === 'API_KEY' ? p.key : undefined));
      if (editing.notes) push(plainRow('备注', editing.notes));
    } else if (editing.type === 'PRIVATE_KEY') {
      push(secretRow('私钥内容 (PEM)', p?.type === 'PRIVATE_KEY' ? p.pem : undefined));
      push(secretRow('私钥口令', p?.type === 'PRIVATE_KEY' && p.passphrase ? p.passphrase : undefined));
    } else if (editing.type === 'SECURE_NOTE') {
      push(secretRow('笔记内容', p?.type === 'SECURE_NOTE' ? p.content : undefined));
    } else if (editing.type === 'CONNECTION_STRING') {
      push(secretRow('连接串', p?.type === 'CONNECTION_STRING' ? p.connectionString : undefined));
      if (editing.notes) push(plainRow('备注', editing.notes));
    } else if (editing.type === 'CLIENT_PACKAGE') {
      push(renderFileSection(false));
      push(plainRow('下载链接（超限大安装包）', editing.downloadUrl, true));
      if (editing.username) push(plainRow('登录账号', editing.username));
      push(secretRow('登录密码', p?.type === 'CLIENT_PACKAGE' && p.password ? p.password : undefined));
      if (editing.notes) push(plainRow('说明', editing.notes));
    }

    return (
      <div className="space-y-2.5">
        {rows}
        {!canEdit && viewerLockNote}
        {canEdit && revealedPayload === null && (
          <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <Lock size={10} /> 揭示操作将记录审计日志
          </div>
        )}
      </div>
    );
  };

  /** 文件区（任务 3.4）：列表 + 下载（全成员）/ 编辑态上传 dropzone（真进度）+ 移除 / 超限 amber */
  const renderFileSection = (editable: boolean) => {
    const canUpload = editable && canEdit && !isNew;
    return (
      <div className="space-y-2">
        <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">客户端文件（{files.length}）</div>
        {files.map((f) => (
          <div key={f.id} className="flex items-center gap-2 bg-slate-950/50 border border-white/5 rounded-lg px-3 py-2">
            <span className="flex-1 min-w-0 truncate text-xs font-mono text-slate-300" title={f.filename}>{f.filename}</span>
            <span className="text-[10px] text-slate-500 flex-shrink-0">{formatSize(f.size)}</span>
            <button type="button" onClick={() => void handleDownload(f)} className="flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300 hover:bg-blue-500/10 px-1.5 py-0.5 rounded transition-colors flex-shrink-0">
              <Download size={11} /> 下载
            </button>
            {canUpload && (
              <button type="button" onClick={() => handleRemoveFile(f)} className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 px-1.5 py-0.5 rounded transition-colors flex-shrink-0">
                <Trash2 size={11} /> 移除
              </button>
            )}
          </div>
        ))}
        {files.length === 0 && <div className="text-[11px] text-slate-500 px-1">暂无文件</div>}

        {canUpload && (
          <>
            <input ref={fileInputRef} type="file" className="hidden" onChange={(e) => void handleFilesSelected(e.target.files)} aria-label="选择要上传的文件" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadPct !== null}
              className="w-full border-[1.5px] border-dashed border-slate-600 hover:border-blue-500/60 hover:bg-blue-500/5 rounded-lg px-4 py-3.5 text-center text-xs text-slate-400 hover:text-blue-300 transition-colors disabled:opacity-60"
            >
              <span className="inline-flex items-center gap-1.5"><Upload size={13} /> 点击或拖拽文件到此处上传</span>
            </button>
            {uploadPct !== null && (
              <div className="flex items-center gap-2 px-1" role="status" aria-label="上传进度">
                <Loader2 size={12} className="animate-spin text-blue-400 flex-shrink-0" />
                <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${uploadPct}%` }} />
                </div>
                <span className="text-[10px] text-slate-400 tabular-nums">{uploadPct}%</span>
              </div>
            )}
          </>
        )}
        {isNew && editable && (
          <div className="text-[11px] text-slate-500 px-1">保存凭据后可上传文件（文件随凭据加密存储）</div>
        )}

        {/* 超限 amber 拦截提示（AC15：拦截 + 引导下载链接字段，非死报错） */}
        {overLimit && (
          <div role="alert" className="flex items-start gap-2 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2.5 text-[11px] text-amber-300">
            <FileWarning size={13} className="flex-shrink-0 mt-0.5" />
            <span>{overLimit.message}</span>
          </div>
        )}
        {fileLimitMb != null && (
          <div className="text-[10px] text-slate-500 px-1">单文件上限 {fileLimitMb} MB（管理员可配）· 超限大文件请改用下方下载链接分发</div>
        )}
      </div>
    );
  };

  /** 编辑态：六类模板表单（类型切换重排 + 不留旧类型机密值） */
  const renderEditBody = () => (
    <div className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="cred-label" className="text-sm font-medium text-slate-300">凭据名称 <span className="text-rose-400">*</span></label>
        <input id="cred-label" value={form.label} onChange={setField('label')} disabled={isSaving} placeholder="例如: 财务数据库只读账号" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
      </div>

      {/* 挂靠（编辑可变更：通用 ↔ 附加，spec §5 提升通道；新建默认项目通用） */}
      <div className="space-y-2">
        <label htmlFor="cred-mount" className="text-sm font-medium text-slate-300">挂靠</label>
        <select id="cred-mount" value={form.connectionId} onChange={setField('connectionId')} disabled={isSaving} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50">
          <option value="">项目通用（全部项目成员可见）</option>
          {connections.map((c) => (
            <option key={c.id} value={c.id}>附加到连接：{c.name}</option>
          ))}
        </select>
      </div>

      {/* 类型选择器：flex-wrap 自适应（禁 overflow-hidden 静默裁切——协议网格裁切教训内化）。
          B2（审查）：UpdateCredentialRequest 契约无 type 字段 → 编辑态锁死类型（payload.type 与列 type 脏错位防线） */}
      <div className="space-y-2">
        <span className="text-sm font-medium text-slate-300 block">
          凭据类型
          {!isNew && <span className="ml-2 text-[10px] font-normal text-slate-500">类型创建后不可变更，如需变更请删除重建</span>}
        </span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="凭据类型">
          {(Object.keys(CREDENTIAL_TYPE_META) as CredentialFormState['type'][]).map((t) => {
            const Icon = CREDENTIAL_TYPE_ICONS[t];
            const selected = form.type === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-disabled={!isNew}
                onClick={() => handleTypeChange(t)}
                disabled={isSaving || !isNew}
                title={!isNew ? '类型创建后不可变更，如需变更请删除重建' : undefined}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-left border transition-all min-w-[150px] flex-1 ${selected ? 'bg-indigo-500/10 border-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.2)]' : 'bg-slate-900 border-slate-700'} ${!isNew ? 'cursor-not-allowed opacity-60' : 'hover:border-slate-500'}`}
              >
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${selected ? 'bg-indigo-500/20 text-indigo-300' : 'bg-slate-800 text-slate-400'}`}>
                  <Icon size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-slate-100">{CREDENTIAL_TYPE_META[t].label}</span>
                  <span className="block text-[10px] text-slate-500 truncate">{CREDENTIAL_TYPE_META[t].desc}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* per-type 字段区（切换即重排；机密字段切类型清空） */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
        {form.type === 'PASSWORD_PAIR' && (
          <>
            <div className="space-y-2">
              <label htmlFor="cred-username" className="text-sm font-medium text-slate-300">用户名（可选）</label>
              <input id="cred-username" value={form.username} onChange={setField('username')} disabled={isSaving} placeholder="root / administrator" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
            </div>
            <div className="space-y-2">
              <label htmlFor="cred-secret" className="text-sm font-medium text-slate-300">密码 <span className="text-rose-400">*</span></label>
              <input id="cred-secret" type="password" value={form.secretPassword} onChange={setField('secretPassword')} disabled={isSaving} placeholder={isNew ? '••••••••' : '留空保持不变'} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
              <div className="text-[10px] text-slate-500">加密存储（AES-256-GCM）</div>
            </div>
          </>
        )}

        {form.type === 'API_KEY' && (
          <>
            <div className="space-y-2 md:col-span-2">
              <label htmlFor="cred-key" className="text-sm font-medium text-slate-300">Key / 令牌 <span className="text-rose-400">*</span></label>
              <input id="cred-key" type="password" value={form.secretKey} onChange={setField('secretKey')} disabled={isSaving} placeholder={isNew ? 'sk-... / Bearer ...' : '留空保持不变'} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
              <div className="text-[10px] text-slate-500">加密存储（AES-256-GCM）</div>
            </div>
            <div className="space-y-2 md:col-span-2">
              <label htmlFor="cred-notes" className="text-sm font-medium text-slate-300">备注（可选）</label>
              <input id="cred-notes" value={form.notes} onChange={setField('notes')} disabled={isSaving} placeholder="有效期 / scope 等元数据" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
            </div>
          </>
        )}

        {form.type === 'PRIVATE_KEY' && (
          <>
            <div className="space-y-2 md:col-span-2">
              <label htmlFor="cred-pem" className="text-sm font-medium text-slate-300">私钥内容 (PEM) <span className="text-rose-400">*</span></label>
              <textarea id="cred-pem" value={form.secretPem} onChange={setField('secretPem')} disabled={isSaving} rows={6} placeholder={isNew ? '-----BEGIN OPENSSH PRIVATE KEY-----' : '留空保持不变'} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-xs font-mono text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
            </div>
            <div className="space-y-2">
              <label htmlFor="cred-passphrase" className="text-sm font-medium text-slate-300">私钥口令（可选）</label>
              <input id="cred-passphrase" type="password" value={form.secretPassphrase} onChange={setField('secretPassphrase')} disabled={isSaving} placeholder={isNew ? '无口令则留空' : '留空保持不变'} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
            </div>
          </>
        )}

        {form.type === 'SECURE_NOTE' && (
          <div className="space-y-2 md:col-span-2">
            <label htmlFor="cred-content" className="text-sm font-medium text-slate-300">笔记内容 <span className="text-rose-400">*</span></label>
            <textarea id="cred-content" value={form.secretContent} onChange={setField('secretContent')} disabled={isSaving} rows={6} placeholder={isNew ? '自由文本：初始化步骤、应急手册、共享口诀……' : '留空保持不变'} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
          </div>
        )}

        {form.type === 'CONNECTION_STRING' && (
          <>
            <div className="space-y-2 md:col-span-2">
              <label htmlFor="cred-connstr" className="text-sm font-medium text-slate-300">连接串 <span className="text-rose-400">*</span></label>
              <input id="cred-connstr" value={form.secretConnectionString} onChange={setField('secretConnectionString')} disabled={isSaving} placeholder={isNew ? 'mysql://user:pass@host:3306/db' : '留空保持不变'} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
              <div className="text-[10px] text-slate-500">整串加密存储；查看时同走揭示审计</div>
            </div>
            <div className="space-y-2 md:col-span-2">
              <label htmlFor="cred-notes2" className="text-sm font-medium text-slate-300">备注（可选）</label>
              <input id="cred-notes2" value={form.notes} onChange={setField('notes')} disabled={isSaving} placeholder="读写权限 / SSL 要求等" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
            </div>
          </>
        )}

        {form.type === 'CLIENT_PACKAGE' && (
          <>
            <div className="space-y-2 md:col-span-2">{renderFileSection(true)}</div>
            <div className="space-y-2 md:col-span-2">
              <label htmlFor="cred-dl" className="text-sm font-medium text-slate-300">下载链接（超限大安装包）</label>
              <input
                id="cred-dl"
                ref={downloadUrlRef}
                value={form.downloadUrl}
                onChange={setField('downloadUrl')}
                disabled={isSaving}
                placeholder="https://customer-portal.example.com/downloads/client-4.2.1.zip"
                className={`w-full bg-slate-900 border rounded-lg px-3 py-2.5 text-sm font-mono text-white outline-none disabled:opacity-50 transition-all ${overLimit ? 'border-amber-500 shadow-[0_0_0_2px rgba(245,158,11,0.35)] focus:ring-2 focus:ring-amber-500' : 'border-slate-700 focus:ring-2 focus:ring-blue-500'}`}
              />
              <div className={`text-[10px] ${overLimit ? 'text-amber-400 font-medium' : 'text-slate-500'}`}>
                {overLimit ? '上方文件超限，建议填写官方下载地址' : '可选引导：客户内网无法直传时给出官方下载页'}
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="cred-username2" className="text-sm font-medium text-slate-300">登录账号（可选）</label>
              <input id="cred-username2" value={form.username} onChange={setField('username')} disabled={isSaving} placeholder="客户专有系统账号" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
            </div>
            <div className="space-y-2">
              <label htmlFor="cred-secret2" className="text-sm font-medium text-slate-300">登录密码（可选）</label>
              <input id="cred-secret2" type="password" value={form.secretPassword} onChange={setField('secretPassword')} disabled={isSaving} placeholder={isNew ? '••••••••' : '留空保持不变'} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
            </div>
            <div className="space-y-2 md:col-span-2">
              <label htmlFor="cred-notes3" className="text-sm font-medium text-slate-300">说明（可选）</label>
              <textarea id="cred-notes3" value={form.notes} onChange={setField('notes')} disabled={isSaving} rows={2} placeholder="安装步骤 / 注意事项…" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none disabled:opacity-50" />
            </div>
          </>
        )}
      </div>
    </div>
  );

  const typeLabel = CREDENTIAL_TYPE_META[editing?.type ?? form.type].label;
  const TypeIcon = CREDENTIAL_TYPE_ICONS[editing?.type ?? form.type];

  return (
    <Modal isOpen={isOpen} onClose={guardedClose} className="max-w-2xl">
      <div className="flex items-center gap-3 px-6 pt-5">
        <div className="w-10 h-10 rounded-xl bg-slate-800 border border-white/10 flex items-center justify-center flex-shrink-0 text-indigo-300">
          <TypeIcon size={19} />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-bold text-white truncate">{isNew ? '新建凭据' : editing!.label}</h2>
          <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
            <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${mode === 'edit' ? 'bg-amber-500/10 text-amber-300 border-amber-500/30' : 'bg-blue-500/10 text-blue-300 border-blue-500/30'}`}>
              {mode === 'edit' ? (isNew ? '新建' : '编辑') : '查看'}
            </span>
            <span>{typeLabel}</span>
          </div>
        </div>
        <button type="button" onClick={guardedClose} aria-label="关闭" className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors">
          <X size={16} />
        </button>
      </div>

      <div className="px-6 py-4 overflow-y-auto max-h-[62vh] custom-scrollbar">
        {!canEdit && isNew ? (
          <div className="flex items-center gap-2 text-[11px] text-slate-400 bg-slate-800/50 border border-white/5 rounded-lg px-3 py-2.5">
            <Lock size={13} className="text-slate-500 flex-shrink-0" />
            新建凭据需 editor 及以上权限，当前为 viewer 视角
          </div>
        ) : mode === 'view' ? renderViewBody() : renderEditBody()}
      </div>

      <div className="flex justify-between items-center gap-3 px-6 py-4 border-t border-white/5">
        <div>
          {mode === 'view' && canEdit && !isNew && (
            <button type="button" onClick={handleDelete} className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 px-2.5 py-1.5 rounded-lg transition-colors">
              <Trash2 size={13} /> 删除
            </button>
          )}
        </div>
        <div className="flex items-center gap-2.5">
          {mode === 'view' ? (
            canEdit && (
              <button type="button" onClick={() => setMode('edit')} className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-all active:scale-95">
                <Pencil size={13} /> 编辑
              </button>
            )
          ) : (
            <>
              <button type="button" onClick={onClose} disabled={isSaving} className="px-3.5 py-2 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors disabled:opacity-50">取消</button>
              <button type="button" onClick={() => void handleSave()} disabled={isSaving} className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-all active:scale-95 disabled:opacity-60">
                {isSaving ? <Loader2 size={13} className="animate-spin" /> : <Pencil size={13} />}
                {isSaving ? '保存中...' : '保存'}
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default CredentialModal;
