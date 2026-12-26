// packages/frontend/src/pages/NotFoundPage.tsx
// 票 #61：自定义 404 页——替代 React Router 框架默认英文文案。
// 视觉对齐登录页(暗底+光晕+玻璃卡),中文文案 + 返回工作台入口;
// 未登录点击入口会被 requireAuth loader 弹回 /login(与站内导航语义一致)。
import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

const NotFoundPage: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-950 relative overflow-hidden">
    <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
      <div className="absolute -top-[10%] -left-[10%] w-[40%] h-[40%] bg-blue-600/20 rounded-full blur-[120px] animate-pulse-slow" />
    </div>
    <div className="w-full max-w-md relative z-10 px-4">
      <div className="glass-panel rounded-3xl shadow-2xl p-8 animate-in fade-in-up duration-500">
        <div className="flex flex-col items-center text-center">
          <div className="w-14 h-14 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-900/50 mb-3 ring-1 ring-white/20">
            <Compass className="text-white w-7 h-7" />
          </div>
          <h1 className="text-4xl font-bold text-white tracking-tight">404</h1>
          <p className="text-slate-300 text-sm mt-2 font-medium">页面不存在</p>
          <p className="text-slate-400 text-xs mt-1.5">访问的路径不存在或已被移除，请检查地址是否正确。</p>
          <Link
            to="/"
            className="mt-6 w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-medium py-3 rounded-xl transition-all border border-white/10 flex items-center justify-center gap-2"
          >
            返回工作台
          </Link>
        </div>
      </div>
    </div>
  </div>
);

export default NotFoundPage;
