// 票 #58：v1 迁移的 RDP 本地四函数（isRdpConfigured/markRdpConfigured/downloadRdpFile/
// generateRdpRegistryFile）随 Zap「配置直连」死链路砍除；downloadBlob 保留（CSV 导出/
// launch rdp_file/备份下载共用）。
import type { ApiErrorResponse } from '@remotehub/shared';

/** 浏览器保存 blob（csv/rdp_file/备份共用）：a[download] 触发后回收 objectURL */
export const downloadBlob = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

/** 使用率色档：<75 绿 / ≥75 黄 / ≥90 红（admin 仪表盘进度条两档阈值） */
export const usageTier = (pct: number): string =>
  pct >= 90 ? 'bg-red-500' : pct >= 75 ? 'bg-yellow-500' : 'bg-green-500';

/** uptime 秒 → 人性化「x天x时x分」（前导零段省略） */
export const formatUptime = (seconds: number): string => {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}天${h}时${m}分`;
  if (h > 0) return `${h}时${m}分`;
  return `${m}分`;
};

// API 错误消息提取（UserManagementModal/AdminDashboardPage 共用）：业务错误显示后端中文消息
// （client 抛 ApiErrorResponse 形状），其余（网络异常/内部 Error 均为英文）一律中文兜底，不上英文 toast
export const errMsg = (e: unknown, fallback: string): string =>
  (e as ApiErrorResponse)?.error?.message || fallback;

/** 字节数 → 人类可读大小（凭据客户端包文件列表/超限提示共用）：<1KB 按 B、<1MB 按 KB、其余 MB（一位小数） */
export const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/** ISO 时间 → MM-DD HH:mm（admin 页共用）。手动拼装：toLocaleString 分隔符随 ICU 版本漂移（full-icu 为 /），注释口径 MM-DD 须确定性 */
export const formatTime = (iso: string): string => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
