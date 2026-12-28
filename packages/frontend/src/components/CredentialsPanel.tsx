import React from 'react';
import { Plus, KeyRound } from 'lucide-react';
import type { CredentialDetail } from '@remotehub/shared';
import { CREDENTIAL_TYPE_META } from '@remotehub/shared';
import { CREDENTIAL_TYPE_ICONS } from '../constants';
import { formatTime } from '../utils';

// ─── 项目容器页凭据 tab 面板（任务 3.1，AC14）───
// 列表宿主 = 通用凭据（connectionId 为空；附加凭据在连接卡片 chip 行，spec §6.1/6.2）。
// 交互基准 prototypes/credential-ui.html renderCredTable：toolbar 说明文案 + 表格（类型/名称/挂靠/更新/操作）。

interface CredentialsPanelProps {
  /** App 已拉取的项目全部凭据（面板内过滤通用凭据；chip 行数据同源分派） */
  credentials: CredentialDetail[];
  canEdit: boolean;
  isLoading?: boolean;
  /** 行点击 → App 拉 detail 后开二级凭据 Modal（编辑/删除入口在 Modal 内） */
  onOpenCredential: (c: CredentialDetail) => void;
  onCreate: () => void;
}

const CredentialsPanel: React.FC<CredentialsPanelProps> = ({
  credentials, canEdit, isLoading, onOpenCredential, onCreate,
}) => {
  const generalCredentials = credentials.filter((c) => !c.connectionId);

  return (
    <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex items-center gap-3 mb-4">
        <span className="text-[11px] text-slate-500">
          项目内通用凭据（挂靠项目、不专属某条连接；连接专属凭据见各连接卡片 chips）
        </span>
        <span className="flex-1" />
        {canEdit && (
          <button
            type="button"
            onClick={onCreate}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-all shadow-lg shadow-blue-900/20 active:scale-95"
          >
            <Plus size={14} /> 新建凭据
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="border border-white/10 rounded-xl overflow-hidden bg-slate-950/60">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="px-4 py-4 border-b border-white/5 last:border-b-0">
              <div className="h-4 bg-white/10 rounded animate-pulse" style={{ width: `${55 + i * 12}%` }} />
            </div>
          ))}
        </div>
      ) : generalCredentials.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-500">
          <div className="w-20 h-20 bg-slate-900/50 border border-slate-800 rounded-full flex items-center justify-center mb-5">
            <KeyRound size={32} className="opacity-30" />
          </div>
          <p className="text-base font-medium text-slate-400">暂无通用凭据</p>
          <p className="text-xs opacity-70 mt-2">
            {canEdit ? '点击右上角「新建凭据」开始添加' : 'editor 及以上角色可添加通用凭据'}
          </p>
        </div>
      ) : (
        <div className="border border-white/10 rounded-xl overflow-hidden overflow-x-auto bg-slate-950/60">
          <table className="min-w-full divide-y divide-white/5">
            <thead>
              <tr>
                {['类型', '名称', '挂靠', '更新时间', ''].map((h, i) => (
                  <th key={i} className={`px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider ${i === 4 ? 'text-right' : 'text-left'}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {generalCredentials.map((c) => {
                const Icon = CREDENTIAL_TYPE_ICONS[c.type];
                return (
                  <tr
                    key={c.id}
                    onClick={() => onOpenCredential(c)}
                    className="hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-800/70 border border-white/10 text-[11px] text-slate-300">
                        <Icon size={12} /> {CREDENTIAL_TYPE_META[c.type].label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-slate-800 border border-white/10 flex items-center justify-center text-slate-400 flex-shrink-0">
                          <Icon size={14} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-100 truncate">{c.label}</span>
                          {c.notes && <span className="block text-[11px] text-slate-500 truncate max-w-[260px]">{c.notes}</span>}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {/* 凭据 tab 恒列通用凭据（spec AC14），挂靠徽章恒值（与原型 cred-table 一致） */}
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-[10px] text-indigo-300 whitespace-nowrap">
                        项目通用
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatTime(c.updatedAt)}
                      <span className="block text-[10px] mt-0.5">{c.updatedBy.nickname}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onOpenCredential(c); }}
                        className="px-2.5 py-1 text-[11px] text-slate-400 hover:text-white hover:bg-white/10 rounded-md transition-colors"
                      >
                        查看
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default CredentialsPanel;
