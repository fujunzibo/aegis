// API Base URLs
export const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:3003';

// External API endpoints
export const EXTERNAL_APIS = {
  COINGECKO: 'https://api.coingecko.com/api/v3',
  BINANCE: 'https://api.binance.com/api/v3',
  ETHERSCAN: 'https://api.etherscan.io/api',
  OPTIMISM_SCAN: 'https://api-optimistic.etherscan.io/api',
  ARBITRUM_SCAN: 'https://api.arbiscan.io/api',
  BLAST_SCAN: 'https://api.blastscan.io/api',
  MANTA_SCAN: 'https://pacific-explorer.manta.network/api'
};

// Network RPC URLs
export const RPC_URLS = {
  ETHEREUM: 'https://eth.llamarpc.com',
  OPTIMISM: 'https://optimism.llamarpc.com',
  ARBITRUM: 'https://arbitrum.llamarpc.com',
  BLAST: 'https://rpc.blast.io',
  MANTA: 'https://pacific-rpc.manta.network/http'
};

// DEX API endpoints
export const DEX_APIS = {
  ETHEREUM: {
    UNISWAP: {
      ROUTER: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      QUOTER: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
    }
  },
  OPTIMISM: {
    UNISWAP: {
      ROUTER: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      QUOTER: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
    }
  },
  ARBITRUM: {
    UNISWAP: {
      ROUTER: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      QUOTER: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
    }
  },
  BLAST: {
    THRUSTER: {
      ROUTER: '0x0716372f4e7e2dE14f4aEA6D44c132c0EF486799',
      QUOTER: '0x0716372f4e7e2dE14f4aEA6D44c132c0EF486799'
    }
  },
  MANTA: {
    QUICKSWAP: {
      ROUTER: '0xF6Ad3CcF71Abb3E12beCf6b3D2a74C963859ADCd',
      QUOTER: '0x55BeE1bD3Eb9986f6d2d963278de09eE92a3eF1D'
    }
  }
};

// API endpoints for backend services
export const API_ENDPOINTS = {
  // Auth endpoints
  AUTH: {
    LOGIN: '/api/auth/login',
    REGISTER: '/api/auth/register',
    LOGOUT: '/api/auth/logout',
    REFRESH_TOKEN: '/api/auth/refresh-token'
  },
  
  // User endpoints
  USER: {
    PROFILE: '/api/user/profile',
    UPDATE_PROFILE: '/api/user/profile/update',
    CHANGE_PASSWORD: '/api/user/password/change'
  },
  
  // Wallet endpoints
  WALLET: {
    CREATE: '/api/wallet/create',
    IMPORT: '/api/wallet/import',
    LIST: '/api/wallet/list',
    BALANCE: '/api/wallet/balance',
    TRANSACTIONS: '/api/wallet/transactions'
  },
  
  // Market data endpoints
  MARKET: {
    PRICES: '/api/market/prices',
    HISTORY: '/api/market/history',
    STATS: '/api/market/stats'
  },
  
  // Exchange endpoints
  EXCHANGE: {
    QUOTE: '/api/exchange/quote',
    SWAP: '/api/exchange/swap',
    POOLS: '/api/exchange/pools'
  }
};

// WebSocket endpoints
export const WS_ENDPOINTS = {
  MARKET_DATA: 'wss://stream.binance.com:9443/ws/!ticker@arr',
  PRICE_FEED: `${API_BASE_URL}/ws/prices`
};

// API request timeouts (in milliseconds)
export const API_TIMEOUTS = {
  DEFAULT: 10000,
  LONG: 30000,
  SHORT: 5000
};

// API response status codes
export const API_STATUS = {
  SUCCESS: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  SERVER_ERROR: 500
};

// API error messages
export const API_ERRORS = {
  NETWORK_ERROR: 'Network error occurred',
  TIMEOUT: 'Request timed out',
  UNAUTHORIZED: 'Unauthorized access',
  SERVER_ERROR: 'Server error occurred',
  NOT_FOUND: 'Resource not found'
};

// API request headers
export const API_HEADERS = {
  'Content-Type': 'application/json',
  'Accept': 'application/json'
};

// API rate limiting
export const RATE_LIMITS = {
  REQUESTS_PER_MINUTE: 60,
  REQUESTS_PER_HOUR: 1000
};