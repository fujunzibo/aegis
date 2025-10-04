// 代理环境配置
export const PROXY_CONFIG = {
  // 代理服务器设置
  proxy: {
    host: process.env.HTTP_PROXY_HOST || process.env.HTTPS_PROXY_HOST,
    port: process.env.HTTP_PROXY_PORT || process.env.HTTPS_PROXY_PORT,
    username: process.env.HTTP_PROXY_USER || process.env.HTTPS_PROXY_USER,
    password: process.env.HTTP_PROXY_PASS || process.env.HTTPS_PROXY_PASS
  },
  
  // API 超时设置（代理环境需要更长时间）
  timeouts: {
    coinGecko: 30000,    // 30秒
    cryptoCompare: 20000, // 20秒
    coinCap: 20000,      // 20秒
    direct: 15000        // 15秒
  },
  
  // 重试设置
  retry: {
    maxAttempts: 3,
    delay: 2000 // 2秒延迟
  },
  
  // SSL 设置
  ssl: {
    rejectUnauthorized: false, // 代理环境可能需要忽略SSL验证
    checkServerIdentity: false
  }
};

// 检查是否在代理环境中
export const isProxyEnvironment = () => {
  return !!(process.env.HTTP_PROXY || process.env.HTTPS_PROXY || process.env.ALL_PROXY);
};

// 获取代理配置
export const getProxyConfig = () => {
  if (isProxyEnvironment()) {
    console.log('🔧 Detected proxy environment, using proxy-optimized settings');
    return PROXY_CONFIG;
  }
  
  console.log('🌐 Direct internet connection detected');
  return {
    ...PROXY_CONFIG,
    timeouts: {
      coinGecko: 15000,
      cryptoCompare: 10000,
      coinCap: 10000,
      direct: 10000
    }
  };
};
