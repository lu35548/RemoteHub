// packages/frontend/src/pages/NotFoundPage.test.tsx
// 票 #61：自定义 404 页行为锁——中文文案 + 返回工作台入口。
// main.tsx 路由表 catch-all 接线(createBrowserRouter)有 bootstrap 副作用,组件级测试锁形态,
// 路由接线由真机验收覆盖。
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotFoundPage from './NotFoundPage';

describe('NotFoundPage（票 #61）', () => {
  it('渲染中文 404 文案 + 返回工作台入口指向 /', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByText('页面不存在')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: '返回工作台' });
    expect(link).toHaveAttribute('href', '/');
  });
});
