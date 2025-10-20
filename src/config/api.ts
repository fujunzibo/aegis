// API 配置 - 基于WebSocket的价格服务
export const API_CONFIG = {
  // 其他API配置
  ALCHEMY_API_KEY: import.meta.env.VITE_ALCHEMY_API_KEY || '',
  INFURA_API_KEY: import.meta.env.VITE_INFURA_API_KEY || '',
  COINGECKO_API_KEY: import.meta.env.VITE_COINGECKO_API_KEY || '',

  // WebSocket配置
  BINANCE_WS_URL: 'wss://stream.binance.com:9443/ws',
  OKX_WS_URL: 'wss://ws.okx.com:8443/ws/v5/public',

  // 请求配置
  REQUEST_TIMEOUT: 10000, // 10秒超时
  MAX_RETRIES: 3, // 最大重试次数
  RATE_LIMIT_DELAY: 1000, // 速率限制延迟（毫秒）
  
  // 价格缓存配置
  PRICE_CACHE_DURATION: 30000, // 30秒缓存
  WEBSOCKET_RECONNECT_DELAY: 1000, // WebSocket重连延迟
  MAX_WEBSOCKET_RECONNECT_ATTEMPTS: 10, // 最大重连次数
};

