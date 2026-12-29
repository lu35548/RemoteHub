import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConnectionListItem, CredentialDetail, CredentialPayload } from '@remotehub/shared';
import { UIProvider } from './UIComponents';
import CredentialModal from './CredentialModal';

// 凭据 API 边界 mock（按运行时形状：hooks → { mutateAsync }；上传/下载 → 独立函数）。
// factory 键集须覆盖实现 import 的全部运行时导出（类型导入擦除无涉）。
const { revealMock, deleteMock, deleteFileMock, uploadMock, downloadMock } = vi.hoisted(() => ({
  revealMock: vi.fn(),
  deleteMock: vi.fn(),
  deleteFileMock: vi.fn(),
  uploadMock: vi.fn(),
  downloadMock: vi.fn(),
}));
vi.mock('../api/credentialQueries', () => ({
  useRevealCredential: () => ({ mutateAsync: revealMock }),
  useDeleteCredential: () => ({ mutateAsync: deleteMock }),
  useDeleteCredentialFile: () => ({ mutateAsync: deleteFileMock }),
  uploadCredentialFile: uploadMock,
  downloadCredentialFile: downloadMock,
}));

const user = { id: 'u1', nickname: '张运维' };

const connItem = (over: Partial<ConnectionListItem> = {}): ConnectionListItem => ({
  id: 'conn-1', projectId: 'p1', project: { id: 'p1', name: '默认项目' },
  name: '应用服务器', host: '192.168.1.10', port: 3389, username: 'administrator',
  protocol: 'RDP', vpnType: null, requiredVpnId: null, hasPassword: true,
  tags: null, lastAccessed: null, createdBy: user, updatedBy: user,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  ...over,
});

const credDetail = (over: Partial<CredentialDetail> = {}): CredentialDetail => ({
  id: 'cred-1', projectId: 'p1', connectionId: null, type: 'PASSWORD_PAIR',
  label: '服务器 root 账号', username: 'root', notes: null, downloadUrl: null,
  files: [], createdBy: user, updatedBy: user,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  ...over,
});

const renderModal = (props: Partial<Parameters<typeof CredentialModal>[0]> = {}) =>
  render(
    <UIProvider>
      <CredentialModal
        isOpen
        onClose={vi.fn()}
        projectId="p1"
        connections={[connItem()]}
        editing={null}
        canEdit
        onSave={vi.fn().mockResolvedValue(credDetail())}
        {...props}
      />
    </UIProvider>,
  );

beforeEach(() => {
  revealMock.mockReset();
  deleteMock.mockReset();
  deleteFileMock.mockReset();
  uploadMock.mockReset();
  downloadMock.mockReset();
});

