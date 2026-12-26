// packages/frontend/src/components/MfaSettingsModal.tsx
// 票 #57：两步验证自助管理弹窗（D1 入口 = 工作台用户菜单 → 账号管理 → 个人中心）。
// 未启用：enable-setup（access token 通道）拉 QR → 输入动态码 enable-confirm → 恢复码一次性展示（形态移植 MfaChallengePage）。
// 已启用：危险确认 → TOTP/恢复码再验证 → disable；后端契约 disable 成功即全 session 撤销，主动登出对齐改密先例。
import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ShieldCheck, ShieldOff, AlertCircle, Copy } from 'lucide-react';
import { Modal, useUI } from './UIComponents';
import { useMfaEnableSetup, useMfaEnableConfirm, useMfaDisable } from '../api/queries';
import { errMsg } from '../utils';

type Phase = 'idle' | 'setup' | 'codes' | 'disable';

interface MfaSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 当前用户 2FA 状态（App 层 useMe 数据透传；enable-confirm onSuccess invalidate ['auth','me'] 后自动更新） */
  twoFactorEnabled: boolean;
}

const MfaSettingsModal: React.FC<MfaSettingsModalProps> = ({ isOpen, onClose, twoFactorEnabled }) => {
  const { toast, confirm } = useUI();
  const [phase, setPhase] = useState<Phase>('idle');
  const [mode, setMode] = useState<'totp' | 'recovery'>('totp');
  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [error, setError] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  // 打开即重置内部态（render 期比较 prev 模式，react-hooks v7 禁 effect 内同步 setState）
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setPhase('idle');
      setMode('totp');
      setCode('');
      setConfirmCode('');
      setError('');
      setRecoveryCodes([]);
    }
  }

  const setupQuery = useMfaEnableSetup(isOpen && phase === 'setup');
  const enableConfirm = useMfaEnableConfirm();
  const disableMutation = useMfaDisable();

  // ─── 启用流：enable-confirm → 恢复码一次性展示 ───────────────
  const handleEnableConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    // enable-confirm 契约:secret 客户端暂存回传(对齐挑战页 confirmMfaSetup 形状,后端无状态)
    const secret = setupQuery.data?.secret;
    if (!secret) {
      setError('绑定信息缺失，请重新打开弹窗');
      return;
    }
    try {
      const { recoveryCodes: codes } = await enableConfirm.mutateAsync({ secret, token: confirmCode });
      setRecoveryCodes(codes);
      setPhase('codes');
    } catch (err) {
      setError(errMsg(err, '验证码错误，请重试'));
    }
  };

  // ─── 停用流：TOTP/恢复码再验证 → disable（成功即被登出）─────
  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const body = mode === 'totp' ? { token: code } : { recoveryCode: code };
    try {
      await disableMutation.mutateAsync(body);
      // hook onSuccess 已清 token + 清缓存 + 跳 /login；toast 挂全局 UIProvider，跳转后仍可见
      toast('success', '已关闭两步验证', '已在所有设备退出登录');
    } catch (err) {
      setError(errMsg(err, '验证失败，请重试'));
    }
  };

  // ─── 停用入口：危险确认（confirm 组件先例）→ 进入再验证面板 ───
  const handleStartDisable = () => {
    confirm({
      title: '关闭两步验证',
      message: '关闭后将清除验证器绑定并作废全部恢复码，且会在所有设备退出登录。确定继续？',
      variant: 'danger',
      onConfirm: () => {
        setPhase('disable');
        setMode('totp');
        setCode('');
        setError('');
      },
    });
  };

  // ─── 关闭守卫（批16 code-review finderA#2）：codes 阶段误触 X/遮罩/ESC = 唯一凭证永久丢失
  // （后端只存 hash,前端 state 随关闭重置,无再展示途径）→ 拦截走二次确认;「我已保存」按钮是显式声明,直通 onClose
  const handleClose = () => {
    if (phase === 'codes') {
      confirm({
        title: '保存恢复码',
        message: '恢复码仅展示这一次，关闭后无法再次查看。确认已妥善保存？',
        variant: 'danger',
        onConfirm: onClose,
      });
      return;
    }
    onClose();
  };

  // ─── 面板内容 ────────────────────────────────────────────────
  let body: React.ReactNode;
  if (phase === 'setup') {
    if (setupQuery.isError) {
      // access token 过期由 client 层 refresh 自救；此处兜底其余错误（重开弹窗可重拉）
      body = (
        <div className="space-y-5">
          <div className="flex items-center gap-2 text-rose-400 text-xs bg-rose-500/10 p-3 rounded-lg border border-rose-500/20">
            <AlertCircle size={14} />
            {errMsg(setupQuery.error, '绑定信息获取失败，请关闭弹窗后重试')}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full border border-white/10 hover:bg-slate-800 text-slate-200 font-medium py-3 rounded-xl transition-colors"
          >
            关闭
          </button>
        </div>
      );
    } else if (!setupQuery.data) {
      // isPending（含理论缝隙态）一律加载提示，绝不渲染绑定表单（同挑战页 review F3 分支）
      body = <p className="py-6 text-center text-sm text-slate-400">正在获取绑定信息…</p>;
    } else {
      body = (
        <form onSubmit={handleEnableConfirm} className="space-y-5">
          <p className="text-sm text-slate-400">使用验证器 App 扫描二维码，或手动输入密钥，然后输入 6 位动态码完成启用。</p>
          <div className="flex justify-center">
            <div className="bg-white p-3 rounded-2xl">
              <QRCodeSVG value={setupQuery.data.otpauthUri} size={168} level="M" marginSize={2} bgColor="#ffffff" fgColor="#0f172a" title="扫描绑定两步验证" />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider ml-1">手动输入密钥</label>
            <div className="bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-slate-300 text-center font-mono text-sm break-all select-all">
              {setupQuery.data.secret}
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider ml-1">验证码确认</label>
            <input
              type="text"
              inputMode="numeric"
              name="one-time-code"
              autoComplete="one-time-code"
              aria-label="验证码确认"
              maxLength={6}
              value={confirmCode}
              onChange={(e) => setConfirmCode(e.target.value)}
              className="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-white text-center text-2xl tracking-[0.5em] focus:ring-2 focus:ring-blue-600/50 outline-none"
              placeholder="000000"
            />
          </div>
          {error && (
            <div className="flex items-center gap-2 text-rose-400 text-xs bg-rose-500/10 p-3 rounded-lg border border-rose-500/20">
              <AlertCircle size={14} />
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={enableConfirm.isPending || confirmCode.length === 0}
            className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-70 disabled:cursor-not-allowed text-white font-medium py-3.5 rounded-xl transition-all border border-white/10"
          >
            确认启用
          </button>
        </form>
      );
    }
  } else if (phase === 'codes') {
    body = (
      <div className="space-y-5">
        <div>
          <h3 className="text-lg font-bold text-white mb-1">请保存恢复码</h3>
          <p className="text-xs text-slate-400">每个恢复码仅可使用一次，且不会再次显示。丢失验证器时可用于登录或关闭两步验证。</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {recoveryCodes.map((c) => (
            <div key={c} className="bg-slate-950/50 border border-white/10 rounded-lg px-3 py-2 text-slate-200 font-mono text-sm text-center">
              {c}
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(recoveryCodes.join('\n'));
              toast('success', '已复制', '恢复码已复制到剪贴板');
            } catch {
              toast('error', '复制失败', '请手动选中恢复码复制');
            }
          }}
          className="w-full border border-white/10 hover:bg-slate-800 text-slate-200 font-medium py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
        >
          <Copy size={16} /> 复制全部
        </button>
        <button
          type="button"
          onClick={onClose}
          className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-medium py-3.5 rounded-xl transition-all border border-white/10"
        >
          我已保存，完成
        </button>
      </div>
    );
  } else if (phase === 'disable') {
    body = (
      <form onSubmit={handleDisable} className="space-y-5">
        <div className="flex rounded-xl bg-slate-950/50 border border-white/10 p-1 gap-1">
          <button
            type="button"
            onClick={() => { setMode('totp'); setCode(''); setError(''); }}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${mode === 'totp' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
          >
            动态验证码
          </button>
          <button
            type="button"
            onClick={() => { setMode('recovery'); setCode(''); setError(''); }}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${mode === 'recovery' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
          >
            恢复码
          </button>
        </div>

        {mode === 'totp' ? (
          <input
            type="text"
            inputMode="numeric"
            name="one-time-code"
            autoComplete="one-time-code"
            aria-label="动态验证码"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-white text-center text-2xl tracking-[0.5em] placeholder:text-slate-600 focus:ring-2 focus:ring-blue-600/50 outline-none"
            placeholder="000000"
          />
        ) : (
          <input
            type="text"
            name="recovery-code"
            autoComplete="off"
            aria-label="恢复码"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full bg-slate-950/50 border border-white/10 rounded-xl px-4 py-3 text-white text-center font-mono focus:ring-2 focus:ring-blue-600/50 outline-none"
            placeholder="XXXXX-XXXXX"
          />
        )}

        {error && (
          <div className="flex items-center gap-2 text-rose-400 text-xs bg-rose-500/10 p-3 rounded-lg border border-rose-500/20">
            <AlertCircle size={14} />
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={disableMutation.isPending || code.length === 0}
          className="w-full bg-rose-600 hover:bg-rose-500 disabled:opacity-70 disabled:cursor-not-allowed text-white font-medium py-3.5 rounded-xl transition-all border border-white/10"
        >
          确认关闭
        </button>
      </form>
    );
  } else {
    body = (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <div className={`p-3 rounded-xl ${twoFactorEnabled ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-500/10 text-slate-400'}`}>
            {twoFactorEnabled ? <ShieldCheck size={24} /> : <ShieldOff size={24} />}
          </div>
          <div>
            <h3 className="text-base font-bold text-white">{twoFactorEnabled ? '已开启两步验证' : '未开启两步验证'}</h3>
            <p className="text-xs text-slate-400 mt-1">
              {twoFactorEnabled
                ? '登录时需输入验证器动态码，可用恢复码替代。'
                : '开启后登录需输入验证器动态码，防止密码泄露后被盗登录。'}
            </p>
          </div>
        </div>
        {twoFactorEnabled ? (
          <button
            type="button"
            onClick={handleStartDisable}
            className="w-full bg-rose-600/90 hover:bg-rose-500 text-white font-medium py-3 rounded-xl transition-all border border-white/10"
          >
            关闭两步验证
          </button>
        ) : (
          <button
            type="button"
            onClick={() => { setPhase('setup'); setError(''); }}
            className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-medium py-3 rounded-xl transition-all border border-white/10"
          >
            开启两步验证
          </button>
        )}
      </div>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} className="max-w-md">
      <div className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <ShieldCheck className="text-blue-400" size={18} />
          <h2 className="text-lg font-bold text-white">两步验证</h2>
        </div>
        {body}
      </div>
    </Modal>
  );
};

export default MfaSettingsModal;
