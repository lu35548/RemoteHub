// packages/frontend/src/api/client.test.ts
// 票 #31 review 修复：2FA 通道层回归锁——
// F4① mfaRequest Authorization 注入挑战 token（非全局 access token）
// F4② mfaRequest 401 直抛 ApiErrorResponse、不触发 /auth/refresh
// F4③ useLogin mfaPending 分支不 setAccessToken（spec L138「单密码拿不到 access token」前端半边）
// F1  useMfaSetup 幂等性用例随 hook 砍除（#67fe）
// 测试策略：client/queries 走真身，全局 fetch stub 按 client.ts 真实运行时形状造（res.status/ok/json）。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { API_BASE, mfaRequest, setAccessToken, getAccessToken, refreshAccessToken } from './client';
import { setMfaPending } from './mfaPending';
import { useLogin } from './queries';

let fetchMock: ReturnType<typeof vi.fn>;

/** client.ts 运行时消费形状：res.status / res.ok / res.json() */
function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

/** useMutation/useQuery 需要 QueryClientProvider 上下文（.ts 文件无 JSX，走 createElement） */
function queryWrapper() {
  const client = new QueryClient();
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client }, children);
  };
}

beforeEach(() => {
  setMfaPending(null);
  setAccessToken(null);
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('mfaRequest 通道语义（票 #31 review F4）', () => {
  it('① Authorization 注入 mfaPending 的挑战 token，而非全局 access token', async () => {
    setMfaPending({ mfaPending: true, mfaStage: 'verify', mfaToken: 'mfa-challenge-token' });
    setAccessToken('global-access-token'); // 全局 token 同时在场——通道仍必须用挑战 token
    fetchMock.mockResolvedValue(jsonResponse({ success: true, data: { ok: true } }));

    await mfaRequest('POST', '/auth/mfa/verify', { token: '123456' });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${API_BASE}/auth/mfa/verify`);
    expect(init.headers['Authorization']).toBe('Bearer mfa-challenge-token');
  });

  it('② 401 直抛 ApiErrorResponse，不触发 refresh（fetch 仅一次）', async () => {
    setMfaPending({ mfaPending: true, mfaStage: 'verify', mfaToken: 'expired-token' });
    const errBody = {
      success: false,
      error: { code: 'MFA_002', message: '多因素认证令牌无效或已过期' },
    };
    fetchMock.mockResolvedValue(jsonResponse(errBody, 401));

    // 通用通道 401 会先 ensureRefreshed 再重试/强制登出；通道语义要求直抛（挑战过期是预期路径）
    await expect(mfaRequest('POST', '/auth/mfa/verify', { token: '123456' })).rejects.toEqual(errBody);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const urls = fetchMock.mock.calls.map((c) => c[0]);
    expect(urls.every((u) => !String(u).includes('/auth/refresh'))).toBe(true);
  });
});

describe('useLogin access token 门禁（spec L138 前端半边，review F4）', () => {
  it('mfaPending 响应（无 accessToken 字段）→ 不 setAccessToken', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        success: true,
        data: { mfaPending: true, mfaStage: 'verify', mfaToken: 'mt' },
      }),
    );
    const { result } = renderHook(() => useLogin(), { wrapper: queryWrapper() });
    act(() => {
      result.current.mutate({ username: 'u', password: 'p' });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    // 单密码登录只拿到挑战票，绝不能落内存 access token
    expect(getAccessToken()).toBeNull();
  });

  it('对照：登录成功响应（含 accessToken）→ setAccessToken 生效', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        success: true,
        data: { accessToken: 'at-123', user: { id: 'u1', nickname: '管理员' } },
      }),
    );
    const { result } = renderHook(() => useLogin(), { wrapper: queryWrapper() });
    act(() => {
      result.current.mutate({ username: 'u', password: 'p' });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(getAccessToken()).toBe('at-123');
  });
});

// ── #62 refresh 首访静默/过期态行为不变 ──
// 首访（无 token 无提示位）跳过注定 401 的 refresh 请求 → 浏览器网络层 console 零噪音;
// 有 token（过期态）或有提示位（刷新页恢复）照常请求,真过期登出流程不变
describe('#62 refreshAccessToken 首访门控', () => {
  const HINT_KEY = 'rh_session_hint';

  it('首访态（无 token 无提示位）→ 不发请求直接返回 null（console 静默）', async () => {
    localStorage.removeItem(HINT_KEY);
    setAccessToken(null);

    const result = await refreshAccessToken();

    expect(result).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('过期态（有 token）→ 照常发 refresh,401 → 清 token（登出流程不变）', async () => {
    setAccessToken('expired-token');
    fetchMock.mockResolvedValue(jsonResponse({ success: false, error: { code: 'AUTH_003', message: '会话已过期' } }, 401));

    const result = await refreshAccessToken();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${API_BASE}/auth/refresh`);
    expect(result).toBeNull();
    expect(getAccessToken()).toBeNull();
    // 刷新失败清提示位:后续访问不再发起注定失败的请求
    expect(localStorage.getItem(HINT_KEY)).toBeNull();
  });

  it('刷新页恢复态（无 token 有提示位）→ 照常发 refresh,成功恢复 token', async () => {
    localStorage.setItem(HINT_KEY, '1');
    fetchMock.mockResolvedValue(
      jsonResponse({ success: true, data: { accessToken: 'restored-token' } }),
    );

    const result = await refreshAccessToken();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toBe('restored-token');
    expect(getAccessToken()).toBe('restored-token');
    expect(localStorage.getItem(HINT_KEY)).toBe('1');
  });
});
