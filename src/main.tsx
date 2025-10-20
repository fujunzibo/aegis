import './polyfills';  // 确保这是第一个导入
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import store from './store';
import App from './App';
import './i18n';
import './index.css';
import './demo/multiChainDemo'; // 导入多链钱包演示

// 初始化WebSocket价格服务
// import { websocketPriceService } from './services/websocketPriceService';
console.log('🚀 初始化WebSocket价格服务...');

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
