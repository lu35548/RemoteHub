import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConnectionListItem, CredentialDetail } from '@remotehub/shared';
import type { LaunchConnectionResult } from '../api/queries';
import { UIProvider } from './UIComponents';
import ConnectionCard from './ConnectionCard';

// useDecryptPassword / launchConnection（#46）边界 mock（按运行时形状：mutateAsync(id) → { password }）
const { decryptMock, launchMock } = vi.hoisted(() => ({ decryptMock: vi.fn(), launchMock: vi.fn() }));
vi.mock('../api/queries', () => ({
  useDecryptPassword: () => ({ mutateAsync: decryptMock }),
  launchConnection: launchMock,
}));

const user = { id: 'u1', nickname: '管理员' };

// mock 按真实运行时形状造（mapToListItem 输出）
const hostItem = (over: Partial<ConnectionListItem> = {}): ConnectionListItem => ({
  id: 'c1', projectId: 'p1', project: { id: 'p1', name: '默认项目' },
  name: '应用服务器', host: '192.168.1.10', port: 3389, username: 'administrator',
  protocol: 'RDP', vpnType: null, requiredVpnId: 'vpn-1', hasPassword: true,
  tags: '生产环境,内网', lastAccessed: null, createdBy: user, updatedBy: user,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  ...over,
});

const vpnItem = (over: Partial<ConnectionListItem> = {}): ConnectionListItem => ({
  id: 'vpn-1', projectId: 'p1', project: { id: 'p1', name: '默认项目' },
  name: '总部 VPN', host: 'vpn.example.com', port: null, username: null,
  protocol: 'VPN', vpnType: 'SSL_VPN', requiredVpnId: null, hasPassword: false,
  tags: null, lastAccessed: null, createdBy: user, updatedBy: user,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  ...over,
});

const renderCard = (props: Partial<Parameters<typeof ConnectionCard>[0]> = {}) =>
  render(
    <UIProvider>
      <ConnectionCard
        connection={hostItem()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onClone={vi.fn()}
        {...props}
      />
    </UIProvider>,
  );

describe('ConnectionCard（T5）', () => {
  beforeEach(() => {
    decryptMock.mockReset();
    decryptMock.mockResolvedValue({ password: 'S3cret!' });
    launchMock.mockReset();
  });

  it('渲染 v1 等价信息集：名称/协议短名/主机/用户名/密码占位/tags/审计 footer', () => {
    renderCard();

    expect(screen.getByText('应用服务器')).toBeInTheDocument();
    expect(screen.getByText('桌面远程')).toBeInTheDocument(); // PROTOCOL_LABELS[RDP].split(' ')[0]
    expect(screen.getByText('192.168.1.10')).toBeInTheDocument();
    expect(screen.getByText('administrator')).toBeInTheDocument();
    expect(screen.getByText('••••••••')).toBeInTheDocument(); // hasPassword=true，T6 前不显示明文
    expect(screen.getByText('#生产环境')).toBeInTheDocument();
    expect(screen.getByText('#内网')).toBeInTheDocument();
    expect(screen.getByText('管理员')).toBeInTheDocument(); // updatedBy.nickname
  });

  it('VPN 依赖：vpnDependency 传入 → Via 行显示依赖名', () => {
    renderCard({ vpnDependency: vpnItem() });

    expect(screen.getByText(/Via: 总部 VPN/)).toBeInTheDocument();
  });

  it('VPN 连接卡片：协议短名 VPN + vpnType 徽标（VPN_TYPE_LABELS 短码）', () => {
    renderCard({ connection: vpnItem() });

    expect(screen.getAllByText('VPN').length).toBeGreaterThan(0); // PROTOCOL_LABELS['VPN']
    expect(screen.getByText('SSL')).toBeInTheDocument(); // VPN_TYPE_LABELS['SSL_VPN'].split(' ')[0] 徽标
  });

  it('动作按钮激活（T6）：主操作按钮与密码眼睛可点击', () => {
    renderCard();

    const main = screen.getByRole('button', { name: /一键直连/ });
    expect(main).toBeEnabled();
    const eye = screen.getByTitle('显示');
    expect(eye).toBeEnabled();
  });

  it('密码眼睛：点击按需解密显示明文，再点遮罩', async () => {
    const events = userEvent.setup();
    renderCard();

    await events.click(screen.getByTitle('显示'));
    expect(decryptMock).toHaveBeenCalledWith('c1');
    expect(await screen.findByText('S3cret!')).toBeInTheDocument();

    await events.click(screen.getByTitle('隐藏'));
    expect(screen.getByText('••••••••')).toBeInTheDocument();
  });

  it('菜单：编辑配置回调 connection；删除回调 id', async () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const events = userEvent.setup();
    renderCard({ onEdit, onDelete });

    await events.click(screen.getByRole('button', { name: /更多/i })); // MoreVertical 触发
    await events.click(screen.getByText('编辑配置'));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }));

    await events.click(screen.getByRole('button', { name: /更多/i }));
    await events.click(screen.getByText('删除'));
    expect(onDelete).toHaveBeenCalledWith('c1');
  });

  it('菜单：克隆连接回调 connection（#43 克隆入口）', async () => {
    const onClone = vi.fn();
    const events = userEvent.setup();
    renderCard({ onClone });

    await events.click(screen.getByRole('button', { name: /更多/i }));
    await events.click(screen.getByText('克隆连接'));
    expect(onClone).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }));
  });
});

