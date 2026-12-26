import type { ApiResponse, ApiErrorResponse } from '@remotehub/shared';
import { getMfaPending } from './mfaPending.js';

/** API 前缀单一真相源（blob 导出等手动 fetch 场景共用，票 #23 review 收敛） */
export const API_BASE = '/api/v1';

// 401 时不应触发 refresh 的端点（仅认证入口自身；me/change-password 等过期恰恰需要 refresh，
// 不能按 /auth/ 前缀一刀切排除——否则 token 过期时 me 401 直接报错，App 侧还得兜底清 token）。
// 票 #31：mfa 三端点用 aud:'mfa' 挑战 token 走 mfaRequest 专用通道，401 由挑战页自行处理
// （过期 → 清 pending + 回登录页重走密码），不进通用 refresh/强制登出逻辑。
const NO_REFRESH_PATHS = ['/auth/login', '/auth/refresh', '/auth/logout', '/auth/register'];

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

// #62 会话提示位：httpOnly refresh cookie 前端不可读，localStorage 记「曾持有会话」。
// 首访（无内存 token 且无提示位）跳过 refresh——此时请求后端必回 401，浏览器网络层
// console 噪音即批 14 挂账主因；有 token 或有提示位（页面刷新恢复会话）照常 refresh，
// 真过期场景（有 token → 刷新 401 → 强制登出）行为不变。边界：localStorage 被单独清空
// 而 cookie 存活时跳过 refresh，用户需重新登录（罕见，降级可接受）。
const SESSION_HINT_KEY = 'rh_session_hint';

export function setAccessToken(token: string | null) {
  accessToken = token;
  // 提示位随 token 生命周期：登录/刷新成功置位；登出/刷新失败/强制登出清除
  if (token) {
    localStorage.setItem(SESSION_HINT_KEY, '1');
  } else {
    localStorage.removeItem(SESSION_HINT_KEY);
  }
}

export function getAccessToken() {
  return accessToken;
}

// 导出供 main.tsx bootstrap 复用（避免与此处重复实现 refresh fetch）
export async function refreshAccessToken(): Promise<string | null> {
  // #62 首访门控：从未登录过（无 token 无提示位）→ 跳过注定 401 的请求，console 静默
  if (!accessToken && !localStorage.getItem(SESSION_HINT_KEY)) return null;
  try {
    const res = await fetch('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) {
      setAccessToken(null);
      return null;
    }
    const body: ApiResponse<{ accessToken: string }> = await res.json();
    setAccessToken(body.data.accessToken);
    return body.data.accessToken;
  } catch {
    setAccessToken(null);
    return null;
  }
}

export async function ensureRefreshed(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = refreshAccessToken();
  const token = await refreshPromise;
  refreshPromise = null;
  return token;
}

export async function apiRequest<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include',
  });

  if (res.status === 401 && !NO_REFRESH_PATHS.includes(path)) {
    const newToken = await ensureRefreshed();
    if (newToken) {
      headers['Authorization'] = `Bearer ${newToken}`;
      const retryRes = await fetch(`${API_BASE}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'include',
      });
      if (retryRes.ok) {
        const retryBody: ApiResponse<T> = await retryRes.json();
        return retryBody.data;
      }
    }
    setAccessToken(null);
    window.location.href = '/login';
    throw new Error('Session expired');
  }

  if (!res.ok) {
    const err: ApiErrorResponse = await res.json();
    throw err;
  }

  const resBody: ApiResponse<T> = await res.json();
  return resBody.data;
}

/** 分页端点专用：返回完整响应体（含 pagination），不剥 data——分页 hooks 需要 total */
async function apiRequestRaw<T>(path: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (res.status === 401) {
    const newToken = await ensureRefreshed();
    if (newToken) {
      return apiRequestRaw<T>(path);
    }
    setAccessToken(null);
    window.location.href = '/login';
    throw new Error('Session expired');
  }

  if (!res.ok) {
    const err: ApiErrorResponse = await res.json();
    throw err;
  }

  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => apiRequest<T>('GET', path),
  getRaw: <T>(path: string) => apiRequestRaw<T>(path),
  post: <T>(path: string, body?: unknown) => apiRequest<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown) => apiRequest<T>('PATCH', path, body),
  delete: <T>(path: string) => apiRequest<T>('DELETE', path),
};

/**
 * 2FA 挑战专用请求通道（票 #31）：Authorization 带 aud:'mfa' 的挑战 token（非 access token），
 * 401 直接抛 ApiErrorResponse 不触发 refresh——挑战 token 过期属预期路径，
 * 由 MfaChallengePage 按错误码分路（MFA_002 → 回登录页重走密码）。
 */
export async function mfaRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body) headers['Content-Type'] = 'application/json';
  const mfaToken = getMfaPending()?.mfaToken;
  if (mfaToken) headers['Authorization'] = `Bearer ${mfaToken}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'include',
  });

  if (!res.ok) {
    const err: ApiErrorResponse = await res.json();
    throw err;
  }
  const resBody: ApiResponse<T> = await res.json();
  return resBody.data;
}
