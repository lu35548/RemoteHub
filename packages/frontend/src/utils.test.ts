import { describe, expect, it, vi } from 'vitest';
import { downloadBlob, formatTime } from './utils';

// 票 #58：RDP utils（isRdpConfigured/markRdpConfigured/downloadRdpFile/generateRdpRegistryFile）
// 随 Zap 死链路砍除，用例同步删除。

// formatTime（P0-9 从 AdminDashboardPage 提升）：MM-DD HH:mm 形状（toLocaleString 受运行时区影响，断形状不断具体值）
describe('formatTime（票 #23）', () => {
  it('ISO 时间 → MM-DD HH:mm', () => {
    expect(formatTime('2026-09-23T08:05:00.000Z')).toMatch(/^\d{2}-\d{2} \d{2}:\d{2}$/);
  });
});

// downloadBlob（票 #23 review 收敛：rdp/csv 两处 a[download] 机制共享）
describe('downloadBlob（票 #23）', () => {
  it('blob → a[download] 触发保存并回收 objectURL', () => {
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn().mockReturnValue('blob:m'), configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    let clicked: HTMLAnchorElement | undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      // a.click() 无参调用，取元素只能经 this（jsdom 场景的正当 alias）
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      clicked = this;
    });

    downloadBlob(new Blob(['x'], { type: 'text/csv' }), 'f.csv');

    expect(clicked?.download).toBe('f.csv');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:m');

    vi.restoreAllMocks();
  });
});
