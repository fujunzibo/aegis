import { useEffect } from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { useSelector } from 'react-redux';
import { RootState } from './store';
import LoginPage from './pages/LoginPage';
import AppPage from './pages/AppPage';
import ExchangePage from './pages/ExchangePage';
import MultiChainPage from './pages/MultiChainPage';
import SendAssetPage from './pages/SendAssetPage';
import ExtensionSolanaBridge from './components/Wallet/ExtensionSolanaBridge';
import WalletConnectHost from './components/Wallet/WalletConnectHost';
import DappConnectHost from './components/Wallet/DappConnectHost';
import ExtensionPopupExpand from './components/common/ExtensionPopupExpand';
import { useWalletAutoLock } from './hooks/useWalletAutoLock';
import { openWalletConnectFromLink } from './services/walletConnectService';

// 内部组件，用于处理路由和 App 状态
function AppRoutes() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSelector((state: RootState) => state.user);
  useWalletAutoLock();

  useEffect(() => {
    // 检查路由和登录状态的函数
    const checkRouteAndAuth = () => {
      const currentPath = location.pathname;
      
      // 如果不在 React Router 管理的路径上，重定向到登录页
      const validPaths = ['/login', '/app', '/exchange', '/multichain', '/send'];
      if (!validPaths.includes(currentPath)) {
        console.log('检测到无效路径，重定向到登录页:', currentPath);
        navigate('/login', { replace: true });
        return;
      }
      
      // 如果未登录且不在登录页，重定向到登录页
      if (!user.isAuthenticated && currentPath !== '/login') {
        console.log('未登录，重定向到登录页');
        navigate('/login', { replace: true });
        return;
      }
      
      // 如果已登录且在登录页，重定向到主应用
      if (user.isAuthenticated && currentPath === '/login') {
        console.log('已登录，重定向到主应用');
        navigate('/app', { replace: true });
      }
    };

    // 使用 visibilitychange 事件监听应用从后台恢复（适用于所有平台）
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        // 应用从后台恢复
        console.log('应用从后台恢复');
        checkRouteAndAuth();
      }
    };

    // 使用 focus 事件作为补充（移动端）
    const handleFocus = () => {
      console.log('窗口获得焦点');
      checkRouteAndAuth();
    };

    // 在移动端，也监听 Cordova 的 resume 事件（如果可用）
    let resumeHandler: ((event: Event) => void) | null = null;
    if (Capacitor.isNativePlatform() && typeof document !== 'undefined') {
      resumeHandler = () => {
        console.log('Cordova resume 事件');
        checkRouteAndAuth();
      };
      document.addEventListener('resume', resumeHandler);
    }

    // 添加事件监听器
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    // 初始检查
    checkRouteAndAuth();

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      if (resumeHandler) {
        document.removeEventListener('resume', resumeHandler);
      }
    };
  }, [navigate, user.isAuthenticated, location.pathname]);

  // 确保路由正确初始化
  useEffect(() => {
    const currentPath = location.pathname;
    const validPaths = ['/login', '/app', '/exchange', '/multichain', '/send'];
    
    // 如果当前路径无效，重定向到登录页
    if (!validPaths.includes(currentPath)) {
      console.log('检测到无效路径，重定向到登录页:', currentPath);
      navigate('/login', { replace: true });
    }
  }, [location.pathname, navigate]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/app" element={<AppPage />} />
      <Route path="/exchange" element={<ExchangePage />} />
      <Route path="/multichain" element={<MultiChainPage />} />
      <Route path="/send" element={<SendAssetPage />} />
      <Route path="/" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

function isExtensionDocument(): boolean {
  return typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:';
}

function App() {
  // 在 Android 上为 body 添加 class，便于 CSS 单独调整（如 assets 页字段宽度/间距）
  useEffect(() => {
    if (!(Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')) return;
    document.body.classList.add('platform-android');
    let cancelled = false;
    (async () => {
      try {
        const { StatusBar } = await import('@capacitor/status-bar');
        const info = await StatusBar.getInfo();
        const height = (info as { height?: number }).height ?? 0;
        if (!cancelled) {
          document.documentElement.style.setProperty('--status-bar-inset', `${height > 0 ? height : 32}px`);
        }
      } catch {
        if (!cancelled) {
          document.documentElement.style.setProperty('--status-bar-inset', '32px');
        }
      }
    })();
    return () => {
      cancelled = true;
      document.body.classList.remove('platform-android');
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let remove = () => {};
    let cancelled = false;
    (async () => {
      try {
        const { App: NativeApp } = await import('@capacitor/app');
        const open = (url?: string | null) => {
          if (!url || !url.includes('wc:')) return;
          void openWalletConnectFromLink(url).catch((error) => console.error(error));
        };
        const launch = await NativeApp.getLaunchUrl();
        if (!cancelled) open(launch?.url);
        const listener = await NativeApp.addListener('appUrlOpen', (event) => open(event.url));
        remove = () => { void listener.remove(); };
      } catch (error) {
        console.error(error);
      }
    })();
    return () => {
      cancelled = true;
      remove();
    };
  }, []);

  const Router = isExtensionDocument() ? HashRouter : BrowserRouter;

  return (
    <Router>
      <ExtensionSolanaBridge />
      <WalletConnectHost />
      <DappConnectHost />
      <ExtensionPopupExpand />
      <AppRoutes />
    </Router>
  );
}

export default App;