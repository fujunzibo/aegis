import { assets } from './mockMarketData';
import { websocketPriceService } from '../services/websocketPriceService';

const API = {
  BINANCE: 'https://api.binance.com/api/v3',
  BINANCE_WS: 'wss://stream.binance.com:9443/ws'
};

export interface WebSocketTickerData {
  s: string;  // Symbol
  c: string;  // Current price
  P: string;  // Price change percentage
  v: string;  // Volume
}

interface WebSocketKlineData {
  e: string;  // Event type
  E: number;
  s: string;  // Symbol
  k: {
    t: number;  // Kline start time
    T: number;  // Kline close time
    s: string;  // Symbol
    i: string;  // Interval
    f: number;  // First trade ID
    L: number;  // Last trade ID
    o: string;  // Open price
    c: string;  // Close price
    h: string;  // High price
    l: string;  // Low price
    v: string;  // Volume
    n: number;  // Number of trades
    x: boolean; // Is this kline closed?
    q: string;  // Quote asset volume
    V: string;  // Taker buy base asset volume
    Q: string;  // Taker buy quote asset volume
    B: string;  // Ignore
  };
}

// interface BINANCEData {
//   symbol: string;
//   price: string;
//   change24h: string;
//   change7d: string;
//   volume: string;
//   marketCap: string;
// }

class WebSocketManager {
  private static instance: WebSocketManager;
  private ws: WebSocket | null = null;
  private reconnectCount = 0;
  private readonly MAX_RECONNECT = 10; // 增加最大重连次数
  private readonly INITIAL_RECONNECT_DELAY = 1000; // 初始重连延迟（毫秒）
  private readonly MAX_RECONNECT_DELAY = 30000; // 最大重连延迟（毫秒）
  private subscriptions: Set<string> = new Set();
  private tickerCallbacks: ((data: WebSocketTickerData[]) => void)[] = [];
  private klineCallbacks: Map<string, ((data: WebSocketKlineData) => void)[]> = new Map();
  private connectionStatus: 'connecting' | 'connected' | 'disconnected' | 'error' = 'disconnected';
  private pingInterval: NodeJS.Timeout | null = null;
  // private lastPongTime: number = Date.now();

  private constructor() {
    this.connect();
  }

  static getInstance(): WebSocketManager {
    if (!WebSocketManager.instance) {
      WebSocketManager.instance = new WebSocketManager();
    }
    return WebSocketManager.instance;
  }

