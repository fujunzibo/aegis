import { assets } from './mockMarketData';

const API = {
  BINANCE: 'https://api.binance.com/api/v3',
  BINANCE_WS: 'wss://stream.binance.com:9443/ws'
};

// 添加 WebSocket URL 常量
// const BINANCE_WS_URL = 'wss://stream.binance.com:9443/ws/!ticker@arr';

export interface WebSocketTickerData {
  s: string;  // Symbol
  c: string;  // Current price
  P: string;  // Price change percentage
  v: string;  // Volume
}

interface WebSocketKlineData {
  e: string;  // Event type
  E: number;  // Event time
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
    v: string;  // Base asset volume
    n: number;  // Number of trades
    x: boolean; // Is this kline closed?
    q: string;  // Quote asset volume
    V: string;  // Taker buy base asset volume
    Q: string;  // Taker buy quote asset volume
  };
}

// interface BINANCEData {
//   id: string;
//   symbol: string;
//   name: string;
//   image: string;
//   current_price: number;
//   price_change_percentage_24h: number;
//   price_change_percentage_7d_in_currency?: number;
//   total_volume: number;
//   market_cap: number;
// }

// interface KlineData {
//   0: number;    // Open time
//   1: string;    // Open
//   2: string;    // High
//   3: string;    // Low
//   4: string;    // Close
//   5: string;    // Volume
// }