describe('ConnectionCard 菜单触发器 a11y（批 13a）', () => {
  it('更多操作按钮 aria-haspopup + aria-expanded 随菜单开合切换', () => {
    const { unmount } = renderCard();
    const trigger = screen.getByRole('button', { name: '更多操作' });
    // 语义化值 'menu'（批 13b C5 收尾：裸 true 是旧版 a11y 口径，WAI-ARIA 1.2 起触发器标注弹出类型）
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    unmount();

    // readOnly（#48）不渲染菜单 → 触发器整体不渲染
    const ro = renderCard({ readOnly: true });
    expect(ro.container.ownerDocument.body.querySelector('[aria-label="更多操作"]')).toBeNull();
    ro.unmount();
  });
});

describe('ConnectionCard lastAccessed 脚注（#42）', () => {
  beforeEach(() => {
    decryptMock.mockReset();
    decryptMock.mockResolvedValue({ password: 'S3cret!' });
    launchMock.mockReset();
  });

  it('lastAccessed 有值 → 脚注含「访问 <相对时间>」与「更新 <相对时间>」', () => {
    const now = Date.now();
    renderCard({
      connection: hostItem({
        lastAccessed: new Date(now - 3 * 3600_000).toISOString(),
        updatedAt: new Date(now - 5 * 24 * 3600_000).toISOString(),
      }),
    });

    expect(screen.getByText(/访问 3小时前/)).toBeInTheDocument();
    expect(screen.getByText(/更新 5天前/)).toBeInTheDocument();
  });

  it('lastAccessed 为 null → 「未访问」中文占位（更新时间仍展示）', () => {
    renderCard({
      connection: hostItem({ lastAccessed: null, updatedAt: new Date(Date.now() - 2 * 3600_000).toISOString() }),
    });

    expect(screen.getByText(/未访问/)).toBeInTheDocument();
    expect(screen.getByText(/更新 2小时前/)).toBeInTheDocument();
  });
});

describe('ConnectionCard 复制/密码系统（T6）', () => {
  beforeEach(() => {
    decryptMock.mockReset();
    decryptMock.mockResolvedValue({ password: 'S3cret!' });
    launchMock.mockReset();
  });

  it('复制系：HOST/USER 复制按钮写入剪贴板并弹 toast', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderCard();

    // 复制按钮 opacity-0 hover 才显示，userEvent hit-testing 对其不稳定，用 fireEvent 直派（T6 实证）
    fireEvent.click(screen.getByLabelText('复制主机地址'));
    expect(writeText).toHaveBeenCalledWith('192.168.1.10');
    expect(await screen.findByText('地址 已复制到剪贴板')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('复制用户名'));
    expect(writeText).toHaveBeenCalledWith('administrator');
    expect(await screen.findByText('用户名 已复制到剪贴板')).toBeInTheDocument();
  });

  it('密码复制：未显示明文时先经 decrypt-password 解密再写剪贴板', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderCard();

    fireEvent.click(screen.getByLabelText('复制密码'));
    expect(decryptMock).toHaveBeenCalledWith('c1');
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('S3cret!'));
    expect(await screen.findByText('密码 已复制到剪贴板')).toBeInTheDocument();
  });

  it('Via 行：SSL_VPN 依赖跳转登录页，其他依赖复制地址', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    try {
      const web = renderCard({ vpnDependency: vpnItem() });
      fireEvent.click(screen.getByText('跳转'));
      expect(openSpy).toHaveBeenCalledWith('https://vpn.example.com', '_blank');
      web.unmount();

      const client = renderCard({ vpnDependency: vpnItem({ vpnType: 'OTHER' }) });
      fireEvent.click(screen.getByText('复制'));
      expect(writeText).toHaveBeenCalledWith('vpn.example.com');
      expect(screen.getByText('请粘贴到客户端进行连接')).toBeInTheDocument();
      client.unmount();
    } finally {
      openSpy.mockRestore();
    }
  });
});