  private connect() {
    if (this.ws?.readyState === WebSocket.OPEN) {
      return;
    }

    // 清理之前的连接
    this.cleanup();

    this.connectionStatus = 'connecting';
    console.log('Connecting to Binance WebSocket...');

    try {
      this.ws = new WebSocket(API.BINANCE_WS);

      this.ws.onopen = () => {
        console.log('✅ Binance WebSocket connected');
        this.connectionStatus = 'connected';
        this.reconnectCount = 0;
        this.startPingInterval();
        this.resubscribe();
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleMessage(data);
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      this.ws.onclose = (event) => {
        console.log('WebSocket closed:', event.code, event.reason);
        this.connectionStatus = 'disconnected';
        this.cleanup();
        
        // 只有在非正常关闭时才重连
        if (event.code !== 1000) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        this.connectionStatus = 'error';
        this.cleanup();
      };

    } catch (error) {
      console.error('Failed to create WebSocket connection:', error);
      this.connectionStatus = 'error';
      this.cleanup();
      this.scheduleReconnect();
    }
  }

  private startPingInterval() {
    this.stopPingInterval();
    this.pingInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ method: 'PING' }));
          // this.lastPongTime = Date.now();
        } catch (error) {
          console.error('Error sending ping:', error);
          this.stopPingInterval();
        }
      } else {
        // WebSocket已关闭，停止ping
        this.stopPingInterval();
      }
    }, 30000); // 每30秒发送一次ping
  }
  
  private stopPingInterval() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private cleanup() {
    this.stopPingInterval();
    
    if (this.ws) {
      // 移除所有事件监听器
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      
      // 关闭WebSocket连接
      if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
        this.ws.close();
      }
      
      this.ws = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectCount >= this.MAX_RECONNECT) {
      console.error('Max reconnection attempts reached');
      return;
    }

    const delay = Math.min(
      this.INITIAL_RECONNECT_DELAY * Math.pow(2, this.reconnectCount),
      this.MAX_RECONNECT_DELAY
    );

    console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectCount + 1}/${this.MAX_RECONNECT})`);
    
    setTimeout(() => {
      this.reconnectCount++;
      this.connect();
    }, delay);
  }

  private resubscribe() {
    if (this.ws?.readyState === WebSocket.OPEN && this.subscriptions.size > 0) {
      console.log('Resubscribing to channels...');
      this.subscriptions.forEach(subscription => {
        this.ws?.send(JSON.stringify({
          method: 'SUBSCRIBE',
          params: [subscription],
          id: Date.now()
        }));
      });
    }
  }

  private handleMessage(data: any) {
    if (data.result !== null) {
      // 订阅确认消息
      return;
    }

    if (data.method === 'PONG') {
      // this.lastPongTime = Date.now();
      return;
    }

    if (Array.isArray(data)) {
      // 批量ticker数据
      this.tickerCallbacks.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error('Error in ticker callback:', error);
        }
      });
    } else if (data.k) {
      // K线数据
      const symbol = data.k.s;
      const callbacks = this.klineCallbacks.get(symbol) || [];
      callbacks.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error('Error in kline callback:', error);
        }
      });
    }
  }

  subscribe(subscription: string) {
    this.subscriptions.add(subscription);
    
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        method: 'SUBSCRIBE',
        params: [subscription],
        id: Date.now()
      }));
    }
  }

  unsubscribe(subscription: string) {
    this.subscriptions.delete(subscription);
    
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        method: 'UNSUBSCRIBE',
        params: [subscription],
        id: Date.now()
      }));
    }
  }

  addTickerCallback(callback: (data: WebSocketTickerData[]) => void) {
    this.tickerCallbacks.push(callback);
  }

  removeTickerCallback(callback: (data: WebSocketTickerData[]) => void) {
    const index = this.tickerCallbacks.indexOf(callback);
    if (index > -1) {
      this.tickerCallbacks.splice(index, 1);
    }
  }

  addKlineCallback(symbol: string, interval: string, callback: (data: WebSocketKlineData) => void) {
    const subscription = `${symbol.toLowerCase()}@kline_${interval}`;
    const callbacks = this.klineCallbacks.get(symbol) || [];
    callbacks.push(callback);
    this.klineCallbacks.set(symbol, callbacks);
    this.subscribe(subscription);
  }

  removeKlineCallback(symbol: string, interval: string, callback: (data: WebSocketKlineData) => void) {
    const subscription = `${symbol.toLowerCase()}@kline_${interval}`;
    const callbacks = this.klineCallbacks.get(symbol) || [];
    const newCallbacks = callbacks.filter(cb => cb !== callback);
    if (newCallbacks.length === 0) {
      this.klineCallbacks.delete(symbol);
      this.unsubscribe(subscription);
    } else {
      this.klineCallbacks.set(symbol, newCallbacks);
    }
  }

  getConnectionStatus() {
    return this.connectionStatus;
  }

  disconnect() {
    console.log('Disconnecting WebSocket...');
    this.cleanup();
    this.connectionStatus = 'disconnected';
  }

  destroy() {
    console.log('Destroying WebSocket manager...');
    this.disconnect();
    this.tickerCallbacks = [];
    this.klineCallbacks.clear();
    this.subscriptions.clear();
    WebSocketManager.instance = null as any;
  }
}

// 加速首屏：可选是否加载扩展代币列表（为避免阻塞，默认关闭）
// 设置为 true 以显示更多币种
const ENABLE_EXTRA_COINS = true;

export const getRealtimePrice = async (symbol: string) => {
  try {
    console.log(`🔄 获取 ${symbol} 实时价格...`);
    
    // 使用价格服务获取实时价格
    const { getTokenPrice } = await import('../services/price');
    const realTimePrice = await getTokenPrice(symbol, 'ETHEREUM');
    
    if (realTimePrice > 0) {
      console.log(`✅ ${symbol} 实时价格: $${realTimePrice.toFixed(2)}`);
      return realTimePrice.toFixed(2);
    } else {
      console.warn(`⚠️ ${symbol}: 无法获取实时价格，使用默认价格`);
      // 回退到默认价格
  const defaultPrices: { [key: string]: string } = {
        'ETH': '4500', 'USDC': '1', 'USDT': '1', 'MANTA': '0.5',
        'BTC': '60000', 'BNB': '300', 'MATIC': '0.8', 'AVAX': '30',
      };
      return defaultPrices[symbol.toUpperCase()] || '0';
    }
  } catch (error) {
    console.error(`❌ 获取 ${symbol} 实时价格失败:`, error);
    return '0';
  }
};

  // 添加缓存机制 - 缩短缓存时间以确保实时性
  const cryptoListCache = new Map<string, { data: any[]; timestamp: number }>();
  const CACHE_DURATION = 10 * 1000; // 10秒缓存，确保实时性

export const getCryptoList = async () => {
  try {
    // 检查缓存 - 但优先使用实时WebSocket数据
    const cacheKey = 'crypto_list';
    const cached = cryptoListCache.get(cacheKey);
    
    // 使用WebSocket价格服务获取实时价格
    const allWebSocketPrices = websocketPriceService.getAllPrices();
    const wsStatus = websocketPriceService.getConnectionStatus();
    
    // 如果WebSocket已连接且有实时数据，忽略缓存
    if (wsStatus.isConnected && allWebSocketPrices.size > 0) {
      console.log('🔄 使用WebSocket实时数据更新市场行情...');
    } else if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      console.log('Using cached crypto list data (WebSocket not available)');
      return cached.data;
    } else {
      console.log('🔄 获取市场数据...');
    }
    
    // 仅获取首屏（前100）资产的实时价格，优先渲染首屏
    const INITIAL_LIMIT = 100;
    const extendedAssets = [...assets.slice(0, INITIAL_LIMIT)];
    
    // 使用WebSocket价格数据更新资产价格
    const withRealPrices: typeof extendedAssets = [];
    let realTimeCount = 0;
    
    for (const asset of extendedAssets) {
      const wsPriceData = allWebSocketPrices.get(asset.symbol.toUpperCase());
      if (wsPriceData && wsPriceData.price > 0) {
        // 使用WebSocket实时数据
        withRealPrices.push({ 
          ...asset, 
          price: wsPriceData.price.toFixed(2),
          change24h: wsPriceData.change24h.toFixed(2),
          volume: wsPriceData.volume24h ? (wsPriceData.volume24h / 1000000).toFixed(0) + 'M' : asset.volume
        });
        realTimeCount++;
      } else {
        // 如果WebSocket没有数据，保持原价格
        withRealPrices.push(asset);
      }
    }
    
    console.log(`✅ 更新了 ${realTimeCount}/${extendedAssets.length} 个代币的实时价格`);
    
    extendedAssets.length = 0;
    extendedAssets.push(...withRealPrices);
    
    // 添加更多代币并获取实时价格（已默认关闭以加快加载）
    const additionalCoinsList = [
      // 主要代币
      'LTC', 'BCH', 'XLM', 'TRX', 'XMR', 'DASH', 'ZEC', 'ETC', 'NEAR', 'FTM',
      'EGLD', 'FLOW', 'HBAR', 'ONE', 'LUNA', 'RUNE', 'KSM', 'KAVA', 'APT', 'SUI',
      'SEI', 'INJ', 'TIA', 'DYM', 'PENDLE',
      
      // Layer 2 代币
      'OP', 'ARB', 'IMX', 'METIS', 'BOBA', 'LRC', 'ZKSYNC',
      
      // 隐私币
      'SCRT', 'BEAM', 'GRIN',
      
      // 存储和基础设施
      'STORJ', 'ANKR', 'BAND', 'SKL', 'NKN', 'OGN', 'CTK', 'ALPHA', 'RNDR', 'HNT',
      'IOTX', 'THETA', 'TFUEL',
      
      // 游戏和NFT
      'MANA', 'SAND', 'ENJ', 'AXS', 'GALA', 'ILV', 'SLP', 'CHZ', 'HOT', 'WIN',
      'BTT', 'JST', 'SUN',
      
      // 稳定币
      'DAI', 'BUSD', 'TUSD', 'USDP', 'FRAX', 'LUSD', 'SUSD', 'GUSD', 'HUSD',
      'USDN', 'USTC', 'LUNC',
      
      // 交易所代币
      'CRO', 'KCS', 'LEO', 'HT', 'OKB', 'FTT', 'GT', 'CAKE', 'BAKE', 'SXP',
      
      // DeFi 代币
      'LINK', 'UNI', 'AAVE', 'COMP', 'SNX', 'YFI', 'MKR', 'SUSHI', '1INCH', 'GRT',
      'CRV', 'BAL', 'LDO', 'CVX', 'FXS', 'LQTY', 'RPL', 'APE', 'GMX',
      
      // 新兴代币
      'PEPE', 'SHIB', 'DOGE', 'FLOKI', 'BONK', 'WIF', 'BOME', 'POPCAT', 'MEW',
      'MYRO', 'SLERF', 'PNUT', 'ACT', 'GOAT',
      
      // AI 代币
      'FET', 'AGIX', 'OCEAN', 'RLC', 'NMR', 'CTXC', 'DBC',
      
      // 跨链代币
      'WETH', 'WBTC', 'WBNB', 'WMATIC', 'WAVAX', 'WFTM',
      
      // 其他热门代币
      'BAT', 'RVN', 'WAVES', 'DGB', 'SC', 'QTUM', 'OMG', 'ZRX', 'BSV'
    ];
    
    if (ENABLE_EXTRA_COINS) {
      // 为额外代币获取实时价格
      let id = extendedAssets.length + 1;
      const existingSymbols = new Set(extendedAssets.map(a => a.symbol));
      
      // 预先导入价格服务，避免在循环中重复导入
      let priceService: { getTokenPrice: (symbol: string, network: string) => Promise<number> } | null = null;
      try {
        priceService = await import('../services/price');
      } catch (error) {
        console.warn('无法加载价格服务，将仅使用WebSocket数据');
      }
      
      for (const symbol of additionalCoinsList) {
        if (existingSymbols.has(symbol)) continue;
        
        try {
          // 优先从WebSocket价格服务获取实时价格
          const wsPriceData = allWebSocketPrices.get(symbol.toUpperCase());
          
          if (wsPriceData && wsPriceData.price > 0) {
            // 使用WebSocket实时数据
            extendedAssets.push({
              id: id.toString(),
              symbol,
              name: symbol,
              icon: `/icons/${symbol.toLowerCase()}.png`,
              price: wsPriceData.price.toFixed(2),
              change24h: wsPriceData.change24h.toFixed(2),
              change7d: (Math.random() * 40 - 20).toFixed(2),
              volume: wsPriceData.volume24h ? (wsPriceData.volume24h / 1000000).toFixed(0) + 'M' : (Math.random() * 1000000000).toFixed(0),
              marketCap: (Math.random() * 10000000000).toFixed(0)
            });
          } else if (priceService) {
            // 如果WebSocket没有数据，尝试从价格服务获取
            try {
              const realTimePrice = await priceService.getTokenPrice(symbol, 'ETHEREUM');
              
              if (realTimePrice > 0) {
                extendedAssets.push({
                  id: id.toString(),
                  symbol,
                  name: symbol,
                  icon: `/icons/${symbol.toLowerCase()}.png`,
                  price: realTimePrice.toFixed(2),
                  change24h: (Math.random() * 20 - 10).toFixed(2),
                  change7d: (Math.random() * 40 - 20).toFixed(2),
                  volume: (Math.random() * 1000000000).toFixed(0),
                  marketCap: (Math.random() * 10000000000).toFixed(0)
                });
                console.log(`✅ ${symbol}: 从价格服务获取价格 $${realTimePrice.toFixed(2)}`);
              } else {
                // 即使没有价格数据，也显示币种（使用默认价格）
                extendedAssets.push({
                  id: id.toString(),
                  symbol,
                  name: symbol,
                  icon: `/icons/${symbol.toLowerCase()}.png`,
                  price: '0.00',
                  change24h: '0.00',
                  change7d: '0.00',
                  volume: '0',
                  marketCap: '0'
                });
                console.log(`⚠️ ${symbol}: 无法获取价格，使用默认值`);
              }
            } catch (priceError) {
              // 价格服务也失败时，仍然显示币种
              extendedAssets.push({
                id: id.toString(),
                symbol,
                name: symbol,
                icon: `/icons/${symbol.toLowerCase()}.png`,
                price: '0.00',
                change24h: '0.00',
                change7d: '0.00',
                volume: '0',
                marketCap: '0'
              });
              console.warn(`⚠️ ${symbol}: 价格获取失败，使用默认值`);
            }
          } else {
            // 如果价格服务不可用，仍然显示币种
            extendedAssets.push({
              id: id.toString(),
              symbol,
              name: symbol,
              icon: `/icons/${symbol.toLowerCase()}.png`,
              price: '0.00',
              change24h: '0.00',
              change7d: '0.00',
              volume: '0',
              marketCap: '0'
            });
            console.log(`⚠️ ${symbol}: 价格服务不可用，使用默认值`);
          }
        } catch (error) {
          console.error(`❌ ${symbol}: 处理失败`, error);
        }
      
        id++;
      }
    }
    
    // 缓存结果
    cryptoListCache.set(cacheKey, {
      data: extendedAssets,
      timestamp: Date.now()
    });
    
    console.log(`✅ 市场数据已加载，共 ${extendedAssets.length} 个代币`);
    return extendedAssets;
  } catch (error) {
    console.error('Error fetching crypto list:', error);
    return assets;
  }
};

export const getCryptoKlines = async (symbol: string, interval: string) => {
  // 使用最新价格生成K线数据
  console.log(`获取K线数据: ${symbol} ${interval}`);
  return await generateMockKlineData(symbol, interval);
};

export const setupWebSocket = (callback: (data: WebSocketTickerData[]) => void) => {
  const wsManager = WebSocketManager.getInstance();
  wsManager.addTickerCallback(callback);
  
  // 订阅所有代币的ticker数据
  const symbols = ['btcusdt', 'ethusdt', 'bnbusdt', 'adausdt', 'xrpusdt', 'solusdt', 'dogeusdt', 'avaxusdt', 'maticusdt', 'dotusdt'];
  symbols.forEach(symbol => {
    wsManager.subscribe(`${symbol}@ticker`);
  });
  
  // 完整清理：移除回调并取消订阅，避免重复推送与泄露
  return () => {
    try {
      wsManager.removeTickerCallback(callback);
      symbols.forEach(symbol => {
        wsManager.unsubscribe(`${symbol}@ticker`);
      });
    } catch (error) {
      console.error('Error during WebSocket cleanup:', error);
    }
  };
};

export const disconnectWebSocket = () => {
  const wsManager = WebSocketManager.getInstance();
  wsManager.disconnect();
};

export const destroyWebSocket = () => {
  const wsManager = WebSocketManager.getInstance();
  wsManager.destroy();
};

export const addPriceUpdateCallback = (callback: (data: WebSocketTickerData[]) => void) => {
  const wsManager = WebSocketManager.getInstance();
  wsManager.addTickerCallback(callback);
};

export const removePriceUpdateCallback = (callback: (data: WebSocketTickerData[]) => void) => {
  const wsManager = WebSocketManager.getInstance();
  wsManager.removeTickerCallback(callback);
};

// 强制刷新市场数据（清除缓存）
export const forceRefreshMarketData = () => {
  cryptoListCache.clear();
  console.log('🔄 已清除市场数据缓存，下次获取将使用最新数据');
};

// 获取WebSocket价格服务状态
export const getWebSocketPriceStatus = () => {
  return websocketPriceService.getConnectionStatus();
};

const generateMockKlineData = async (symbol: string, interval: string) => {
  const now = Date.now();
  const intervalMs = {
    '1m': 60000,
    '3m': 180000,
    '5m': 300000,
    '15m': 900000,
    '30m': 1800000,
    '1h': 3600000,
    '2h': 7200000,
    '4h': 14400000,
    '6h': 21600000,
    '8h': 28800000,
    '12h': 43200000,
    '1d': 86400000,
    '3d': 259200000,
    '1w': 604800000,
    '1M': 2592000000,
  }[interval] || 60000;

  // 获取实时价格作为基础价格
  let basePrice = 100; // 默认价格
  try {
    console.log(`📊 获取 ${symbol} 实时价格用于K线数据...`);
    const { getTokenPrice } = await import('../services/price');
    const latestPrice = await getTokenPrice(symbol, 'ETHEREUM');
    if (latestPrice > 0) {
      basePrice = latestPrice;
      console.log(`✅ 使用实时价格 ${symbol}: $${basePrice}`);
    } else {
      console.warn(`⚠️ ${symbol}: 无法获取实时价格，使用默认价格`);
      basePrice = 100;
    }
  } catch (error) {
    console.error(`❌ 获取 ${symbol} 实时价格失败:`, error);
    basePrice = 100;
  }

  const volatility = basePrice * 0.002;
  const klines = [];
  let currentPrice = basePrice;

  // 生成历史数据，从过去到现在
  for (let i = 0; i < 100; i++) {
    const time = now - (100 - i) * intervalMs;
    const change = (Math.random() - 0.5) * volatility;
    currentPrice = Math.max(0, currentPrice + change);

    klines.push({
      time,
      open: currentPrice,
      high: currentPrice * (1 + Math.random() * 0.001),
      low: currentPrice * (1 - Math.random() * 0.001),
      close: currentPrice * (1 + (Math.random() - 0.5) * 0.0005),
      volume: Math.floor(currentPrice * Math.random() * 100)
    });
  }

  // 确保最后一个数据点是最新价格
  if (klines.length > 0) {
    klines[klines.length - 1].close = basePrice;
    klines[klines.length - 1].high = Math.max(klines[klines.length - 1].high, basePrice);
    klines[klines.length - 1].low = Math.min(klines[klines.length - 1].low, basePrice);
  }

  return klines;
};