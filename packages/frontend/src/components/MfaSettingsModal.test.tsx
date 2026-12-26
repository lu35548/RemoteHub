// packages/frontend/src/components/MfaSettingsModal.test.tsx
// 票 #57 批16：两步验证自助管理弹窗——启用流（setup→恢复码）与停用流（危险确认→再验证→登出提示）的行为锁
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { UIProvider } from './UIComponents';
import MfaSettingsModal from './MfaSettingsModal';

const { state } = vi.hoisted(() => ({
  state: {
    setupData: undefined as { secret: string; otpauthUri: string } | undefined,
    setupError: null as { error?: { code?: string; message?: string } } | null,
    setupPending: false,
    enableConfirm: vi.fn(),
    disable: vi.fn(),
  },
}));

vi.mock('../api/queries', () => ({
  useMfaEnableSetup: () => ({
    data: state.setupData,
    isPending: state.setupPending,
    isError: !!state.setupError,
    error: state.setupError,
  }),
  useMfaEnableConfirm: () => ({ mutateAsync: state.enableConfirm, isPending: false }),
  useMfaDisable: () => ({ mutateAsync: state.disable, isPending: false }),
}));

const SETUP_DATA = {
  secret: 'JBSWY3DPEHPK3PXP',
  otpauthUri: 'otpauth://totp/RemoteHub:mfauser?secret=JBSWY3DPEHPK3PXP',
};
const CODES = Array.from({ length: 10 }, (_, i) => `CODE${i}-XXXXX`);

function renderModal(props: Partial<Parameters<typeof MfaSettingsModal>[0]> = {}) {
  const onClose = vi.fn();
  render(
    <UIProvider>
      <MfaSettingsModal isOpen onClose={onClose} twoFactorEnabled={false} {...props} />
    </UIProvider>,
  );
  return { onClose };
}