// ── #46 一键直连 launch 分派 ──
// 主按钮统一走 GET /connections/:id/launch（后端 PROTOCOL_REGISTRY 单一真相源），
// 按 launchConnection 解析结果分派 UI 动作；blob 下载副作用在 launchConnection 内部（同 CSV 导出先例）。
describe('ConnectionCard 一键直连 launch 分派（#46）#58 后 RDP 获取 .rdp 走连接按钮 launch 路径', () => {
  beforeEach(() => {
    decryptMock.mockReset();
    decryptMock.mockResolvedValue({ password: 'S3cret!' });
    launchMock.mockReset();
  });

  it('url → window.open 端点返回的 URL（HTTPS）', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    try {
      launchMock.mockResolvedValue({ type: 'url', url: 'https://192.168.1.10' } satisfies LaunchConnectionResult);
      renderCard({ connection: hostItem({ protocol: 'HTTPS', port: null }) });

      fireEvent.click(screen.getByRole('button', { name: /打开网页/ }));
      await waitFor(() => expect(openSpy).toHaveBeenCalledWith('https://192.168.1.10', '_blank'));
      expect(await screen.findByText('正在打开')).toBeInTheDocument();
    } finally {
      openSpy.mockRestore();
    }
  });

  it('command → 复制端点命令串（SSH）', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    launchMock.mockResolvedValue({ type: 'command', command: 'ssh root@192.168.1.10 -p 22' } satisfies LaunchConnectionResult);
    renderCard({ connection: hostItem({ protocol: 'SSH', username: 'root', port: 22 }) });

    fireEvent.click(screen.getByRole('button', { name: /打开 SSH/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('ssh root@192.168.1.10 -p 22'));
    expect(await screen.findByText('连接命令已复制到剪贴板')).toBeInTheDocument();
    expect(launchMock).toHaveBeenCalledWith('c1');
  });

  it('command → 复制设备码本体（TODESK，host 即设备 ID）', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    launchMock.mockResolvedValue({ type: 'command', command: '882 331 992' } satisfies LaunchConnectionResult);
    renderCard({ connection: hostItem({ protocol: 'TODESK', host: '882 331 992' }) });

    fireEvent.click(screen.getByRole('button', { name: /复制设备码/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('882 331 992'));
    expect(await screen.findByText('连接命令已复制到剪贴板')).toBeInTheDocument();
  });

  it('rdp_file → launchConnection 内部完成 Blob 下载，卡片 toast 已下载', async () => {
    launchMock.mockResolvedValue({ type: 'rdp_file', filename: '应用服务器.rdp' } satisfies LaunchConnectionResult);
    renderCard();

    fireEvent.click(screen.getByRole('button', { name: /一键直连/ }));
    expect(await screen.findByText(/RDP 文件已下载/)).toBeInTheDocument();
    expect(launchMock).toHaveBeenCalledWith('c1');
  });

  it('CONN_006 → toast「该协议不支持直连」（VNC）', async () => {
    launchMock.mockRejectedValue(Object.assign(new Error('该协议不支持直连'), { code: 'CONN_006' }));
    renderCard({ connection: hostItem({ protocol: 'VNC', port: null }) });

    fireEvent.click(screen.getByRole('button', { name: /连接/ }));
    expect(await screen.findByText('该协议不支持直连')).toBeInTheDocument();
  });

  it('其他错误 → toast 服务端中文消息', async () => {
    launchMock.mockRejectedValue(new Error('连接不存在'));
    renderCard();

    fireEvent.click(screen.getByRole('button', { name: /一键直连/ }));
    expect(await screen.findByText('连接不存在')).toBeInTheDocument();
  });

  it('OTHER 类型 VPN：主按钮「打开 VPN 地址」→ launch url 分派 window.open', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    try {
      launchMock.mockResolvedValue({ type: 'url', url: 'https://vpn.example.com' } satisfies LaunchConnectionResult);
      renderCard({ connection: vpnItem({ vpnType: 'OTHER' }) });

      fireEvent.click(screen.getByRole('button', { name: /打开 VPN 地址/ }));
      await waitFor(() => expect(openSpy).toHaveBeenCalledWith('https://vpn.example.com', '_blank'));
      expect(await screen.findByText('正在打开')).toBeInTheDocument();
    } finally {
      openSpy.mockRestore();
    }
  });
});

