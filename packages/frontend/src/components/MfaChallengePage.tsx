// packages/frontend/src/components/MfaChallengePage.tsx
// 票 #31：/mfa 挑战页——二段验证（TOTP/恢复码双 tab）。
// 票 #67fe：后端砍挑战流 setup/confirm 端点（绑定流迁账号管理弹窗 enable-setup/enable-confirm），
// mfaStage:'setup' 态已无制造通道，setup/confirm/恢复码展示分支同步砍除。
// mfaPending 为纯内存态：本页无 pending 直接弹回 /login（刷新即重走密码）。
import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ShieldCheck, AlertCircle } from 'lucide-react';
import { useUI } from './UIComponents';
import { useMfaVerify } from '../api/queries';
import { setMfaPending, getMfaPending } from '../api/mfaPending';
import { errMsg } from '../utils';
import type { ApiErrorResponse } from '@remotehub/shared';

/** ApiErrorResponse → error.code 提取（非标准形状回落空串） */
function errCode(err: unknown): string {
  return (err as ApiErrorResponse)?.error?.code ?? '';
}

const MfaChallengePage: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useUI();
  const pending = getMfaPending();

  const [mode, setMode] = useState<'totp' | 'recovery'>('totp');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const verifyMutation = useMfaVerify();

  if (!pending) {
    return <Navigate to="/login" replace />;
  }

  // ─── 二段验证（stage=verify）──────────────────────────────────
  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const body = mode === 'totp' ? { token: code } : { recoveryCode: code };
    try {
      const result = await verifyMutation.mutateAsync(body);
      setMfaPending(null);
      toast('success', '欢迎回来', `${result.user.nickname}，验证成功`);
      navigate('/');
    } catch (err) {
      if (errCode(err) === 'MFA_002') {
        // 挑战 token 无效/过期 → 清态回登录（不进 client 的 refresh 强制登出逻辑）
        setMfaPending(null);
        navigate('/login');
        return;
      }
      setError(errMsg(err, '验证失败，请重试'));
    }
  };

  const challengeForm = (
    <form onSubmit={handleVerify} className="space-y-5">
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
          autoFocus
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
        disabled={verifyMutation.isPending || code.length === 0}
        className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-70 disabled:cursor-not-allowed text-white font-medium py-3.5 rounded-xl transition-all border border-white/10"
      >
        验证并登录
      </button>
    </form>
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute -top-[10%] -left-[10%] w-[40%] h-[40%] bg-blue-600/20 rounded-full blur-[120px] animate-pulse-slow" />
      </div>
      <div className="w-full max-w-md relative z-10 px-4">
        <div className="glass-panel rounded-3xl shadow-2xl p-8 animate-in fade-in-up duration-500">
          <div className="flex flex-col items-center mb-6">
            <div className="w-14 h-14 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-900/50 mb-3 ring-1 ring-white/20">
              <ShieldCheck className="text-white w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight">双因素验证</h1>
            <p className="text-slate-400 text-xs mt-1.5">输入验证器中的动态码完成登录</p>
          </div>
          {challengeForm}
        </div>
      </div>
    </div>
  );
};

export default MfaChallengePage;