// WebSocket连接管理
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
  private lastPongTime: number = Date.now();

  private constructor() {}

  static getInstance(): WebSocketManager {
    if (!WebSocketManager.instance) {
      WebSocketManager.instance = new WebSocketManager();
    }
    return WebSocketManager.instance;
  }

  private getReconnectDelay(): number {
    // 指数退避策略，但有最大限制
    const delay = Math.min(
      this.INITIAL_RECONNECT_DELAY * Math.pow(2, this.reconnectCount),
      this.MAX_RECONNECT_DELAY
    );
    return delay;
  }

  private setupPingPong() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
    }

    this.pingInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        // 发送ping消息
        this.ws.send(JSON.stringify({ method: 'ping' }));

        // 检查上次pong时间，如果超过30秒没有收到pong，则重连
        if (Date.now() - this.lastPongTime > 30000) {
          console.warn('WebSocket: No pong received for 30 seconds, reconnecting...');
          this.reconnect();
        }
      }
    }, 15000); // 每15秒ping一次
  }

  private connect() {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    this.connectionStatus = 'connecting';
    console.log(`WebSocket: Attempting connection (attempt ${this.reconnectCount + 1}/${this.MAX_RECONNECT})`);

    try {
      const subscriptionString = Array.from(this.subscriptions).join('/');
      this.ws = new WebSocket(`${API.BINANCE_WS}/${subscriptionString}`);
      

      this.ws.onopen = () => {
        console.log('WebSocket: Connected successfully');
        this.connectionStatus = 'connected';
        this.reconnectCount = 0;
        this.setupPingPong();
        
        // 等待连接完全建立后再发送订阅
        setTimeout(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.subscriptions.forEach(subscription => {
              try {
                this.ws?.send(JSON.stringify({
                  method: 'SUBSCRIBE',
                  params: [subscription],
                  id: Date.now()
                }));
              } catch (error) {
                console.error('WebSocket: Failed to send subscription:', error);
              }
            });
          }
        }, 100);
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          // 处理pong消息
          if (data.result === 'pong') {
            this.lastPongTime = Date.now();
            return;
          }

          if (Array.isArray(data)) {
            this.tickerCallbacks.forEach(callback => callback(data));
          } else if (data.e === 'kline') {
            const symbol = data.s;
            const callbacks = this.klineCallbacks.get(symbol);
            if (callbacks) {
              callbacks.forEach(callback => callback(data));
            }
          }
        } catch (error) {
          console.error('WebSocket: Error processing message:', error);
        }
      };

      this.ws.onclose = (event) => {
        console.log(`WebSocket: Connection closed (code: ${event.code}, reason: ${event.reason})`);
        this.connectionStatus = 'disconnected';
        this.ws = null;
        
        if (this.pingInterval) {
          clearInterval(this.pingInterval);
          this.pingInterval = null;
        }

        this.handleReconnect();
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket: Error occurred:', error);
        this.connectionStatus = 'error';
        // 错误发生时不立即重连，让onclose处理重连
      };

    } catch (error) {
      console.error('WebSocket: Connection error:', error);
      this.connectionStatus = 'error';
      this.handleReconnect();
    }
  }

  private handleReconnect() {
    if (this.reconnectCount < this.MAX_RECONNECT) {
      this.reconnectCount++;
      const delay = this.getReconnectDelay();
      console.log(`WebSocket: Reconnecting in ${delay/1000} seconds...`);
      setTimeout(() => this.connect(), delay);
    } else {
      console.error('WebSocket: Max reconnection attempts reached');
      // 触发错误回调或使用备用数据源
      this.fallbackToMockData();
    }
  }

  private reconnect() {
    if (this.ws) {
      this.ws.close();
    }
  }

  private fallbackToMockData() {
    // 禁用模拟数据回退，确保不会显示模拟价格
    console.warn('WebSocket: Disabled fallback to mock data');
  }

  // 已禁用模拟ticker生成

  // 其他方法保持不变...
  subscribe(subscription: string) {
    this.subscriptions.add(subscription);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        method: 'SUBSCRIBE',
        params: [subscription],
        id: Date.now()
      }));
    } else {
      this.connect();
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
    this.subscribe('!ticker@arr');
  }

  removeTickerCallback(callback: (data: WebSocketTickerData[]) => void) {
    this.tickerCallbacks = this.tickerCallbacks.filter(cb => cb !== callback);
    if (this.tickerCallbacks.length === 0) {
      this.unsubscribe('!ticker@arr');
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
}

// 其余代码保持不变...
// const API_TIMEOUT = 50000;

// const fetchWithTimeout = async (url: string, options: RequestInit = {}) => {
//   const controller = new AbortController();
//   const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT);

//   try {
//     const response = await fetch(url, {
//       ...options,
//       signal: controller.signal
//     });
//     clearTimeout(timeoutId);
//     return response;
//   } catch (error) {
//     clearTimeout(timeoutId);
//     throw error;
//   }
// };

export const getRealtimePrice = async (symbol: string) => {
  // 只使用 WebSocket 数据，不再调用 REST API
  // 为常见代币提供合理的默认价格，避免 NaN 计算
  const defaultPrices: { [key: string]: string } = {
    'ETH': '4000',      // 以太坊默认价格
    'USDC': '1',        // USDC 默认价格
    'USDT': '1',        // USDT 默认价格
    'MANTA': '0.5',     // MANTA 默认价格
    'BTC': '60000',     // 比特币默认价格
    'BNB': '300',       // BNB 默认价格
    'MATIC': '0.8',     // MATIC 默认价格
    'AVAX': '30',       // AVAX 默认价格
  };
  
  const defaultPrice = defaultPrices[symbol.toUpperCase()] || '0';
  console.log(`使用默认价格: ${symbol} = ${defaultPrice}`);
  return defaultPrice;
};

// const get24hData = async (symbol: string) => {
//   try {
//     const response = await fetchWithTimeout(`${API.BINANCE}/ticker/24hr?symbol=${symbol}USDT`);
//     if (!response.ok) throw new Error('Failed to fetch 24h data');
//     const data = await response.json();
//     return {
//       price: data.lastPrice,
//       change24h: data.priceChangePercent,
//       volume: data.volume,
//     };
//   } catch (error) {
//     console.error(`Error fetching 24h data for ${symbol}:`, error);
//     const mockAsset = mockData.find((asset: { symbol: string; }) => asset.symbol === symbol);
//     return mockAsset ? {
//       price: mockAsset.price,
//       change24h: '0',
//       volume: '0'
//     } : null;
//   }
// };

export const getCryptoList = async () => {
  try {
    // 获取模拟数据
    console.log('Fetching crypto list data');
    
    // 扩展模拟数据集，添加更多加密货币
    const extendedAssets = [...assets];

    // 常见代币图标映射（优先使用稳定CDN）
    const iconMap: Record<string, string> = {
      MANA: 'https://assets.coingecko.com/coins/images/878/small/decentraland-mana.png',
      SAND: 'https://assets.coingecko.com/coins/images/12129/small/sand.png',
      AAVE: 'https://assets.coingecko.com/coins/images/12645/small/AAVE.png',
      UNI: 'https://assets.coingecko.com/coins/images/12504/small/uniswap-uni.png',
      LINK: 'https://assets.coingecko.com/coins/images/877/small/chainlink-new-logo.png',
      // Compound (COMP)
      COMP: 'https://assets.coingecko.com/coins/images/10775/small/COMP.png',
      BNT: 'https://assets.coingecko.com/coins/images/736/small/bancor-bnt.png',
      OMG: 'https://assets.coingecko.com/coins/images/776/small/OMG_Network.jpg',
      ZRX: 'https://assets.coingecko.com/coins/images/863/small/0x.png',
      XTZ: 'https://assets.coingecko.com/coins/images/976/small/Tezos-logo.png',
      BAT: 'https://assets.coingecko.com/coins/images/677/small/basic-attention-token.png',
      FTM: 'https://assets.coingecko.com/coins/images/4001/small/Fantom.png',
      BAL: 'https://assets.coingecko.com/coins/images/11683/small/Balancer.png',
      // Zilliqa (ZIL)
      ZIL: 'https://assets.coingecko.com/coins/images/2687/small/zilliqa.png',
      THETA: 'https://assets.coingecko.com/coins/images/2538/small/theta-token-logo.png',
      HBAR: 'https://assets.coingecko.com/coins/images/3688/small/hbar.png',
      KSM: 'https://assets.coingecko.com/coins/images/9568/small/KSM.png',
      REN: 'https://assets.coingecko.com/coins/images/3139/small/REN.png',
      MKR: 'https://assets.coingecko.com/coins/images/1364/small/Mark_Maker.png',
      FIL: 'https://assets.coingecko.com/coins/images/12817/small/filecoin.png',
      CHZ: 'https://assets.coingecko.com/coins/images/8834/small/CHZ_Token_updated.png',
      SKL: 'https://assets.coingecko.com/coins/images/13616/small/Logo.png',
      RVN: 'https://assets.coingecko.com/coins/images/3412/small/ravencoin.png',
      DASH: 'https://assets.coingecko.com/coins/images/19/small/dash-logo.png',
      LUNA: 'https://assets.coingecko.com/coins/images/25767/small/01_Luna_color.png',
      ONT: 'https://assets.coingecko.com/coins/images/3447/small/ONT.png',
      ENJ: 'https://assets.coingecko.com/coins/images/1102/small/enjin-coin-logo.png',
      SC: 'https://assets.coingecko.com/coins/images/289/small/siacoin.png',
      ONE: 'https://assets.coingecko.com/coins/images/4344/small/Y88JAze.png',
      XMR: 'https://assets.coingecko.com/coins/images/69/small/monero_logo.png',
      CAKE: 'https://assets.coingecko.com/coins/images/12632/small/pancakeswap-cake-logo.png',
      SUSHI: 'https://assets.coingecko.com/coins/images/12271/small/512x512_Sushi.png',
      SNX: 'https://assets.coingecko.com/coins/images/3406/small/SNX.png',
      EGLD: 'https://assets.coingecko.com/coins/images/12335/small/Elrond.png',
      WAVES: 'https://assets.coingecko.com/coins/images/425/small/waves.png',
      ICX: 'https://assets.coingecko.com/coins/images/61/small/icon2.png',
      HOT: 'https://assets.coingecko.com/coins/images/3348/small/Holologo_Profile.png',
      CTK: 'https://assets.coingecko.com/coins/images/13761/small/certik.png',
      ALGO: 'https://assets.coingecko.com/coins/images/4380/small/download.png',
      ZEC: 'https://assets.coingecko.com/coins/images/486/small/circle-zcash-color.png',
      ALPHA: 'https://assets.coingecko.com/coins/images/14197/small/AlphaToken_256x256.png',
      ANKR: 'https://assets.coingecko.com/coins/images/4324/small/U85xTl2.png',
      QTUM: 'https://assets.coingecko.com/coins/images/684/small/qtum.png',
      RUNE: 'https://assets.coingecko.com/coins/images/6595/small/RUNE.png',
      STORJ: 'https://assets.coingecko.com/coins/images/949/small/storj.png',
      KNC: 'https://assets.coingecko.com/coins/images/14899/small/knc-logo.png',
      VET: 'https://assets.coingecko.com/coins/images/1167/small/VET_Token_Blue_Icon.png',
      NEO: 'https://assets.coingecko.com/coins/images/480/small/NEO_512_512.png',
      BAND: 'https://assets.coingecko.com/coins/images/9545/small/Band_token_blue_v2.png',
      KAVA: 'https://assets.coingecko.com/coins/images/9761/small/kava.png',
      OGN: 'https://assets.coingecko.com/coins/images/3296/small/OGN.png',
      '1INCH': 'https://assets.coingecko.com/coins/images/13469/small/1inch-token.png',
      YFI: 'https://assets.coingecko.com/coins/images/11849/small/yearn-finance-yfi.png',
      GRT: 'https://assets.coingecko.com/coins/images/13397/small/Graph_Logo.png',
      FLOW: 'https://assets.coingecko.com/coins/images/13446/small/flow_logo.png',
      OP: 'https://assets.coingecko.com/coins/images/25244/small/optimism.png',
      DGB: 'https://assets.coingecko.com/coins/images/63/small/digibyte.png',
      EOS: 'https://assets.coingecko.com/coins/images/738/small/eos-eos-logo.png',
      NKN: 'https://assets.coingecko.com/coins/images/3375/small/nkn.png'
    };
    
    // 添加更多模拟数据
    const additionalCoins = [
      'LINK', 'UNI', 'AAVE', 'MATIC', 'ATOM', 'ALGO', 'VET', 'FIL', 
      'XTZ', 'EOS', 'XMR', 'DASH', 'ZEC', 'NEO', 'ONT', 'ICX', 
      'ZIL', 'BAT', 'RVN', 'WAVES', 'DGB', 'SC', 'HBAR', 'ONE',
      'FTM', 'EGLD', 'FLOW', 'CHZ', 'HOT', 'ENJ', 'MANA',
      'SAND', 'THETA', 'CRO', 'CAKE', 'COMP', 'SNX', 'YFI', 'MKR',
      'SUSHI', '1INCH', 'GRT', 'AVAX', 'LUNA', 'RUNE', 'KSM', 'KAVA',
      'CELO', 'QTUM', 'ZRX', 'OMG', 'KNC', 'BNT', 'REN', 'BAL',
      'STORJ', 'ANKR', 'BAND', 'SKL', 'NKN', 'OGN', 'CTK', 'ALPHA'
    ];
    
    // 为每个额外的币种创建模拟数据
    let id = assets.length + 1;
    const existingSymbols = new Set(extendedAssets.map(a => a.symbol));
    for (const symbol of additionalCoins) {
      if (existingSymbols.has(symbol)) continue; // 跳过已存在的币种，避免覆盖已有图标
      // 随机生成价格和变化率
      const price = (Math.random() * 100 + 1).toFixed(2);
      const change24h = (Math.random() * 20 - 10).toFixed(2);
      const change7d = (Math.random() * 40 - 20).toFixed(2);
      const volume = (Math.random() * 1000000000).toFixed(0);
      const marketCap = (Math.random() * 10000000000).toFixed(0);
      
      extendedAssets.push({
        id: id.toString(),
        symbol,
        name: symbol,
        icon: iconMap[symbol] || `/icons/${symbol.toLowerCase()}.png`,
        price,
        change24h,
        change7d,
        volume,
        marketCap
      });
      
      id++;
    }
    
    return extendedAssets;
  } catch (error) {
    console.error('Error fetching crypto list:', error);
    return assets;
  }
};

export const getCryptoKlines = async (symbol: string, interval: string) => {
  // 只使用 WebSocket 数据，不再调用 REST API
  // 返回模拟数据作为后备
  console.log(`使用模拟K线数据: ${symbol} ${interval}`);
  return generateMockKlineData(symbol, interval);
};

export const subscribeToKlineUpdates = (
  symbol: string,
  interval: string,
  callback: (data: WebSocketKlineData) => void
) => {
  const wsManager = WebSocketManager.getInstance();
  wsManager.addKlineCallback(symbol, interval, callback);
};

export const unsubscribeFromKlineUpdates = (
  symbol: string,
  interval: string,
  callback: (data: WebSocketKlineData) => void
) => {
  const wsManager = WebSocketManager.getInstance();
  wsManager.removeKlineCallback(symbol, interval, callback);
};

export const addPriceUpdateCallback = (callback: (data: WebSocketTickerData[]) => void) => {
  const wsManager = WebSocketManager.getInstance();
  wsManager.addTickerCallback(callback);
};

export const removePriceUpdateCallback = (callback: (data: WebSocketTickerData[]) => void) => {
  const wsManager = WebSocketManager.getInstance();
  wsManager.removeTickerCallback(callback);
};

const generateMockKlineData = (symbol: string, interval: string) => {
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

  // Use the assets array directly instead of mockData.assets
  const mockAsset = assets.find((asset) => asset.symbol === symbol);
  const basePrice = mockAsset ? parseFloat(mockAsset.price) : 100;
  const volatility = basePrice * 0.002;

  const klines = [];
  let currentPrice = basePrice;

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

  return klines;
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
// const getCoinGeckoData = async (page = 1, perPage = 50): Promise<BINANCEData[] | null> => {
//   try {
//     const response = await fetchWithTimeout(
//       `${API.BINANCE_WS}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${perPage}&page=${page}&sparkline=false&price_change_percentage=24h,7d`
//     );
//     if (!response.ok) throw new Error('Failed to fetch CoinGecko data');
//     const data = await response.json();
//     return data;
//   } catch (error) {
//     console.error('Error fetching from CoinGecko:', error);
//     return null;
//   }
// };

// 修改 WebSocket 连接逻辑，使用模拟数据更新
export const setupWebSocket = (callback: (data: WebSocketTickerData[]) => void) => {
  console.log('Setting up real WebSocket updates from Binance');
  const wsManager = WebSocketManager.getInstance();
  wsManager.addTickerCallback(callback);
  
  return () => {
    wsManager.removeTickerCallback(callback);
  };
};