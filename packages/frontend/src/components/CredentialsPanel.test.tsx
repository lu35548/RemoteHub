import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CredentialDetail } from '@remotehub/shared';
import CredentialsPanel from './CredentialsPanel';

// 纯展示组件：无 api 依赖（数据 App 层注入），直接渲染

const user = { id: 'u1', nickname: '张运维' };

const cred = (over: Partial<CredentialDetail> = {}): CredentialDetail => ({
  id: 'cred-1', projectId: 'p1', connectionId: null, type: 'PASSWORD_PAIR',
  label: 'NAS 管理账号', username: 'nasadmin', notes: '备份推送用', downloadUrl: null,
  files: [], createdBy: user, updatedBy: user,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  ...over,
});

const renderPanel = (props: Partial<Parameters<typeof CredentialsPanel>[0]> = {}) =>
  render(
    <CredentialsPanel
      credentials={[cred()]}
      canEdit
      onOpenCredential={vi.fn()}
      onCreate={vi.fn()}
      {...props}
    />,
  );

describe('CredentialsPanel（批次 B：凭据 tab，AC14）', () => {
  it('通用凭据行：类型徽标 + 名称 + notes 摘要 + 挂靠徽章「项目通用」+ 更新人/时间', () => {
    renderPanel();

    expect(screen.getByText('NAS 管理账号')).toBeInTheDocument();
    expect(screen.getByText('账号密码对')).toBeInTheDocument();
    expect(screen.getByText('备份推送用')).toBeInTheDocument();
    expect(screen.getByText('项目通用')).toBeInTheDocument();
    expect(screen.getByText('张运维')).toBeInTheDocument();
  });

  it('附加凭据不出现在凭据 tab（connectionId 过滤；附加凭据宿主 = 连接卡片 chip 行）', () => {
    renderPanel({ credentials: [cred(), cred({ id: 'cred-2', connectionId: 'conn-1', label: '附加凭据A' })] });

    expect(screen.getByText('NAS 管理账号')).toBeInTheDocument();
    expect(screen.queryByText('附加凭据A')).not.toBeInTheDocument();
  });

  it('canEdit=true：新建入口在位且点击回调 onCreate', async () => {
    const onCreate = vi.fn();
    const events = userEvent.setup();
    renderPanel({ onCreate });

    const btn = screen.getByRole('button', { name: /新建凭据/ });
    await events.click(btn);
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it('canEdit=false（viewer）：无新建入口，空态引导文案降级', () => {
    renderPanel({ canEdit: false, credentials: [] });

    expect(screen.queryByRole('button', { name: /新建凭据/ })).not.toBeInTheDocument();
    expect(screen.getByText(/editor 及以上角色可添加通用凭据/)).toBeInTheDocument();
  });

  it('空态：无通用凭据时显示空态块', () => {
    renderPanel({ credentials: [] });

    expect(screen.getByText('暂无通用凭据').closest('div')).not.toBeNull();
    expect(screen.getByText(/点击右上角「新建凭据」开始添加/)).toBeInTheDocument();
  });

  it('行点击 → onOpenCredential 收到该凭据对象', async () => {
    const onOpenCredential = vi.fn();
    const events = userEvent.setup();
    renderPanel({ onOpenCredential });

    await events.click(screen.getByText('NAS 管理账号'));
    expect(onOpenCredential).toHaveBeenCalledWith(expect.objectContaining({ id: 'cred-1' }));
  });
});
