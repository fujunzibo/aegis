import './polyfills';  // 确保这是第一个导入
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import store from './store';
import App from './App';
import './i18n';
import './index.css';
import './demo/multiChainDemo'; // 导入多链钱包演示

// 初始化本地服务器（Android/iOS）
import { initLocalServer, interceptFetch } from './services/localServerService';
import { Capacitor } from '@capacitor/core';

// 初始化WebSocket价格服务
// import { websocketPriceService } from './services/websocketPriceService';
console.log('🚀 初始化WebSocket价格服务...');

// 在移动端初始化本地服务器
if (Capacitor.isNativePlatform()) {
  console.log('📱 检测到移动端，安装 fetch 拦截器...');
  // 立即安装拦截器，确保所有 API 请求都能被拦截
  interceptFetch();
  
  console.log('📱 开始初始化本地服务器...');
  initLocalServer()
    .then(() => {
      console.log('✅ 本地服务器初始化成功');
    })
    .catch((error) => {
      console.error('❌ 本地服务器初始化失败:', error);
    });
}

function clearPersistedState() {
  localStorage.removeItem('reduxState');
  localStorage.removeItem('user');
  sessionStorage.clear();
}

// 清除之前的持久化状态
clearPersistedState();

const root = ReactDOM.createRoot(document.getElementById('root')!);

root.render(
  <React.StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </React.StrictMode>
);
