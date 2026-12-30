import React, { useEffect, useState } from 'react';
import { X, Save, Shield, Plus, Monitor, Network, Laptop, Lock, Check, Loader2 } from 'lucide-react';
import type {
  ConnectionDetail, ConnectionListItem, CreateConnectionRequest, ProjectListItem, Protocol, VpnType,
} from '@remotehub/shared';
import { PROTOCOL_REGISTRY } from '@remotehub/shared';
import { PROTOCOL_SHORT_LABELS, WEB_PROTOCOLS, getProtocolColor } from '../constants';
import { ProtocolIcon } from './Icons';
import { useUI } from './UIComponents';

interface ConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** editingId 存在时 App 层走 update；返回 saved detail 供快速建 VPN 回填 id（v2 改造，v1 靠预生成 id） */
  onSave: (data: CreateConnectionRequest, editingId?: string) => Promise<ConnectionDetail>;
  projects: ProjectListItem[];
  connections: ConnectionListItem[];
  editingConnection: ConnectionDetail | null;
  activeProjectId: string | null;
  onAddProjectRequest: () => void;
}

type TabMode = 'HOST' | 'VPN';

// 表单内部形态：port 是 input 字符串、tags 是数组（提交时转 API 形态，v2 tags 是逗号字符串）
interface ConnectionFormState {
  projectId: string;
  name: string;
  host: string;
  port: string;
  protocol: Protocol;
  username: string;
  password: string;
  // #44 密码显式清空标记：true 时提交 password:null（后端键存在语义 = 清密文列）；
  // 与「留空 = 不提交键（保持不变）」严格区分。用户在密码框输入时复位。
  clearPassword: boolean;
  // #44 回填的密码存在性（detail.hasPassword / 列表项 hasPassword）：清空按钮显示条件
  hasPassword: boolean;
  notes: string;
  tags: string[];
  requiredVpnId: string;
  vpnType?: VpnType;
}

const HOST_PROTOCOLS: { id: Protocol; name: string }[] = [
  { id: 'RDP', name: '桌面远程' },
  { id: 'SSH', name: 'SSH 终端' },
  { id: 'TODESK', name: 'ToDesk' },
  { id: 'SUNLOGIN', name: '向日葵' },
  { id: 'TEAMVIEWER', name: 'TeamViewer' },
  { id: 'ANYDESK', name: 'AnyDesk' },
  { id: 'RUSTDESK', name: 'RustDesk' },
  { id: 'HTTPS', name: 'HTTPS' },
  { id: 'HTTP', name: 'HTTP' },
  { id: 'VNC', name: 'VNC' },
];

// v1 VPN_TYPES（登录方式视角）→ v2 枚举（协议类型视角）；顺序与默认项（OTHER=客户端软件）对齐 v1。
// CUSTOM（spec §11）：客户专有客户端——选中出客户端包附加引导（下方 vpnType===CUSTOM 提示行）
const VPN_TYPE_OPTIONS: { id: VpnType; name: string; desc: string }[] = [
  { id: 'OTHER', name: '其他客户端', desc: 'FortiClient, EasyConnect' },
  { id: 'CUSTOM', name: '专有客户端', desc: '客户自研 VPN 客户端' },
  { id: 'SSL_VPN', name: 'SSL VPN（网页认证）', desc: 'Web Portal / SSL VPN' },
  { id: 'OPENVPN', name: 'OpenVPN', desc: 'OpenVPN GUI / Config' },
  { id: 'WIREGUARD', name: 'WireGuard', desc: 'WireGuard Tunnel' },
  { id: 'IPSEC', name: 'IPsec / L2TP', desc: '系统原生 VPN' },
];

const createEmptyHost = (projectId?: string): ConnectionFormState => ({
  projectId: projectId || '',
  name: '',
  host: '',
  port: '',
  protocol: 'RDP',
  username: '',
  password: '',
  clearPassword: false,
  hasPassword: false,
  notes: '',
  tags: [],
  requiredVpnId: '',
});

