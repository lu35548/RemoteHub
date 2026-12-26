import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider, redirect } from 'react-router-dom';
import { getAccessToken, refreshAccessToken } from './api/client.js';
import { UIProvider } from './components/UIComponents.js';
import App from './App.js';
import LoginPage from './components/LoginPage.js';
import MfaChallengePage from './components/MfaChallengePage.js';
import ForgotPasswordPage from './components/ForgotPasswordPage.js';
import ResetPasswordPage from './components/ResetPasswordPage.js';
import AdminDashboardPage from './components/AdminDashboardPage.js';
import AuditLogsPage from './components/AuditLogsPage.js';
import BackupsPage from './components/BackupsPage.js';
import AdminProjectsPage from './pages/AdminProjectsPage.js';
import NotFoundPage from './pages/NotFoundPage.js';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

// 已登录访问 /login → 弹回主界面；未登录访问 / → 弹回登录页（对称守卫，v1 条件渲染的路由化）
async function requireAuth() {
  if (!getAccessToken()) throw redirect('/login');
  return null;
}

async function requireUnauth() {
  if (getAccessToken()) throw redirect('/');
  return null;
}

async function bootstrap() {
  // 页面刷新：先尝试 refresh 恢复会话（httpOnly cookie → 内存 access token）
  // 复用 client 的单飞 refresh，避免重复实现
  await refreshAccessToken();

  // router 必须在 refresh 之后创建：createBrowserRouter 创建即 initialize 并同步执行
  // 初始 loader（react-router 7 源码行为）——顶层创建会在 token 恢复前跑守卫，
  // 已登录用户整页刷新会被误判未登录踢回 /login（曾潜伏至 T10 才暴露）
  const router = createBrowserRouter([
    { path: '/', loader: requireAuth, element: <App /> },
    { path: '/login', loader: requireUnauth, element: <LoginPage /> },
    // 2FA 挑战页（票 #31）：requireUnauth 域（挑战期间无 access token）；
    // mfaPending 内存态丢失（刷新/直达）时页面级弹回 /login 重走密码
    { path: '/mfa', loader: requireUnauth, element: <MfaChallengePage /> },
    // 密码重置（票 #29）：requireUnauth 域——已登录用户访问弹回主界面
    { path: '/forgot-password', loader: requireUnauth, element: <ForgotPasswordPage /> },
    { path: '/reset-password', loader: requireUnauth, element: <ResetPasswordPage /> },
    // /admin 两页（票 #21）：loader 只验登录（第一段），admin 角色在页面组件内校验（第二段）——
    // access token payload 仅 { userId } 无 role，不动 jwt.ts 一期签名契约
    { path: '/admin/dashboard', loader: requireAuth, element: <AdminDashboardPage /> },
    { path: '/admin/audit-logs', loader: requireAuth, element: <AuditLogsPage /> },
    // 备份管理（票 #39，§19 预留第三页落位）：两段式同上——loader 只验登录，admin 在页面内校验
    { path: '/admin/backups', loader: requireAuth, element: <BackupsPage /> },
    // 项目管理（批 13b C1）：两段式同三 admin 页——loader 只验登录，admin 在页面内校验
    { path: '/admin/projects', loader: requireAuth, element: <AdminProjectsPage /> },
    // 自定义 404（票 #61）：catch-all 兜底,替代 React Router 框架默认英文文案
    { path: '*', element: <NotFoundPage /> },
  ]);

  const root = document.getElementById('root')!;
  createRoot(root).render(
    <UIProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </UIProvider>,
  );
}

document.getElementById('root')!.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100vh">加载中...</div>';
bootstrap();