describe('MfaSettingsModal（票 #57）', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.setupData = undefined;
    state.setupError = null;
    state.setupPending = false;
  });

  it('未启用 idle：状态说明 + 开启入口', () => {
    renderModal();
    expect(screen.getByText('未开启两步验证')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '开启两步验证' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '关闭两步验证' })).not.toBeInTheDocument();
  });

  it('已启用 idle：状态说明 + 关闭入口（不渲染开启路径）', () => {
    renderModal({ twoFactorEnabled: true });
    expect(screen.getByText('已开启两步验证')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '关闭两步验证' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '开启两步验证' })).not.toBeInTheDocument();
  });

  it('点击开启 → setup 面板：QR svg + secret + 确认输入', () => {
    state.setupData = SETUP_DATA;
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: '开启两步验证' }));
    expect(document.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    expect(screen.getByLabelText('验证码确认')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '确认启用' })).toBeInTheDocument();
  });

  it('setup 数据未到 → 加载提示，不渲染绑定表单（review F3 同款分支）', () => {
    state.setupPending = true;
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: '开启两步验证' }));
    expect(screen.getByText('正在获取绑定信息…')).toBeInTheDocument();
    expect(screen.queryByLabelText('验证码确认')).not.toBeInTheDocument();
  });

  it('setup 拉取失败 → 兜底错误 + 关闭按钮', () => {
    state.setupError = { error: { code: 'SYS_001', message: '服务器内部错误' } };
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: '开启两步验证' }));
    expect(screen.getByText('服务器内部错误')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '关闭' })).toBeInTheDocument();
  });

  it('enable-confirm 契约({secret, token}) → 恢复码一次性展示（10 组）', async () => {
    state.setupData = SETUP_DATA;
    state.enableConfirm.mockResolvedValue({ recoveryCodes: CODES });
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: '开启两步验证' }));
    fireEvent.change(screen.getByLabelText('验证码确认'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: '确认启用' }));
    await waitFor(() => {
      expect(state.enableConfirm).toHaveBeenCalledWith({ secret: 'JBSWY3DPEHPK3PXP', token: '654321' });
      expect(screen.getByText('请保存恢复码')).toBeInTheDocument();
    });
    for (const c of CODES) expect(screen.getByText(c)).toBeInTheDocument();
  });

  it('codes 阶段点遮罩关闭 → 二次确认拦截(恢复码唯一性守卫);确认后才真关', async () => {
    state.setupData = SETUP_DATA;
    state.enableConfirm.mockResolvedValue({ recoveryCodes: CODES });
    const { onClose } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: '开启两步验证' }));
    fireEvent.change(screen.getByLabelText('验证码确认'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: '确认启用' }));
    await waitFor(() => expect(screen.getByText('请保存恢复码')).toBeInTheDocument());
    // 遮罩点击(Modal 背景 onClick=onClose prop)被 handleClose 拦截:不关,先弹确认
    fireEvent.click(document.querySelector('body > div.fixed.inset-0')!);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('恢复码仅展示这一次，关闭后无法再次查看。确认已妥善保存？')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('enable-confirm 失败 → 内联错误停留 setup 面板可重试', async () => {
    state.setupData = SETUP_DATA;
    state.enableConfirm.mockRejectedValue({ error: { code: 'MFA_001', message: '动态验证码错误' } });
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: '开启两步验证' }));
    fireEvent.change(screen.getByLabelText('验证码确认'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: '确认启用' }));
    await waitFor(() => {
      expect(screen.getByText('动态验证码错误')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('验证码确认')).toBeInTheDocument();
  });

  it('「我已保存，完成」→ onClose（恢复码一次性展示后关闭）', async () => {
    state.setupData = SETUP_DATA;
    state.enableConfirm.mockResolvedValue({ recoveryCodes: CODES });
    const { onClose } = renderModal();
    fireEvent.click(screen.getByRole('button', { name: '开启两步验证' }));
    fireEvent.change(screen.getByLabelText('验证码确认'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: '确认启用' }));
    fireEvent.click(await screen.findByRole('button', { name: '我已保存，完成' }));
    expect(onClose).toHaveBeenCalled();
  });

  // ── 停用流：危险确认 → TOTP/恢复码再验证 → disable ──
  it('关闭入口 → 危险确认文案在位 → 确认后进入再验证面板', () => {
    renderModal({ twoFactorEnabled: true });
    fireEvent.click(screen.getByRole('button', { name: '关闭两步验证' }));
    expect(screen.getByText('关闭后将清除验证器绑定并作废全部恢复码，且会在所有设备退出登录。确定继续？')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    expect(screen.getByLabelText('动态验证码')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '确认关闭' })).toBeInTheDocument();
  });

  it('停用流 TOTP 提交 → disable({token}) → 「已在所有设备退出登录」toast', async () => {
    state.disable.mockResolvedValue({});
    renderModal({ twoFactorEnabled: true });
    fireEvent.click(screen.getByRole('button', { name: '关闭两步验证' }));
    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    fireEvent.change(screen.getByLabelText('动态验证码'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: '确认关闭' }));
    await waitFor(() => {
      expect(state.disable).toHaveBeenCalledWith({ token: '123456' });
      expect(screen.getByText('已在所有设备退出登录')).toBeInTheDocument();
    });
  });

  it('停用流恢复码模式 → disable({recoveryCode})', async () => {
    state.disable.mockResolvedValue({});
    renderModal({ twoFactorEnabled: true });
    fireEvent.click(screen.getByRole('button', { name: '关闭两步验证' }));
    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    fireEvent.click(screen.getByRole('button', { name: '恢复码' }));
    fireEvent.change(screen.getByLabelText('恢复码'), { target: { value: 'ABCDE-FGHJK' } });
    fireEvent.click(screen.getByRole('button', { name: '确认关闭' }));
    await waitFor(() => {
      expect(state.disable).toHaveBeenCalledWith({ recoveryCode: 'ABCDE-FGHJK' });
    });
  });

  it('disable 失败 → 内联错误停留面板，不出现登出提示', async () => {
    state.disable.mockRejectedValue({ error: { code: 'MFA_001', message: '动态验证码或恢复码错误' } });
    renderModal({ twoFactorEnabled: true });
    fireEvent.click(screen.getByRole('button', { name: '关闭两步验证' }));
    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    fireEvent.change(screen.getByLabelText('动态验证码'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: '确认关闭' }));
    await waitFor(() => {
      expect(screen.getByText('动态验证码或恢复码错误')).toBeInTheDocument();
    });
    expect(screen.queryByText('已在所有设备退出登录')).not.toBeInTheDocument();
  });
});