const createEmptyVpn = (projectId?: string): ConnectionFormState => ({
  projectId: projectId || '',
  name: '',
  host: '',
  port: '',
  protocol: 'VPN',
  vpnType: 'OTHER',
  username: '',
  password: '',
  clearPassword: false,
  hasPassword: false,
  notes: '',
  tags: [],
  requiredVpnId: '',
});

const toFormState = (c: ConnectionDetail): ConnectionFormState => ({
  projectId: c.projectId,
  name: c.name,
  host: c.host,
  port: c.port != null ? String(c.port) : '',
  protocol: c.protocol,
  username: c.username ?? '',
  password: '', // v2 加密模型无明文可回填；留空 = 不提交 password（保持原密码）
  clearPassword: false,
  hasPassword: c.hasPassword,
  notes: c.notes ?? '',
  tags: c.tags ? c.tags.split(',').filter(Boolean) : [],
  requiredVpnId: c.requiredVpnId ?? '',
  vpnType: c.vpnType ?? undefined,
});

const ConnectionModal: React.FC<ConnectionModalProps> = ({
  isOpen,
  onClose,
  onSave,
  projects,
  connections,
  editingConnection,
  activeProjectId,
  onAddProjectRequest,
}) => {
  const { toast } = useUI();
  const [mode, setMode] = useState<TabMode>('HOST');
  const [isCreatingVpnForHost, setIsCreatingVpnForHost] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  // 编辑 host 时若关联了 VPN，VPN tab 回填该 VPN 数据并以 vpnEditingId 走 update（v1 联动行为）
  const [vpnEditingId, setVpnEditingId] = useState<string | null>(null);

  const [hostFormData, setHostFormData] = useState<ConnectionFormState>(createEmptyHost());
  const [vpnFormData, setVpnFormData] = useState<ConnectionFormState>(createEmptyVpn());
  const [tagInput, setTagInput] = useState('');
  // 快速建 VPN 刚保存的节点名：已关联提示优先用它（此时列表尚未 invalidate 刷新，v1 依赖父层刷新时序）
  const [savedVpnName, setSavedVpnName] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const defaultProjectId = editingConnection?.projectId ?? activeProjectId ?? projects[0]?.id ?? '';
      if (editingConnection) {
        if (editingConnection.protocol === 'VPN') {
          setMode('VPN');
          setVpnFormData(toFormState(editingConnection));
          setVpnEditingId(editingConnection.id);
          setHostFormData(createEmptyHost(defaultProjectId));
        } else {
          setMode('HOST');
          setHostFormData(toFormState(editingConnection));
          const linkedVpn = editingConnection.requiredVpnId
            ? connections.find(c => c.id === editingConnection.requiredVpnId)
            : undefined;
          if (linkedVpn) {
            setVpnFormData({
              projectId: linkedVpn.projectId,
              name: linkedVpn.name,
              host: linkedVpn.host,
              port: linkedVpn.port != null ? String(linkedVpn.port) : '',
              protocol: linkedVpn.protocol,
              username: linkedVpn.username ?? '',
              password: '',
              clearPassword: false,
              hasPassword: linkedVpn.hasPassword,
              notes: '',
              tags: linkedVpn.tags ? linkedVpn.tags.split(',').filter(Boolean) : [],
              requiredVpnId: '',
              vpnType: linkedVpn.vpnType ?? undefined,
            });
            setVpnEditingId(linkedVpn.id);
          } else {
            setVpnFormData(createEmptyVpn(editingConnection.projectId));
            setVpnEditingId(null);
          }
        }
      } else {
        setMode('HOST');
        setHostFormData(createEmptyHost(defaultProjectId));
        setVpnFormData(createEmptyVpn(defaultProjectId));
        setVpnEditingId(null);
      }
      setIsCreatingVpnForHost(false);
      setSavedVpnName(null);
      setTagInput('');
    }
    // 初始数据只由打开/编辑目标/项目列表决定；connections 仅用于 linkedVpn 回填
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingConnection]);

  // modal 打开期间新建了项目时联动选中（v1 行为）
  useEffect(() => {
    if (isOpen && !editingConnection && activeProjectId) {
      setHostFormData(prev => ({ ...prev, projectId: activeProjectId }));
      setVpnFormData(prev => ({ ...prev, projectId: activeProjectId }));
    }
  }, [activeProjectId, isOpen, editingConnection]);

  if (!isOpen) return null;

  const currentData = mode === 'HOST' ? hostFormData : vpnFormData;
  const setCurrentData = mode === 'HOST' ? setHostFormData : setVpnFormData;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setCurrentData(prev => ({
      ...prev,
      [name]: value,
      // #44 密码框输入即复位清空标记（标记只在「点了清空且未再输入」窗口内生效）
      ...(name === 'password' && { clearPassword: false }),
    }));
  };

  // #44 清空密码 toggle：标记 + 清输入框；再点恢复保留语义（输入框输入同样复位）
  const toggleClearPassword = () => {
    setCurrentData(prev => ({ ...prev, clearPassword: !prev.clearPassword, password: '' }));
  };

  // #46 协议切换字段联动：port 预填 registry 默认端口（SSH 22 / RDP 3389 / HTTPS 443 / HTTP 80 / VNC 5900；
  // 无默认值的设备码协议清空）。编辑回填走 toFormState 不经此处，不受影响。
  const handleProtocolSelect = (p: Protocol) => setHostFormData(prev => ({
    ...prev,
    protocol: p,
    port: PROTOCOL_REGISTRY[p].defaultPort != null ? String(PROTOCOL_REGISTRY[p].defaultPort) : '',
  }));
  const handleVpnTypeSelect = (t: VpnType) => setVpnFormData(prev => ({ ...prev, vpnType: t }));

  // #94 未确认 tag 自动转正：失焦/提交时将输入框残留文本并入 tags（Enter 确认路径等价收编）
  const commitPendingTag = () => {
    const t = tagInput.trim();
    if (!t) return;
    setCurrentData(prev => prev.tags.includes(t) ? prev : { ...prev, tags: [...prev.tags, t] });
    setTagInput('');
  };

  const handleTagKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      commitPendingTag();
    }
  };

  const removeTag = (tag: string) => {
    setCurrentData(prev => ({ ...prev, tags: prev.tags.filter(t => t !== tag) }));
  };

  const buildPayload = (data: ConnectionFormState, isEdit: boolean, isLinkedVpnEdit: boolean): CreateConnectionRequest => {
    const payload: CreateConnectionRequest = {
      projectId: data.projectId,
      name: data.name,
      host: data.host,
      // port:none 协议强制 null：存量脏行（registry 上线前的设备码行带 port）回填后表单无 port 框可自救，
      // 前端先行防御对齐后端「显式切 port:none 协议自动清 port」语义（review M1，避免 VAL_001 死锁）
      port: PROTOCOL_REGISTRY[data.protocol].fields.port === 'none' ? null : data.port !== '' ? Number(data.port) : null,
      protocol: data.protocol,
      // B3（批 13b）：username 隐藏类协议（registry fields.username='none'）的 'none' 遗留哨兵
      // 提交时清值——存量 HTTPS/TODESK 行历史哨兵回填后输入框隐藏（showUsername=false），用户
      // 不可见不可改、静默重提交永不清；按 registry 单一真相源判定，清成 null（后端 update
      // 白名单接受 null，与下方空串转 null 惯例同形态）。只清 'none' 哨兵：可见 username 协议
      // （RDP/SSH 等 fields.username='optional'）用户真输入的 "none" 字符串原样保留。
      // 新建态不可达：隐藏协议表单无 username 输入框，username 恒空串。
      username: data.username === 'none' && PROTOCOL_REGISTRY[data.protocol].fields.username === 'none'
        ? null
        : (data.username || null),
      tags: data.tags.length > 0 ? data.tags.join(',') : null,
    };
    // #44 密码三态：clearPassword 标记 → 提交 password:null（后端键存在语义 = 清密文列，
    // hasPassword 变 false）；编辑态留空仍 = 不提交键（保持不变）；新建空 = null
    if (data.clearPassword) payload.password = null;
    else if (!isEdit || data.password) payload.password = data.password || null;
    // host 联动编辑关联 VPN 时，notes 来自列表项（无该字段），空 = 未回填而非用户清空 → 不提交以保留原值；
    // 直接编辑（detail 回填）时空 = 用户清空 → 正常提交 null
    if (!isLinkedVpnEdit || data.notes) payload.notes = data.notes || null;

    if (data.protocol === 'VPN') {
      payload.vpnType = data.vpnType ?? null;
      payload.requiredVpnId = null;
      // v1 VpnType.WEB 的 URL 自动补全逻辑，v2 语义映射到 SSL_VPN（网页认证）；vpnLoginUrl 由 host 推导，无独立输入
      if (data.vpnType === 'SSL_VPN') {
        let url = data.host.trim();
        if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
        payload.host = url;
        payload.vpnLoginUrl = url;
      } else {
        payload.vpnLoginUrl = null;
      }
    } else {
      payload.vpnType = null;
      payload.vpnLoginUrl = null;
      payload.requiredVpnId = data.requiredVpnId || null;
    }
    return payload;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentData.name || !currentData.host || !currentData.projectId) {
      toast('error', '校验失败', '请填写必要的名称、主机地址和所属项目');
      return;
    }

    setIsSaving(true);
    try {
      // #94 提交前把未确认 tag 文本并进本次提交快照：点击保存按钮时 input blur 与 click 同轮
      // 批处理，onBlur 的 setState 不影响本 render 闭包，buildPayload 须用同步并好的快照
      const pendingTag = tagInput.trim();
      const tagsSnapshot = pendingTag && !currentData.tags.includes(pendingTag)
        ? [...currentData.tags, pendingTag]
        : currentData.tags;
      if (mode === 'VPN' && isCreatingVpnForHost) {
        // 快速建 VPN：保存后按后端返回的 detail 回填 id（v2 改造，v1 靠预生成 id）
        const saved = await onSave(buildPayload({ ...currentData, tags: tagsSnapshot }, false, false));
        setHostFormData(prev => ({ ...prev, requiredVpnId: saved.id }));
        setSavedVpnName(saved.name);
        setMode('HOST');
        setIsCreatingVpnForHost(false);
        setVpnFormData(createEmptyVpn(hostFormData.projectId));
        setVpnEditingId(null);
      } else {
        const editingId = mode === 'VPN' ? vpnEditingId ?? editingConnection?.id : editingConnection?.id;
        // host 联动编辑关联 VPN：vpnEditingId 指向 linkedVpn 而非 editingConnection（review S2 修复）
        const isLinkedVpnEdit = mode === 'VPN' && vpnEditingId != null && vpnEditingId !== editingConnection?.id;
        await onSave(buildPayload({ ...currentData, tags: tagsSnapshot }, editingId != null, isLinkedVpnEdit), editingId);
        onClose();
      }
    } catch (error) {
      console.error(error);
      // 错误已在 App 层 toast 提示，modal 保持打开
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickAddVpn = () => {
    setIsCreatingVpnForHost(true);
    setMode('VPN');
    setVpnFormData(createEmptyVpn(hostFormData.projectId));
    setVpnEditingId(null);
  };

  // #44 编辑态开放换项目（backend updateConnection 白名单已含 projectId，目标项目写权由后端
  // service 层校验 editor+/admin）；isEditingExisting 仍用于密码 placeholder 等编辑态文案
  const isEditingExisting = !!editingConnection || !!vpnEditingId;
  // #46 HOST 表单按 PROTOCOL_REGISTRY 动态渲染（协议切换字段联动）；VPN tab 保留既有字段
  // （vpnType 驱动，不在 registry 管辖）。显隐标志全部 mode 感知——hostRegistry 查的是
  // hostFormData（HOST 表单草稿），VPN tab 下不得跨表单驱动字段显隐（review major 回归锁）。
  const hostRegistry = PROTOCOL_REGISTRY[hostFormData.protocol];
  const onHostTab = mode === 'HOST';
  const isDeviceId = onHostTab && hostRegistry.hostSemantics === 'device_id';
  const isWeb = onHostTab && WEB_PROTOCOLS.includes(hostFormData.protocol);
  const showPort = onHostTab && hostRegistry.fields.port !== 'none';
  const showUsername = mode === 'VPN' || hostRegistry.fields.username !== 'none';
  const isVpnWeb = mode === 'VPN' && currentData.vpnType === 'SSL_VPN';
  // #90 VPN 候选按目标连接所在项目过滤（VAL_001 同项目约束的前端收敛）：connections 为全局
  // 底表，按表单当前项目过滤（新建=当前选中项目、编辑=detail.projectId，表单内换项目实时随动）
  const vpnOptions = connections.filter(c =>
    c.protocol === 'VPN' && c.id !== editingConnection?.id && c.projectId === hostFormData.projectId);
  // #44 跨项目警示：选中的 VPN 与表单当前项目不同 → 保存将被后端拒绝（VAL_001「依赖的 VPN 连接不在同一项目」）
  const selectedVpn = connections.find(c => c.id === currentData.requiredVpnId);
  const vpnCrossProject = selectedVpn != null && selectedVpn.projectId !== currentData.projectId;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-slate-950 border border-slate-800 w-full max-w-5xl rounded-2xl shadow-2xl flex flex-col h-[85vh] overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="bg-slate-900 border-b border-slate-800 flex-shrink-0">
          <div className="flex items-center justify-between px-6 pt-5 pb-1">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              {editingConnection ? '编辑连接' : '新建连接'}
              {isCreatingVpnForHost && <span className="text-sm font-normal text-rose-400 bg-rose-400/10 px-2 py-0.5 rounded-full">正在添加前置 VPN</span>}
            </h2>
            <button onClick={onClose} disabled={isSaving} className="text-slate-500 hover:text-white transition-colors p-1 hover:bg-slate-800 rounded-full disabled:opacity-50">
              <X size={20} />
            </button>
          </div>
          <div className="flex px-6 gap-8 mt-4">
            <button type="button" onClick={() => !isCreatingVpnForHost && setMode('HOST')} disabled={isCreatingVpnForHost || isSaving} className={`pb-3 text-sm font-medium transition-all border-b-2 flex items-center gap-2 px-1 ${mode === 'HOST' ? 'text-blue-400 border-blue-400' : isCreatingVpnForHost ? 'text-slate-600 border-transparent cursor-not-allowed' : 'text-slate-400 border-transparent hover:text-slate-200'}`}>
              <Monitor size={16} /> 远程主机 / 服务
            </button>
            <button type="button" onClick={() => setMode('VPN')} disabled={isSaving} className={`pb-3 text-sm font-medium transition-all border-b-2 flex items-center gap-2 px-1 ${mode === 'VPN' ? 'text-indigo-400 border-indigo-400' : 'text-slate-400 border-transparent hover:text-slate-200'}`}>
              <Network size={16} /> VPN 节点 / 网关
            </button>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto scrollbar-stable bg-slate-950">
          <div className="p-6 grid grid-cols-12 gap-8">
            <div className="col-span-12 lg:col-span-8 space-y-6 min-h-[480px]">
              <div className="space-y-3">
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
                  {mode === 'HOST' ? '连接协议' : 'VPN 类型'}
                </label>
                {mode === 'HOST' ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 h-[150px] overflow-y-auto scrollbar-stable content-start">
                    {HOST_PROTOCOLS.map((p) => {
                      const isSelected = hostFormData.protocol === p.id;
                      return (
                        <button key={p.id} type="button" onClick={() => handleProtocolSelect(p.id)} disabled={isSaving} className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-lg border transition-all duration-200 h-[68px] ${isSelected ? getProtocolColor(p.id) : 'bg-slate-900 border-slate-800 text-slate-400 hover:bg-slate-800 hover:border-slate-700'} ${isSaving ? 'opacity-50 cursor-not-allowed' : ''}`}>
                          <ProtocolIcon protocol={p.id} className={`w-5 h-5 ${isSelected ? 'text-current' : 'text-slate-500'}`} />
                          <span className="text-[10px] font-medium text-center leading-tight">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 h-[150px] overflow-y-auto scrollbar-stable content-start">
                    {VPN_TYPE_OPTIONS.map((t) => {
                      const isSelected = vpnFormData.vpnType === t.id;
                      return (
                        <button key={t.id} type="button" onClick={() => handleVpnTypeSelect(t.id)} disabled={isSaving} className={`flex items-center gap-3 p-3 rounded-xl border transition-all text-left h-[68px] ${isSelected ? 'bg-indigo-600/10 border-indigo-500 text-white shadow-[0_0_10px_rgba(99,102,241,0.2)]' : 'bg-slate-900 border-slate-800 text-slate-400 hover:bg-slate-800 hover:border-slate-700'} ${isSaving ? 'opacity-50 cursor-not-allowed' : ''}`}>
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${isSelected ? 'bg-indigo-500/20' : 'bg-slate-800'}`}><Shield size={16} className={isSelected ? 'text-indigo-400' : 'text-slate-500'} /></div>
                          <div><div className="text-xs font-medium">{t.name}</div><div className="text-[10px] text-slate-500 truncate max-w-[100px]">{t.desc}</div></div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              {/* spec §11（AC16）：VPN CUSTOM 专有客户端 → 客户端包附加引导（静态提示行，不强制） */}
              {mode === 'VPN' && vpnFormData.vpnType === 'CUSTOM' && (
                <div role="note" className="text-[11px] text-indigo-300 bg-indigo-500/5 border border-indigo-500/20 rounded-lg px-3 py-2 flex items-start gap-2">
                  <Shield size={13} className="mt-0.5 flex-shrink-0 text-indigo-400" />
                  <span>客户专有客户端：建议在该连接附加一条客户端包凭据（客户端安装包 + 专用账号密码 + 文档），保存后在项目凭据页新建。</span>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 auto-rows-max">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-300">资源名称 <span className="text-rose-400">*</span></label>
                  <input name="name" value={currentData.name || ''} onChange={handleChange} disabled={isSaving} placeholder={mode === 'HOST' ? '例如: 财务部-应用服务器-01' : '例如: 总部 OpenVPN'} required className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
                </div>
                <div className="space-y-2">
                   <label className="text-sm font-medium text-slate-300 flex items-center justify-between"><span>客户 / 项目</span><button type="button" onClick={onAddProjectRequest} disabled={isSaving} className="text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-1 disabled:opacity-50"><Plus size={10} /> 新建项目</button></label>
                  <select name="projectId" value={currentData.projectId || ''} onChange={handleChange} disabled={isSaving} title="更换所属项目需对目标项目有编辑权限" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none appearance-none disabled:opacity-50">
                    {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div className="col-span-1 md:col-span-2 space-y-2">
                  <label className="text-sm font-medium text-slate-300 flex items-center gap-2">{isDeviceId ? '设备 ID / 识别码' : isWeb ? '网址 URL' : isVpnWeb ? '登录地址 (URL)' : '主机地址 (IP / Domain)'} <span className="text-rose-400">*</span></label>
                  <div className="flex gap-3">
                    <input name="host" value={currentData.host || ''} onChange={handleChange} disabled={isSaving} placeholder={isDeviceId ? '例如: 882 331 992' : isWeb || isVpnWeb ? 'https://...' : '192.168.1.100'} required className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
                    {showPort && (
                      <input name="port" type="number" value={currentData.port || ''} onChange={handleChange} disabled={isSaving} placeholder={hostRegistry.defaultPort != null ? String(hostRegistry.defaultPort) : 'Port'} className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" />
                    )}
                  </div>
                </div>
                <div className="col-span-1 md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-5">
                  {showUsername && (
                    <div className="space-y-2"><label className="text-sm font-medium text-slate-300">用户名 / 账号</label><input name="username" value={currentData.username || ''} onChange={handleChange} disabled={isSaving} placeholder="root / administrator" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" /></div>
                  )}
                  <div className={`space-y-2 ${showUsername ? '' : 'md:col-span-2'}`}>
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-medium text-slate-300">{isDeviceId ? '验证码 / 临时密码' : '密码 / Key'}</label>
                      {/* #44 显式清空动作：与「留空 = 保持不变」语义/视觉双区分（标记态 label 变红 + placeholder 变化） */}
                      {isEditingExisting && currentData.hasPassword && (
                        <button type="button" onClick={toggleClearPassword} disabled={isSaving} aria-pressed={currentData.clearPassword} className={`text-[10px] flex items-center gap-1 disabled:opacity-50 transition-colors ${currentData.clearPassword ? 'text-rose-400 font-semibold' : 'text-slate-400 hover:text-rose-300'}`}>
                          {currentData.clearPassword ? '撤销清空' : '清空密码'}
                        </button>
                      )}
                    </div>
                    <div className="relative"><input name="password" type="password" value={currentData.password || ''} onChange={handleChange} disabled={isSaving} placeholder={currentData.clearPassword ? '将清空已存密码' : isEditingExisting ? '留空保持不变' : '••••••••'} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50" /><Lock className="absolute right-3 top-2.5 text-slate-600 w-4 h-4" /></div>
                  </div>
                </div>
              </div>
              {mode === 'HOST' && (
                <div className="bg-slate-900/50 rounded-xl p-4 border border-slate-800 mt-2">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-3"><Network size={16} className="text-indigo-400" /> 前置网络 / VPN 通道</label>
                  <div className="flex items-center gap-3">
                     <div className="flex-1 relative">
                       <select name="requiredVpnId" aria-label="前置 VPN" value={hostFormData.requiredVpnId || ''} onChange={handleChange} disabled={isSaving} className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-3 pr-10 py-2 text-sm text-white focus:ring-2 focus:ring-indigo-500 outline-none appearance-none disabled:opacity-50">
                          <option value="">无需 VPN (直连)</option>
                          {/* #90 既有跨项目关联保留显示+禁选：历史脏数据 select 值不悬挂，保存仍被后端 VAL_001 拒（amber 警示行兜底） */}
                          {vpnCrossProject && selectedVpn && (
                            <option value={selectedVpn.id} disabled>{selectedVpn.name} ({selectedVpn.host}) · 其他项目</option>
                          )}
                          {vpnOptions.length > 0 && <optgroup label="现有 VPN 节点">{vpnOptions.map(vpn => <option key={vpn.id} value={vpn.id}>{vpn.name} ({vpn.host})</option>)}</optgroup>}
                        </select>
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"><Shield size={14} className="text-slate-500" /></div>
                     </div>
                      <button type="button" onClick={handleQuickAddVpn} disabled={isSaving} className="px-3 py-2 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-50"><Plus size={14} /> 新建 VPN</button>
                  </div>
                  {hostFormData.requiredVpnId && <div className="mt-2 text-[10px] text-indigo-300 flex items-center gap-1"><Check size={10} /> 已关联: {savedVpnName ?? connections.find(c => c.id === hostFormData.requiredVpnId)?.name}</div>}
                  {/* #44 跨项目依赖警示：换项目后 requiredVpnId 仍指向源项目 VPN → 后端 VAL_001 拒绝，提交前提示 */}
                  {vpnCrossProject && <div role="alert" className="mt-2 text-[10px] text-amber-400 flex items-center gap-1"><X size={10} /> 所选 VPN 属于其他项目，保存将被拒绝：请改选目标项目的 VPN 或改为直连</div>}
                </div>
              )}
            </div>
            <div className="col-span-12 lg:col-span-4 space-y-6 lg:border-l lg:border-slate-800 lg:pl-8">
              <div className="space-y-3">
                <label className="text-sm font-medium text-slate-300">标签 (回车添加)</label>
                <div className={`flex flex-wrap gap-2 min-h-[38px] bg-slate-900 border border-slate-700 rounded-lg p-2 focus-within:ring-2 focus-within:ring-blue-500 transition-all ${isSaving ? 'opacity-50' : ''}`}>
                   {currentData.tags.map((tag, index) => (
                    <span key={index} className="bg-slate-700 text-slate-200 text-xs px-2 py-1 rounded flex items-center gap-1 animate-in zoom-in duration-200">
                      {tag} <button type="button" onClick={() => removeTag(tag)} disabled={isSaving} className="hover:text-white"><X size={10} /></button>
                    </span>
                  ))}
                  <input aria-label="标签输入" value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={handleTagKeyDown} onBlur={commitPendingTag} disabled={isSaving} placeholder={currentData.tags.length ? '' : '例如: 生产环境...'} className="bg-transparent border-none outline-none text-sm text-white flex-1 min-w-[80px]" />
                </div>
              </div>
              <div className="space-y-3">
                <label className="text-sm font-medium text-slate-300">备注说明</label>
                <textarea name="notes" value={currentData.notes || ''} onChange={handleChange} disabled={isSaving} rows={4} placeholder="填写更多连接细节..." className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none disabled:opacity-50" />
              </div>
              <div className="bg-slate-900/50 rounded-lg p-4 border border-slate-800">
                <h4 className="text-xs font-bold text-slate-500 uppercase mb-2 flex items-center gap-2"><Laptop size={12} /> 连接预览</h4>
                <div className="text-xs text-slate-400 space-y-1">
                  <div className="flex justify-between"><span>类型:</span><span className="text-slate-200">{PROTOCOL_SHORT_LABELS[currentData.protocol]}</span></div>
                  <div className="flex justify-between"><span>目标:</span><span className="text-slate-200 truncate max-w-[150px]">{currentData.host}</span></div>
                </div>
              </div>
            </div>
          </div>
        </form>
        <div className="p-6 border-t border-slate-800 bg-slate-900 flex justify-end gap-3 flex-shrink-0">
          <button type="button" onClick={onClose} disabled={isSaving} className="px-6 py-2.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors text-sm font-medium disabled:opacity-50">取消</button>
          <button onClick={handleSubmit} disabled={isSaving} className={`px-8 py-2.5 rounded-lg text-white text-sm font-medium shadow-lg transition-all flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed ${mode === 'HOST' ? 'bg-blue-600 hover:bg-blue-500 shadow-blue-900/20' : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-900/20'}`}>
            {isSaving && <Loader2 size={16} className="animate-spin" />}
            {isCreatingVpnForHost ? <><Plus size={16} /> {isSaving ? '保存中...' : '添加 VPN 并返回'}</> : <><Save size={16} /> {isSaving ? '保存中...' : (editingConnection ? '保存修改' : '立即创建')}</>}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConnectionModal;
