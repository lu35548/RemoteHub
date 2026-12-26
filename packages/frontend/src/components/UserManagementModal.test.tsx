import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserListItem } from '@remotehub/shared';
import { MemoryRouter } from 'react-router-dom';
import { UIProvider } from './UIComponents';
import UserManagementModal from './UserManagementModal';

// queries 边界 mock（按运行时形状：useUsers → useQuery 结果，mutations → { mutateAsync }）
const { state } = vi.hoisted(() => ({
  state: {
    users: [] as UserListItem[],
    // #49 分页：total 独立于返回数组（page1 持 100 条但 total=105 的真实截断形状）
    usersTotal: 0,
    // #49 捕获 useUsers 的 page 实参（翻页 → hook 以新 page 重查的契约锁）
    lastUsersPage: undefined as number | undefined,
    createUser: vi.fn(),
    deleteUser: vi.fn(),
    changePassword: vi.fn(),
    resetLink: vi.fn(),
    mfaReset: vi.fn(),
  },
}));
vi.mock('../api/queries', () => ({
  useUsers: vi.fn((page: number) => {
    state.lastUsersPage = page;
    return {
      data: {
        data: state.users,
        pagination: { page, pageSize: 100, total: state.usersTotal > 0 ? state.usersTotal : state.users.length },
      },
    };
  }),
  useCreateUser: () => ({ mutateAsync: state.createUser, isPending: false }),
  useDeleteUser: () => ({ mutateAsync: state.deleteUser, isPending: false }),
  useChangePassword: () => ({ mutateAsync: state.changePassword, isPending: false }),
  useAdminResetLink: () => ({ mutateAsync: state.resetLink, isPending: false }),
  useAdminMfaReset: () => ({ mutateAsync: state.mfaReset, isPending: false }),
  // MfaSettingsModal（UserManagementModal 内渲染）消费的三 hook——factory 随 import 扩展（缺 key 炸 "No export defined on the mock"）
  useMfaEnableSetup: () => ({ data: undefined, isPending: false, isError: false, error: null }),
  useMfaEnableConfirm: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMfaDisable: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

// mock 按真实运行时形状造（backend listUsers select 输出：lastActiveAt string|null）
const userItem = (over: Partial<UserListItem> = {}): UserListItem => ({
  id: 'u2', username: 'zhangsan', nickname: '张三', role: 'user',
  isActive: true, lastActiveAt: null, createdAt: '2026-01-01T00:00:00Z',
  ...over,
});

const adminUser = userItem({
  id: 'u1', username: 'admin', nickname: '管理员', role: 'admin',
  lastActiveAt: '2026-08-27T10:00:00Z',
});

const renderModal = (props: Partial<Parameters<typeof UserManagementModal>[0]> = {}) =>
  render(
    <MemoryRouter>
      <UIProvider>
        <UserManagementModal
          isOpen
          onClose={vi.fn()}
          currentUser={adminUser}
          {...props}
        />
      </UIProvider>
    </MemoryRouter>,
  );

// v1 行为：admin 打开弹窗默认「个人中心」tab，切「人员管理 (Admin)」见列表
const openUsersTab = () => {
  fireEvent.click(screen.getByRole('button', { name: '人员管理 (Admin)' }));
};

describe('UserManagementModal（T7）', () => {
  beforeEach(() => {
    state.users = [];
    state.createUser.mockReset();
    state.deleteUser.mockReset();
    state.changePassword.mockReset();
    state.resetLink.mockReset();
    state.mfaReset.mockReset();
  });

  it('admin 渲染：双 tab + 个人资料卡（昵称/@用户名/角色徽章）+ 修改密码表单', () => {
    renderModal();

    expect(screen.getByText('账号管理')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '个人中心' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '人员管理 (Admin)' })).toBeInTheDocument();
    // 个人资料（v1：头像首字母/昵称/@username/role 徽章）
    expect(screen.getByText('管理员')).toBeInTheDocument();
    expect(screen.getByText('@admin')).toBeInTheDocument();
    expect(screen.getByText('ADMIN')).toBeInTheDocument();
    // #57 D1：个人中心两步验证区块 + 管理入口
    expect(screen.getByText('两步验证')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '管理' })).toBeInTheDocument();
    // 修改密码表单三输入 + 提交按钮
    expect(screen.getByLabelText('当前密码')).toBeInTheDocument();
    expect(screen.getByLabelText('新密码')).toBeInTheDocument();
    expect(screen.getByLabelText('确认新密码')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '更新密码' })).toBeInTheDocument();
  });

  it('非 admin：仅个人中心 tab，无人员管理入口', () => {
    renderModal({ currentUser: userItem() });

    expect(screen.getByRole('button', { name: '个人中心' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '人员管理 (Admin)' })).not.toBeInTheDocument();
    expect(screen.getByText('个人资料')).toBeInTheDocument();
  });

  it('人员管理 tab：新增员工表单 + 列表渲染（昵称/ID/从未活跃/admin 徽章）+ 自己行无操作按钮', () => {
    state.users = [adminUser, userItem()];
    renderModal();

    openUsersTab();
    expect(screen.getByText('员工账号管理')).toBeInTheDocument();
    expect(screen.getByText('新增员工')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('login_id')).toBeInTheDocument();
    // 列表项：张三（lastActiveAt null → 从未）+ admin 行徽章
    expect(screen.getByText('张三')).toBeInTheDocument();
    expect(screen.getByText(/ID: zhangsan/)).toBeInTheDocument();
    expect(screen.getByText(/最后活跃: 从未/)).toBeInTheDocument();
    expect(screen.getByText('ADMIN')).toBeInTheDocument();
    // v1：仅他人行渲染操作按钮（自己行 u.id !== currentUser.id 才显示）
    expect(screen.getByTitle('重置密码')).toBeInTheDocument();
    expect(screen.getByTitle('删除用户')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '添加' })).toBeInTheDocument();
  });

  it('创建用户：三项提交 → register 契约（role 固定 user）→ toast + 表单清空', async () => {
    state.createUser.mockResolvedValue(undefined);
    state.users = [adminUser];
    renderModal();

    openUsersTab();
    fireEvent.change(screen.getByPlaceholderText('login_id'), { target: { value: 'lisi' } });
    fireEvent.change(screen.getByPlaceholderText('张三'), { target: { value: '李四' } });
    fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: 'Passw0rd!' } });
    fireEvent.click(screen.getByRole('button', { name: '添加' }));

    await waitFor(() =>
      expect(state.createUser).toHaveBeenCalledWith({
        username: 'lisi', nickname: '李四', password: 'Passw0rd!', role: 'user',
      }));
    expect(await screen.findByText('用户创建成功')).toBeInTheDocument();
    await waitFor(() =>
      expect((screen.getByPlaceholderText('login_id') as HTMLInputElement).value).toBe(''));
  });

  it('删除用户：确认弹窗（v1 文案）→ 确认后调 delete → toast', async () => {
    state.deleteUser.mockResolvedValue(undefined);
    state.users = [adminUser, userItem()];
    renderModal();

    openUsersTab();
    fireEvent.click(screen.getByTitle('删除用户'));
    expect(screen.getByText('确定要删除该用户吗？此操作不可撤销。')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(state.deleteUser).toHaveBeenCalledWith('u2'));
    expect(await screen.findByText('用户已删除')).toBeInTheDocument();
  });

  it('重置密码按钮：调 admin 代重置端点（u2）并弹窗展示一次性链接（假动作已换真）', async () => {
    state.users = [adminUser, userItem()];
    state.resetLink.mockResolvedValue({ resetLink: 'http://fe.local/reset-password?token=abc123' });
    renderModal();

    openUsersTab();
    fireEvent.click(screen.getByTitle('重置密码'));

    await waitFor(() => expect(state.resetLink).toHaveBeenCalledWith('u2'));
    expect(await screen.findByLabelText('重置链接')).toHaveValue('http://fe.local/reset-password?token=abc123');
    // v1 撒谎文案已移除
    expect(screen.queryByText('请通知该员工：密码已重置为 "123456"')).not.toBeInTheDocument();
  });

  it('重置密码弹窗：复制按钮写入剪贴板 + 已复制 toast', async () => {
    state.users = [adminUser, userItem()];
    state.resetLink.mockResolvedValue({ resetLink: 'http://fe.local/reset-password?token=abc123' });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    renderModal();

    openUsersTab();
    fireEvent.click(screen.getByTitle('重置密码'));
    fireEvent.click(await screen.findByRole('button', { name: '复制链接' }));

    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('http://fe.local/reset-password?token=abc123'));
    expect(await screen.findByText('已复制')).toBeInTheDocument();
  });

  it('重置链接请求失败 → toast 错误（无弹窗）', async () => {
    state.users = [adminUser, userItem()];
    state.resetLink.mockRejectedValue({ error: { code: 'RESET_003', message: '重置请求已达上限，请等待现有令牌过期后再试' } });
    renderModal();

    openUsersTab();
    fireEvent.click(screen.getByTitle('重置密码'));

    expect(await screen.findByText('重置请求已达上限，请等待现有令牌过期后再试')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '复制链接' })).not.toBeInTheDocument();
  });

  it('改密校验：两次新密码不一致 → toast 错误，不调 API', async () => {
    renderModal();

    fireEvent.change(screen.getByLabelText('当前密码'), { target: { value: 'Old123!' } });
    fireEvent.change(screen.getByLabelText('新密码'), { target: { value: 'New123!' } });
    fireEvent.change(screen.getByLabelText('确认新密码'), { target: { value: 'Different!' } });
    fireEvent.click(screen.getByRole('button', { name: '更新密码' }));

    expect(await screen.findByText('两次输入的新密码不一致')).toBeInTheDocument();
    expect(state.changePassword).not.toHaveBeenCalled();
  });

  it('改密成功：change-password 契约 + toast + 表单清空', async () => {
    state.changePassword.mockResolvedValue(undefined);
    renderModal();

    fireEvent.change(screen.getByLabelText('当前密码'), { target: { value: 'Old123!' } });
    fireEvent.change(screen.getByLabelText('新密码'), { target: { value: 'New123!' } });
    fireEvent.change(screen.getByLabelText('确认新密码'), { target: { value: 'New123!' } });
    fireEvent.click(screen.getByRole('button', { name: '更新密码' }));

    await waitFor(() =>
      expect(state.changePassword).toHaveBeenCalledWith({
        oldPassword: 'Old123!', newPassword: 'New123!',
      }));
    expect(await screen.findByText('请使用新密码重新登录')).toBeInTheDocument();
    await waitFor(() =>
      expect((screen.getByLabelText('当前密码') as HTMLInputElement).value).toBe(''));
  });

  // #57 批16 D4：admin 代解绑走 mfa-reset 新端点；开启闭环回归用户自助（PATCH twoFactorEnabled 已废弃，无代开入口）
  it('2FA 状态展示：未启用行 ShieldOff 徽章、无重置入口；启用后才有重置按钮', () => {
    state.users = [adminUser, userItem({ id: 'u2' }), userItem({ id: 'u3', username: 'lisi', nickname: '李四', twoFactorEnabled: true })];
    renderModal();

    openUsersTab();
    // 徽章两态：未启用 ShieldOff（u2）/ 已启用 ShieldCheck（u3）各一
    expect(screen.getAllByTitle('未启用两步验证')).toHaveLength(1);
    expect(screen.getAllByTitle('已启用两步验证')).toHaveLength(1);
    // 重置入口仅启用行（u3）持有，未启用行无绑定可重置
    expect(screen.getAllByTitle('重置两步验证')).toHaveLength(1);
    // PATCH 代开路径已消失：任何行都不再有「开启双因素认证」按钮
    expect(screen.queryByTitle('开启双因素认证')).not.toBeInTheDocument();
  });

  it('重置两步验证：confirm 危险确认 → mfa-reset(u2) → toast', async () => {
    state.users = [adminUser, userItem({ id: 'u2', twoFactorEnabled: true })];
    state.mfaReset.mockResolvedValue({});
    renderModal();

    openUsersTab();
    fireEvent.click(screen.getByTitle('重置两步验证'));
    expect(screen.getByText('重置后将清除 张三 的验证器绑定并作废全部恢复码，管理员重置后该用户可重新绑定。确定继续？')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => {
      expect(state.mfaReset).toHaveBeenCalledWith('u2');
    });
    expect(await screen.findByText('已重置两步验证')).toBeInTheDocument();
  });

  it('重置两步验证失败 → toast 错误透出后端消息', async () => {
    state.users = [adminUser, userItem({ id: 'u2', twoFactorEnabled: true })];
    state.mfaReset.mockRejectedValue({ error: { code: 'AUTH_001', message: '无权操作该用户' } });
    renderModal();

    openUsersTab();
    fireEvent.click(screen.getByTitle('重置两步验证'));
    fireEvent.click(screen.getByRole('button', { name: '确认' }));
    expect(await screen.findByText('无权操作该用户')).toBeInTheDocument();
  });
});