describe('CredentialModal（批次 B：六类模板 + 揭示流 + viewer 视角 + 文件区）', () => {
  it('新建态：六类类型选择器（radiogroup 六 tile）+ 默认 PASSWORD_PAIR', () => {
    renderModal();

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(6);
    expect(screen.getByRole('radio', { name: /账号密码对/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: /API Key \/ 令牌/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /私钥 \(PEM\)/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /安全笔记/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /连接串/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /客户专有客户端包/ })).toBeInTheDocument();
  });

  it('类型切换重排字段且不留旧类型已填值（spec §3.4）', async () => {
    const events = userEvent.setup();
    renderModal();

    await events.type(screen.getByLabelText(/凭据名称/), '测试凭据');
    await events.type(screen.getByLabelText(/^密码/), 'old-secret');
    await events.click(screen.getByRole('radio', { name: /私钥 \(PEM\)/ }));

    // 字段区重排为私钥模板
    expect(screen.getByLabelText(/私钥内容 \(PEM\)/)).toBeInTheDocument();
    // 切回账号密码对：旧密码已清空（通用字段 label 保留）
    await events.click(screen.getByRole('radio', { name: /账号密码对/ }));
    expect(screen.getByLabelText(/^密码/)).toHaveValue('');
    expect(screen.getByLabelText(/凭据名称/)).toHaveValue('测试凭据');
  });

  it('新建必填校验：缺机密字段 → toast 报错且不调 onSave', async () => {
    const onSave = vi.fn().mockResolvedValue(credDetail());
    const events = userEvent.setup();
    renderModal({ onSave });

    await events.type(screen.getByLabelText(/凭据名称/), '只有名称');
    await events.click(screen.getByRole('button', { name: /保存/ }));

    expect(await screen.findByText('密码不能为空')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('新建成功：onSave 收 CreateCredentialRequest（payload 带 type 判别字段；label trim）', async () => {
    const onSave = vi.fn().mockResolvedValue(credDetail());
    const events = userEvent.setup();
    renderModal({ onSave });

    await events.type(screen.getByLabelText(/凭据名称/), '  root 密码  ');
    await events.type(screen.getByLabelText(/^密码/), 'P@ss');
    await events.click(screen.getByRole('button', { name: /保存/ }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'p1',
        connectionId: null,
        type: 'PASSWORD_PAIR',
        label: 'root 密码',
        payload: { type: 'PASSWORD_PAIR', password: 'P@ss' },
      }),
      undefined,
    );
  });

  it('编辑态机密留空 = payload 不提交（保持原密文，对齐连接密码「留空不变」先例）', async () => {
    const onSave = vi.fn().mockResolvedValue(credDetail());
    const events = userEvent.setup();
    renderModal({ editing: credDetail(), onSave });

    await events.click(screen.getByRole('button', { name: /编辑/ }));
    await events.click(screen.getByRole('button', { name: /保存/ }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const data = onSave.mock.calls[0]![0] as Record<string, unknown>;
    expect(data).not.toHaveProperty('payload');
    expect(data).toMatchObject({ label: '服务器 root 账号', connectionId: null });
  });

  it('揭示流（AC12）：确认弹框含审计提示 → 凭据级一次揭示显形 + toast 已记录审计日志', async () => {
    revealMock.mockResolvedValue({ type: 'PASSWORD_PAIR', password: 'S3cret!' } satisfies CredentialPayload);
    const events = userEvent.setup();
    renderModal({ editing: credDetail() });

    await events.click(screen.getByRole('button', { name: /揭示/ }));
    // 确认弹框文案含「揭示操作将记录审计日志」（完整句唯一匹配，避开 view 区固定提示行）
    expect(await screen.findByText(/明文将显示在屏幕上/)).toBeInTheDocument();
    await events.click(screen.getByRole('button', { name: '确认揭示' }));

    // 全部机密字段一次显形（凭据级粒度）+ toast
    expect(await screen.findByText('S3cret!')).toBeInTheDocument();
    expect(await screen.findByText('本次揭示已记录审计日志')).toBeInTheDocument();
    expect(revealMock).toHaveBeenCalledWith({ projectId: 'p1', credentialId: 'cred-1' });
    // 已揭示态行内审计提示
    expect(screen.getByText(/已揭示 · 本次操作已记录审计日志/)).toBeInTheDocument();
  });

  it('未揭示态显示审计前置提示；揭示后隐藏仅遮罩（值不再显示）', async () => {
    revealMock.mockResolvedValue({ type: 'PASSWORD_PAIR', password: 'S3cret!' } satisfies CredentialPayload);
    const events = userEvent.setup();
    renderModal({ editing: credDetail() });

    expect(screen.getByText(/揭示操作将记录审计日志/)).toBeInTheDocument();
    expect(screen.getByText('••••••••••••')).toBeInTheDocument();

    await events.click(screen.getByRole('button', { name: /揭示/ }));
    await events.click(await screen.findByRole('button', { name: '确认揭示' }));
    await screen.findByText('S3cret!');

    await events.click(screen.getByRole('button', { name: /隐藏/ }));
    expect(screen.getByText('••••••••••••')).toBeInTheDocument();
    expect(screen.queryByText('S3cret!')).not.toBeInTheDocument();
  });

  it('揭示失败 → toast 错误（不发二次请求）', async () => {
    revealMock.mockRejectedValue({ error: { message: '无权揭示' } });
    const events = userEvent.setup();
    renderModal({ editing: credDetail() });

    await events.click(screen.getByRole('button', { name: /揭示/ }));
    await events.click(await screen.findByRole('button', { name: '确认揭示' }));

    expect(await screen.findByText('无权揭示')).toBeInTheDocument();
    expect(screen.queryByText('S3cret!')).not.toBeInTheDocument();
  });

  it('viewer 视角（AC1）：无揭示/编辑/删除入口 + lock 提示', () => {
    renderModal({ editing: credDetail(), canEdit: false });

    expect(screen.queryByRole('button', { name: /揭示/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /编辑/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /删除/ })).not.toBeInTheDocument();
    expect(screen.getByText(/viewer 角色仅可见元数据/)).toBeInTheDocument();
    // 机密区遮罩占位仍渲染（viewer 可见「此处有机密」但无揭示通道）
    expect(screen.getByText('••••••••••••')).toBeInTheDocument();
  });

  it('viewer 视角 + 直开新建 = 无效态防线：渲染权限提示不出可提交表单', () => {
    renderModal({ editing: null, canEdit: false });

    expect(screen.queryByRole('button', { name: /保存/ })).not.toBeInTheDocument();
    expect(screen.getByText(/新建凭据需 editor 及以上权限/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/凭据名称/)).not.toBeInTheDocument();
  });

  it('挂靠下拉：项目通用默认 + 项目内连接可附加（spec §5 提升通道）', async () => {
    const events = userEvent.setup();
    renderModal({ editing: credDetail({ connectionId: 'conn-1' }) });

    await events.click(screen.getByRole('button', { name: /编辑/ }));
    const mount = screen.getByLabelText(/挂靠/) as HTMLSelectElement;
    expect(mount).toHaveValue('conn-1');
    expect(screen.getByRole('option', { name: /项目通用/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /附加到连接：应用服务器/ })).toBeInTheDocument();
  });

  it('删除流（editor）：confirm 后调 delete 端点并关闭', async () => {
    deleteMock.mockResolvedValue({});
    const onClose = vi.fn();
    const events = userEvent.setup();
    renderModal({ editing: credDetail(), onClose });

    await events.click(screen.getByRole('button', { name: /删除/ }));
    expect(await screen.findByText(/确定删除凭据「服务器 root 账号」吗/)).toBeInTheDocument();
    await events.click(screen.getByRole('button', { name: '确认删除' }));

    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith({ projectId: 'p1', credentialId: 'cred-1' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('CLIENT_PACKAGE 查看态：文件列表（文件名 + 大小）+ 下载按钮（全成员可见）', async () => {
    downloadMock.mockResolvedValue(undefined);
    const events = userEvent.setup();
    renderModal({
      editing: credDetail({
        type: 'CLIENT_PACKAGE',
        label: 'ACME VPN 客户端',
        downloadUrl: 'https://example.com/dl.zip',
        files: [{ id: 'f1', filename: 'setup.exe', size: 1536, createdAt: '2026-01-01T00:00:00Z' }],
      }),
    });

    expect(screen.getByText('setup.exe')).toBeInTheDocument();
    expect(screen.getByText('2 KB')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /下载/ })).toBeInTheDocument();
    expect(screen.getByText('https://example.com/dl.zip')).toBeInTheDocument();

    await events.click(screen.getByRole('button', { name: /下载/ }));
    await waitFor(() => expect(downloadMock).toHaveBeenCalledWith('p1', 'cred-1', expect.objectContaining({ id: 'f1' })));
  });

  it('客户端包编辑态：本地预检超限 → amber 拦截 + 聚焦下载链接字段（AC15）', async () => {
    const events = userEvent.setup();
    renderModal({
      editing: credDetail({ type: 'CLIENT_PACKAGE', label: 'ACME VPN 客户端' }),
      fileLimitMb: 1,
    });

    await events.click(screen.getByRole('button', { name: /编辑/ }));
    // 选择 2MB 文件（预检上限 1MB）
    const bigFile = new File([new ArrayBuffer(2 * 1024 * 1024)], 'full-installer.zip');
    await events.upload(screen.getByLabelText('选择要上传的文件'), bigFile);

    // amber 拦截提示（role=alert）
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/超过单文件上限 1 MB/);
    expect(alert).toHaveTextContent('full-installer.zip');
    // 未发起真上传
    expect(uploadMock).not.toHaveBeenCalled();
    // amber 引导：聚焦「下载链接（超限大安装包）」字段 + amber 边框
    const dl = screen.getByLabelText(/下载链接（超限大安装包）/) as HTMLInputElement;
    await waitFor(() => expect(dl).toHaveFocus());
    expect(dl.className).toContain('border-amber-500');
  });

  it('客户端包编辑态：后端 422 兜底（无本地预检值）→ 同样转 amber 引导', async () => {
    uploadMock.mockRejectedValue({ code: 'VAL_001', message: '文件超过单文件上限 20MB' });
    const events = userEvent.setup();
    renderModal({
      editing: credDetail({ type: 'CLIENT_PACKAGE', label: 'ACME VPN 客户端' }),
      // fileLimitMb 不传 = 无本地预检，靠后端 422
    });

    await events.click(screen.getByRole('button', { name: /编辑/ }));
    const file = new File([new ArrayBuffer(1024)], 'ok-size.zip');
    await events.upload(screen.getByLabelText('选择要上传的文件'), file);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('文件超过单文件上限 20MB');
    expect(await screen.findByText('上传失败')).toBeInTheDocument();
  });

  it('后端 422 带 details（真实 envelope 形状）→ amber 消费 details 上限文案（走查 F1：非 admin 知真实上限的唯一通道）', async () => {
    uploadMock.mockRejectedValue({
      code: 'VAL_001', message: '输入验证失败',
      details: [{ field: 'file', message: '超过单文件上限 20 MB' }],
    });
    const events = userEvent.setup();
    renderModal({
      editing: credDetail({ type: 'CLIENT_PACKAGE', label: 'ACME VPN 客户端' }),
    });

    await events.click(screen.getByRole('button', { name: /编辑/ }));
    const file = new File([new ArrayBuffer(1024)], 'ok-size.zip');
    await events.upload(screen.getByLabelText('选择要上传的文件'), file);

    // amber 显示后端 details 具体文案（非通用「输入验证失败」）
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('超过单文件上限 20 MB');
    expect(alert).not.toHaveTextContent('输入验证失败');
  });

  it('客户端包上传成功：真上传调用 + 文件列表即时追加', async () => {
    uploadMock.mockResolvedValue({ id: 'f2', filename: 'driver.msi', size: 2048, createdAt: '2026-01-02T00:00:00Z' });
    const events = userEvent.setup();
    renderModal({
      editing: credDetail({ type: 'CLIENT_PACKAGE', label: 'ACME VPN 客户端' }),
      fileLimitMb: 20,
    });

    await events.click(screen.getByRole('button', { name: /编辑/ }));
    const file = new File([new ArrayBuffer(1024)], 'driver.msi');
    await events.upload(screen.getByLabelText('选择要上传的文件'), file);

    await waitFor(() =>
      expect(uploadMock).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'p1', credentialId: 'cred-1' })),
    );
    expect(await screen.findByText('driver.msi')).toBeInTheDocument();
    expect(screen.getByText('2 KB')).toBeInTheDocument();
  });

  it('新建态文件区不可用（文件端点需 credentialId）：切到客户端包模板显示保存后提示、无 dropzone', async () => {
    const events = userEvent.setup();
    renderModal({ editing: null });

    await events.click(screen.getByRole('radio', { name: /客户专有客户端包/ }));
    expect(screen.getByText(/保存凭据后可上传文件/)).toBeInTheDocument();
    expect(screen.queryByLabelText('选择要上传的文件')).not.toBeInTheDocument();
  });

  it('编辑态文件移除：confirm 后调删除端点并从列表移除', async () => {
    deleteFileMock.mockResolvedValue({});
    const events = userEvent.setup();
    renderModal({
      editing: credDetail({
        type: 'CLIENT_PACKAGE',
        files: [{ id: 'f1', filename: 'old.exe', size: 10, createdAt: '2026-01-01T00:00:00Z' }],
      }),
    });

    await events.click(screen.getByRole('button', { name: /编辑/ }));
    await events.click(screen.getByRole('button', { name: /移除/ }));
    expect(await screen.findByText(/确定从凭据中移除文件「old.exe」吗/)).toBeInTheDocument();
    await events.click(screen.getByRole('button', { name: '确认移除' }));

    await waitFor(() => expect(deleteFileMock).toHaveBeenCalledWith({ projectId: 'p1', credentialId: 'cred-1', fileId: 'f1' }));
    await waitFor(() => expect(screen.queryByText('old.exe')).not.toBeInTheDocument());
  });

  it('多机密字段类型（PRIVATE_KEY）：揭示后 PEM 与口令同时显形（一次揭示全部）', async () => {
    revealMock.mockResolvedValue({
      type: 'PRIVATE_KEY', pem: '-----BEGIN KEY-----', passphrase: 'pp',
    } satisfies CredentialPayload);
    const events = userEvent.setup();
    renderModal({ editing: credDetail({ type: 'PRIVATE_KEY', label: '跳板机私钥' }) });

    await events.click(screen.getAllByRole('button', { name: /揭示/ })[0]!);
    await events.click(await screen.findByRole('button', { name: '确认揭示' }));

    expect(await screen.findByText('-----BEGIN KEY-----')).toBeInTheDocument();
    expect(screen.getByText('pp')).toBeInTheDocument();
    // 两个机密行只触发一次揭示请求（凭据级粒度）
    expect(revealMock).toHaveBeenCalledTimes(1);
  });

  // ── 审查关卡 B 修复验证 ──

  it('B2：编辑态类型 tile 禁用 + 不可变更提示；新建态可选', async () => {
    const events = userEvent.setup();
    const { unmount } = renderModal({ editing: credDetail() });
    await events.click(screen.getByRole('button', { name: /编辑/ }));

    const tiles = screen.getAllByRole('radio');
    expect(tiles.length).toBe(6);
    for (const tile of tiles) expect(tile).toBeDisabled();
    expect(screen.getByText(/类型创建后不可变更/)).toBeInTheDocument();
    unmount();

    // 新建态：全部 tile 可用
    renderModal({ editing: null });
    for (const tile of screen.getAllByRole('radio')) expect(tile).not.toBeDisabled();
  });

  it('M1：PRIVATE_KEY 编辑态只填口令不填 PEM → 阻断保存（口令静默未改防线）', async () => {
    const onSave = vi.fn().mockResolvedValue(credDetail({ type: 'PRIVATE_KEY' }));
    const events = userEvent.setup();
    renderModal({ editing: credDetail({ type: 'PRIVATE_KEY' }), onSave });

    await events.click(screen.getByRole('button', { name: /编辑/ }));
    await events.type(screen.getByLabelText(/私钥口令/), 'new-passphrase');
    await events.click(screen.getByRole('button', { name: /保存/ }));

    expect(await screen.findByText('修改口令需连同私钥内容一并填写')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('M4：揭示后空值字段（如客户端包未设密码）显「（未设置）」且不再出揭示钮（不白耗审计行）', async () => {
    revealMock.mockResolvedValue({ type: 'CLIENT_PACKAGE' } satisfies CredentialPayload);
    const events = userEvent.setup();
    renderModal({ editing: credDetail({ type: 'CLIENT_PACKAGE', label: 'ACME VPN 客户端' }) });

    await events.click(screen.getByRole('button', { name: /揭示/ }));
    await events.click(await screen.findByRole('button', { name: '确认揭示' }));

    expect(await screen.findByText('（未设置）')).toBeInTheDocument();
    // 审计提示在位但该机密行不再有揭示/隐藏按钮
    expect(screen.queryByRole('button', { name: /揭示/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /隐藏/ })).not.toBeInTheDocument();
    expect(screen.getByText(/已揭示 · 本次操作已记录审计日志/)).toBeInTheDocument();
  });

  it('M8：保存请求挂起期间 X 与遮罩关闭被守卫拦下，完成后正常关闭', async () => {
    let resolveSave!: (v: CredentialDetail) => void;
    const onSave = vi.fn().mockImplementation(() => new Promise<CredentialDetail>((res) => { resolveSave = res; }));
    const onClose = vi.fn();
    const events = userEvent.setup();
    renderModal({ editing: null, onSave, onClose });

    await events.type(screen.getByLabelText(/凭据名称/), '守卫用例');
    await events.type(screen.getByLabelText(/^密码/), 'p');
    await events.click(screen.getByRole('button', { name: /保存/ }));
    // 保存中：X 点击不关闭
    await events.click(screen.getByRole('button', { name: '关闭' }));
    expect(onClose).not.toHaveBeenCalled();

    resolveSave(credDetail());
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
