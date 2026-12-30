import { describe, it, expect } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Modal, UIProvider, useUI } from './UIComponents';

// 批 13a a11y 基线：Modal 对话框语义 + 父子组件受控开合（打开即焦点入框、关闭焦点返回触发器）。
// Tab 循环 focus trap 属 B 类批 13b，不在本文件范围。焦点断言一律 waitFor（jsdom rAF 异步移焦）。

/** 测试壳：外部触发按钮 + 受控 Modal（含内部关闭按钮） */
function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>打开弹窗</button>
      <Modal isOpen={open} onClose={() => setOpen(false)}>
        <h3>弹窗标题</h3>
        <button onClick={() => setOpen(false)}>关闭按钮</button>
      </Modal>
    </>
  );
}

describe('Modal a11y（批 13a 对话框 role + 焦点管理）', () => {
  it('渲染 role=dialog + aria-modal=true（含 tabindex=-1 使框体可聚焦）', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '打开弹窗' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('tabindex', '-1');
    expect(screen.getByText('弹窗标题')).toBeInTheDocument();
  });

  it('打开即初始焦点落对话框本体；关闭后焦点返回触发器', async () => {
    render(<Harness />);
    // userEvent 点击自带焦点移动：触发器先持有焦点再打开（焦点返回的锚点）
    const trigger = screen.getByRole('button', { name: '打开弹窗' });
    await userEvent.setup().click(trigger);

    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveFocus());

    // 内部「关闭按钮」关闭 → effect cleanup 即时返回焦点（先于 300ms 卸载动画完成）
    await userEvent.setup().click(screen.getByRole('button', { name: '关闭按钮' }));
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('打开时无焦点元素（activeElement=body）→ 初始焦点仍入框，关闭后焦点落 body 不炸', async () => {
    render(<Harness />);
    // fireEvent 不移动焦点：打开时 activeElement = body
    fireEvent.click(screen.getByRole('button', { name: '打开弹窗' }));

    await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus());
    // 关闭 → previousFocus(body).focus() 是 no-op,焦点留在 body
    fireEvent.click(screen.getByRole('button', { name: '关闭按钮' }));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });
});

// ── #55 focus trap：Tab/Shift+Tab 框内环绕,焦点不逃逸进背景 ──
describe('Modal focus trap（#55,批 10 M3 挂账落地）', () => {
  /** 陷阱测试壳:框内两可见按钮 + 一个 display:none 按钮(DOM 序居末,验证可见性过滤) */
  function TrapHarness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>打开弹窗</button>
        <Modal isOpen={open} onClose={() => setOpen(false)}>
          <button>第一个</button>
          <button>末尾按钮</button>
          <button style={{ display: 'none' }}>隐藏按钮</button>
        </Modal>
      </>
    );
  }

  it('尾元素 Tab 环绕回首元素;隐藏元素不进焦点序列', async () => {
    render(<TrapHarness />);
    fireEvent.click(screen.getByRole('button', { name: '打开弹窗' }));
    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveFocus());

    const first = screen.getByRole('button', { name: '第一个' });
    const last = screen.getByRole('button', { name: '末尾按钮' });
    // display:none 按钮被 a11y tree 剔除(getByRole 不可达),经 DOM 直查
    const hidden = dialog.querySelector('button[style*="display: none"]') as HTMLButtonElement;
    expect(hidden).not.toBeNull();

    // 焦点落尾元素 → Tab → preventDefault 环绕回首元素(隐藏按钮 display:none 不接管)
    last.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(first).toHaveFocus();

    // 隐藏按钮断言未被 Tab 链命中(双保险:焦点序列过滤证)
    expect(hidden).not.toHaveFocus();
  });

  it('首元素 Shift+Tab 环绕回尾元素', async () => {
    render(<TrapHarness />);
    fireEvent.click(screen.getByRole('button', { name: '打开弹窗' }));
    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveFocus());

    const first = screen.getByRole('button', { name: '第一个' });
    const last = screen.getByRole('button', { name: '末尾按钮' });

    first.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });
});

// ── #96 Escape 关闭：焦点在对话框内按 Esc 触发 onClose（对齐 Sidebar 抽屉 Escape 先例）──
describe('Modal Escape 关闭（#96）', () => {
  it('焦点在对话框内按 Escape → 关闭', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '打开弹窗' }));
    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveFocus());

    fireEvent.keyDown(dialog, { key: 'Escape' });
    // 关闭走 300ms 退出动画后才卸载，waitFor 等 DOM 消失
    await waitFor(() => expect(screen.queryByText('弹窗标题')).not.toBeInTheDocument());
  });

  // 审查 F1（#96 补完）：ConfirmModal 非 portal、无 autoFocus——confirm() 打开时焦点留底层
  // 按钮，Esc 冒泡误关底层 Modal 致孤儿确认框。修法：取消按钮 autoFocus + dialog onKeyDown。
  function ConfirmHarness() {
    const [open, setOpen] = useState(false);
    const { confirm } = useUI();
    return (
      <>
        <button onClick={() => setOpen(true)}>打开弹窗</button>
        <Modal isOpen={open} onClose={() => setOpen(false)}>
          <h3>弹窗标题</h3>
          <button onClick={() => confirm({ title: '确认框标题', message: 'm', onConfirm: () => {} })}>触发确认框</button>
        </Modal>
      </>
    );
  }

  it('F1：confirm 打开后按 Esc 只关确认框不关底层 Modal（autoFocus 焦点入框 + 冒泡隔离）', async () => {
    render(
      <UIProvider>
        <ConfirmHarness />
      </UIProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: '打开弹窗' }));
    await waitFor(() => expect(screen.getAllByRole('dialog')[0]).toHaveFocus());

    fireEvent.click(screen.getByRole('button', { name: '触发确认框' }));
    // autoFocus：confirm 打开即焦点入取消按钮（安全默认，防 Enter 误确认）
    await waitFor(() => expect(screen.getByRole('button', { name: '取消' })).toHaveFocus());

    // Esc 从 confirm 子树内发出：关 confirm，不冒泡进底层 Modal 的 portal 子树
    fireEvent.keyDown(screen.getByRole('button', { name: '取消' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('确认框标题')).not.toBeInTheDocument());
    // 底层 Modal 未被误关
    expect(screen.getByText('弹窗标题')).toBeInTheDocument();
  });
});