describe('用户列表分页（#49）', () => {
  beforeEach(() => {
    state.users = [];
    state.usersTotal = 0;
    state.lastUsersPage = undefined;
    state.createUser.mockReset();
    state.deleteUser.mockReset();
    state.changePassword.mockReset();
  });

  it('total 105 → footer「共 105 条 / 第 1 / 2 页」渲染（footer 驱动翻页，取代 backlog 截断问题）', () => {
    // page1 持 5 条即可：锁的是 footer 文案与 hook page 契约，与 page1 条数无关（100 条实测 jsdom 渲染贴线超时）
    state.users = Array.from({ length: 5 }, (_, i) => userItem({ id: `u${i}`, username: `user${i}` }));
    state.usersTotal = 105;
    renderModal();

    openUsersTab();
    expect(screen.getByText('共 105 条')).toBeInTheDocument();
    expect(screen.getByText('第 1 / 2 页')).toBeInTheDocument();
  });

  it('a11y：改密表单 autoComplete 落位（当前/新/确认三 input）', () => {
    renderModal();
    expect(screen.getByLabelText('当前密码')).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByLabelText('新密码')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('确认新密码')).toHaveAttribute('autocomplete', 'new-password');
  });

  it('点「下一页」→ useUsers 以 page=2 重查（受控分页契约）', async () => {
    // page1 持 5 条即可：锁的是 footer 文案与 hook page 契约，与 page1 条数无关（100 条实测 jsdom 渲染贴线超时）
    state.users = Array.from({ length: 5 }, (_, i) => userItem({ id: `u${i}`, username: `user${i}` }));
    state.usersTotal = 105;
    renderModal();

    openUsersTab();
    fireEvent.click(screen.getByRole('button', { name: '下一页' }));
    expect(state.lastUsersPage).toBe(2);
  });
});

