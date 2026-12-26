// packages/frontend/src/components/MfaChallengePage.test.tsx
// 票 #31：/mfa 挑战页——二段验证（TOTP/恢复码双 tab）与错误分路的行为锁。
// 票 #67fe：setup/confirm 绑定流随后端砍除，setup 用例删除，verify 用例全保留。
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { UIProvider } from './UIComponents';
import MfaChallengePage from './MfaChallengePage';
import { setMfaPending, getMfaPending } from '../api/mfaPending';

const { state } = vi.hoisted(() => ({
  state: {
    verify: vi.fn(),
  },
}));

vi.mock('../api/queries', () => ({
  useMfaVerify: () => ({ mutateAsync: state.verify, isPending: false }),
}));

function Probe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
}

function renderPage(entry = '/mfa') {
  return render(
    <UIProvider>
      <MemoryRouter initialEntries={[entry]}>
        <Probe />
        <Routes>
          <Route path="/mfa" element={<MfaChallengePage />} />
          <Route path="/login" element={<div>登录页占位</div>} />
          <Route path="/" element={<div>主界面占位</div>} />
        </Routes>
      </MemoryRouter>
    </UIProvider>,
  );
}

describe('MfaChallengePage（票 #31）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setMfaPending(null);
  });

  it('无 mfaPending → 重定向 /login（内存态不持久，刷新重走密码）', () => {
    renderPage();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });

  it('stage=verify：TOTP 提交 → verify({token}) 成功 → 跳 /', async () => {
    setMfaPending({ mfaPending: true, mfaStage: 'verify', mfaToken: 'mt' });
    state.verify.mockResolvedValue({ accessToken: 'at', user: { nickname: '管理员' } });
    renderPage();
    const input = screen.getByLabelText('动态验证码');
    fireEvent.change(input, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: '验证并登录' }));
    await waitFor(() => {
      expect(state.verify).toHaveBeenCalledWith({ token: '123456' });
    });
    await waitFor(() => {
      expect(screen.getByText('欢迎回来')).toBeInTheDocument();
      expect(screen.getByTestId('location')).toHaveTextContent('/');
    });
  });

  it('恢复码 tab 切换 → verify({recoveryCode})', async () => {
    setMfaPending({ mfaPending: true, mfaStage: 'verify', mfaToken: 'mt' });
    state.verify.mockResolvedValue({ accessToken: 'at', user: { nickname: '测试' } });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: '恢复码' }));
    const input = screen.getByLabelText('恢复码');
    fireEvent.change(input, { target: { value: 'ABCDE-FGHJK' } });
    fireEvent.click(screen.getByRole('button', { name: '验证并登录' }));
    await waitFor(() => {
      expect(state.verify).toHaveBeenCalledWith({ recoveryCode: 'ABCDE-FGHJK' });
      expect(screen.getByTestId('location')).toHaveTextContent('/');
    });
  });

  it('MFA_001 → 内联错误，停留原页', async () => {
    setMfaPending({ mfaPending: true, mfaStage: 'verify', mfaToken: 'mt' });
    state.verify.mockRejectedValue({ error: { code: 'MFA_001', message: '动态验证码或恢复码错误' } });
    renderPage();
    fireEvent.change(screen.getByLabelText('动态验证码'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: '验证并登录' }));
    await waitFor(() => {
      expect(screen.getByText('动态验证码或恢复码错误')).toBeInTheDocument();
    });
    expect(screen.getByTestId('location')).toHaveTextContent('/mfa');
  });

  it('MFA_002 → 清 pending + 跳 /login（挑战 token 过期重走密码）', async () => {
    setMfaPending({ mfaPending: true, mfaStage: 'verify', mfaToken: 'mt' });
    state.verify.mockRejectedValue({ error: { code: 'MFA_002', message: '多因素认证令牌无效或已过期' } });
    renderPage();
    fireEvent.change(screen.getByLabelText('动态验证码'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: '验证并登录' }));
    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/login');
      expect(getMfaPending()).toBeNull();
    });
  });
});

describe('a11y：input name/autocomplete（#49）', () => {
  it('动态码 autoComplete=one-time-code', () => {
    setMfaPending({ mfaPending: true, mfaStage: 'verify', mfaToken: 'mt' });
    renderPage();
    expect(screen.getByLabelText('动态验证码')).toHaveAttribute('autocomplete', 'one-time-code');
    const totpInput = screen.getByLabelText('动态验证码');
    expect(totpInput).toHaveAttribute('name', 'one-time-code');
  });
});
