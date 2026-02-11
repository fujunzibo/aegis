import { Capacitor } from '@capacitor/core';

// 服务器配置管理
export const SERVER_CONFIG = {
  // 根据环境自动选择服务器地址（优先使用HTTPS）
  getApiBaseUrl: () => {
    // 在浏览器扩展内运行时，使用部署的后端 API（安装即用，无需本机跑服务）
    if (typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:') {
      const url = (import.meta.env.VITE_EXTENSION_API_URL as string) || '';
      if (url) return url.replace(/\/$/, '');
      return '';
    }
    // 在移动端（Android/iOS）使用本地服务器
    if (Capacitor.isNativePlatform()) {
      return 'http://localhost:3003';
    }
    
    // 在生产环境中，优先使用HTTPS
    const protocol = window.location.protocol;
    const isHttps = protocol === 'https:' || window.location.hostname === 'localhost';
    
    // 在开发环境中使用localhost (HTTPS)
    if (import.meta.env.DEV || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return 'https://localhost:3003';
    }
    
    // 在生产环境中，尝试多种方式获取服务器地址
    // 1. 首先尝试从localStorage获取用户配置的IP
    const savedIP = localStorage.getItem('serverIP');
    if (savedIP) {
      return `https://${savedIP}:3003`;
    }
    
    // 2. 尝试使用当前域名
    const hostname = window.location.hostname;
    
    // 3. 使用当前域名（保持协议一致）
    return `${protocol}//${hostname}:3003`;
  },

  getProxyBaseUrl: () => {
    // 在浏览器扩展内运行时，使用部署的代理地址
    if (typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:') {
      const url = (import.meta.env.VITE_EXTENSION_PROXY_URL as string) || (import.meta.env.VITE_EXTENSION_API_URL as string) || '';
      if (url) return url.replace(/\/$/, '');
      return '';
    }
    // 在生产环境中，优先使用HTTPS
    const protocol = window.location.protocol;
    const isHttps = protocol === 'https:' || window.location.hostname === 'localhost';
    
    // 在开发环境中使用localhost (HTTPS)
    if (import.meta.env.DEV || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return 'https://localhost:3001';
    }
    
    // 在生产环境中，尝试多种方式获取服务器地址
    // 1. 首先尝试从localStorage获取用户配置的IP
    const savedIP = localStorage.getItem('serverIP');
    if (savedIP) {
      return `https://${savedIP}:3001`;
    }
    
    // 2. 尝试使用当前域名
    const hostname = window.location.hostname;
    
    // 3. 使用当前域名（保持协议一致）
    return `${protocol}//${hostname}:3001`;
  },

  // 获取完整的API端点
  getApiEndpoint: (path: string) => {
    return `${SERVER_CONFIG.getApiBaseUrl()}${path}`;
  },

  // 获取完整的代理端点
  getProxyEndpoint: (path: string) => {
    return `${SERVER_CONFIG.getProxyBaseUrl()}${path}`;
  }
};

// 导出常用端点
export const API_ENDPOINTS = {
  // API端点
  LOGIN: () => SERVER_CONFIG.getApiEndpoint('/api/login'),
  REGISTER: () => SERVER_CONFIG.getApiEndpoint('/api/register'),
  WALLETS: () => SERVER_CONFIG.getApiEndpoint('/api/wallets'),
  HEALTH: () => SERVER_CONFIG.getApiEndpoint('/api/health'),
  
  // 代理端点
  COINGECKO: () => SERVER_CONFIG.getProxyEndpoint('/api/coingecko'),
  COINCAP: () => SERVER_CONFIG.getProxyEndpoint('/api/coincap'),
  CRYPTOCOMPARE: () => SERVER_CONFIG.getProxyEndpoint('/api/cryptocompare'),
  WORLD_CHAIN_RPC: () => SERVER_CONFIG.getProxyEndpoint('/api/rpc/world-chain'),
  ANKR_WORLD_RPC: () => SERVER_CONFIG.getProxyEndpoint('/api/rpc/ankr-world'),
  PUBLICNODE_WORLD_RPC: () => SERVER_CONFIG.getProxyEndpoint('/api/rpc/publicnode-world')
};