describe('#49 rev 修复（M2 越界钳制 + 顺手② 关闭重开重置）', () => {
  beforeEach(() => {
    state.users = [];
    state.usersTotal = 0;
    state.lastUsersPage = undefined;
  });

  it('M2：删末页末条 total 跨页界回退 → 页码钳回有效页', () => {
    state.users = Array.from({ length: 5 }, (_, i) => userItem({ id: `u${i}`, username: `user${i}` }));
    state.usersTotal = 105;
    const view = renderModal();
    openUsersTab();
    fireEvent.click(screen.getByRole('button', { name: '下一页' }));
    expect(screen.getByText('第 2 / 2 页')).toBeInTheDocument();
    state.usersTotal = 100;
    view.rerender(
      <MemoryRouter>
        <UIProvider>
          <UserManagementModal isOpen onClose={vi.fn()} currentUser={adminUser} />
        </UIProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText('第 1 / 1 页')).toBeInTheDocument();
  });

  it('顺手②：关闭重开重置 page 回第 1 页', () => {
    state.users = Array.from({ length: 5 }, (_, i) => userItem({ id: `u${i}`, username: `user${i}` }));
    state.usersTotal = 105;
    const view = renderModal();
    openUsersTab();
    fireEvent.click(screen.getByRole('button', { name: '下一页' }));
    expect(state.lastUsersPage).toBe(2);
    view.rerender(
      <MemoryRouter>
        <UIProvider>
          <UserManagementModal isOpen={false} onClose={vi.fn()} currentUser={adminUser} />
        </UIProvider>
      </MemoryRouter>,
    );
    view.rerender(
      <MemoryRouter>
        <UIProvider>
          <UserManagementModal isOpen onClose={vi.fn()} currentUser={adminUser} />
        </UIProvider>
      </MemoryRouter>,
    );
    expect(state.lastUsersPage).toBe(1);
  });
});