// ── #48 归档项目只读态：写操作入口整体遮蔽(编辑/克隆/删除藏于「更多操作」菜单,
// 整菜单不渲染;连接主按钮属使用语义保留) ──
describe('#48 ConnectionCard 只读态(readOnly)', () => {
  it('readOnly=true → 无「更多操作」菜单按钮,主连接按钮保留', () => {
    renderCard({ readOnly: true });

    expect(screen.queryByRole('button', { name: '更多操作' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /一键直连/ })).toBeInTheDocument();
  });

  it('缺省(非归档视图) → 菜单按钮照常渲染(既有行为零变化)', () => {
    renderCard();

    expect(screen.getByRole('button', { name: '更多操作' })).toBeInTheDocument();
  });
});

// ── 附加凭据 chip 行（add-credential-vault 批次 B，AC13：tag 行之后 1~3 全显 / >3 折叠 +N /
// 点击开二级 Modal）──
describe('ConnectionCard 附加凭据 chip 行（批次 B）', () => {
  const chipCred = (id: string, label: string): CredentialDetail => ({
    id, projectId: 'p1', connectionId: 'c1', type: 'PASSWORD_PAIR',
    label, username: null, notes: null, downloadUrl: null,
    files: [], createdBy: user, updatedBy: user,
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  });

  it('1~3 条全显（类型图标 + label，title 含类型名）', () => {
    renderCard({
      credentials: [chipCred('k1', '服务器 root 账号'), chipCred('k2', '运维 Token'), chipCred('k3', '跳板机私钥')],
    });

    expect(screen.getByTitle('服务器 root 账号 · 账号密码对')).toBeInTheDocument();
    expect(screen.getByTitle('运维 Token · 账号密码对')).toBeInTheDocument();
    expect(screen.getByTitle('跳板机私钥 · 账号密码对')).toBeInTheDocument();
    expect(screen.queryByText(/^\+\d+$/)).not.toBeInTheDocument();
  });

  it('4 条 → 3 全显 + 折叠「+1」；点击展开全部 + 「收起」', async () => {
    const events = userEvent.setup();
    renderCard({
      credentials: [
        chipCred('k1', '凭据A'), chipCred('k2', '凭据B'), chipCred('k3', '凭据C'), chipCred('k4', '凭据D'),
      ],
    });

    expect(screen.getByTitle('凭据A · 账号密码对')).toBeInTheDocument();
    expect(screen.getByTitle('凭据B · 账号密码对')).toBeInTheDocument();
    expect(screen.getByTitle('凭据C · 账号密码对')).toBeInTheDocument();
    expect(screen.queryByTitle('凭据D · 账号密码对')).not.toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();

    await events.click(screen.getByText('+1'));
    expect(screen.getByTitle('凭据D · 账号密码对')).toBeInTheDocument();
    expect(screen.getByText('收起')).toBeInTheDocument();
  });

  it('点击 chip → onCredentialClick 收到该附加凭据（开二级 Modal 由 App 编排）', async () => {
    const onCredentialClick = vi.fn();
    const events = userEvent.setup();
    const target = chipCred('k2', '运维 Token');
    renderCard({ credentials: [chipCred('k1', '凭据A'), target], onCredentialClick });

    await events.click(screen.getByTitle('运维 Token · 账号密码对'));
    expect(onCredentialClick).toHaveBeenCalledWith(target);
  });

  it('不传 credentials（全局视图/无附加凭据）→ chip 行不渲染', () => {
    renderCard();

    expect(screen.queryByText(/^\+\d+$/)).not.toBeInTheDocument();
    expect(screen.queryByText('收起')).not.toBeInTheDocument();
  });

  it('chip 行位于 tag 行之后（DOM 顺序断言，审查 M7）', () => {
    renderCard({ credentials: [chipCred('k1', '凭据A')] });

    const tag = screen.getByText('#生产环境');
    const chip = screen.getByTitle('凭据A · 账号密码对');
    // DOCUMENT_POSITION_FOLLOWING：chip 在 tag 的后文位置
    expect(tag.compareDocumentPosition(chip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
