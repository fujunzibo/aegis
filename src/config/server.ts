// 服务器配置管理
export const SERVER_CONFIG = {
  // 根据环境自动选择服务器地址
  getApiBaseUrl: () => {
    // 在开发环境中使用localhost
    if (import.meta.env.DEV) {
      return 'http://localhost:3003';
    }
    
    // 在生产环境中，尝试多种方式获取服务器地址
    // 1. 首先尝试从localStorage获取用户配置的IP
    const savedIP = localStorage.getItem('serverIP');
    if (savedIP) {
      return `http://${savedIP}:3003`;
    }
    
    // 2. 尝试使用当前域名
    const protocol = window.location.protocol;
    const hostname = window.location.hostname;
    
    // 如果是localhost或127.0.0.1，说明是开发环境
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:3003';
    }
    
    // 3. 使用当前域名
    return `${protocol}//${hostname}:3003`;
  },

  getProxyBaseUrl: () => {
    // 在开发环境中使用localhost
    if (import.meta.env.DEV) {
      return 'http://localhost:3001';
    }
    
    // 在生产环境中，尝试多种方式获取服务器地址
    // 1. 首先尝试从localStorage获取用户配置的IP
    const savedIP = localStorage.getItem('serverIP');
    if (savedIP) {
      return `http://${savedIP}:3001`;
    }
    
    // 2. 尝试使用当前域名
    const protocol = window.location.protocol;
    const hostname = window.location.hostname;
    
    // 如果是localhost或127.0.0.1，说明是开发环境
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:3001';
    }
    
    // 3. 使用当前域名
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
