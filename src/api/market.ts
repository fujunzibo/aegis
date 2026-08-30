import { websocketPriceService } from '../services/websocketPriceService';

const API = {
  BINANCE: 'https://api.binance.com/api/v3',
  BINANCE_PROXY: '/binance-api',
  BINANCE_WS: 'wss://stream.binance.com:9443/ws',
  COINGECKO: 'https://api.coingecko.com/api/v3',
  COINGECKO_PROXY: '/coingecko'
};

// Symbol → CoinGecko ID mapping for batch market data fetching
const SYMBOL_TO_CG_ID: Record<string, string> = {
  'BTC': 'bitcoin',
  'ETH': 'ethereum',
  'BNB': 'binancecoin',
  'XRP': 'ripple',
  'ADA': 'cardano',
  'DOGE': 'dogecoin',
  'DOT': 'polkadot',
  'OP': 'optimism',
  'CRO': 'crypto-com-chain',
  'MATIC': 'matic-network',
  'UNI': 'uniswap',
  'SOL': 'solana',
  'LINK': 'chainlink',
  'AVAX': 'avalanche-2',
  'ATOM': 'cosmos',
  'NEAR': 'near',
  'USDT': 'tether',
  'USDC': 'usd-coin',
  'LTC': 'litecoin',
  'BCH': 'bitcoin-cash',
  'XLM': 'stellar',
  'TRX': 'tron',
  'XMR': 'monero',
  'DASH': 'dash',
  'ZEC': 'zcash',
  'ETC': 'ethereum-classic',
  'DAI': 'dai',
  'WBTC': 'wrapped-bitcoin',
  'AAVE': 'aave',
  'COMP': 'compound-governance-token',
  'SNX': 'synthetix-network-token',
  'YFI': 'yearn-finance',
  'MKR': 'maker',
  'SUSHI': 'sushi',
  '1INCH': '1inch',
  'GRT': 'the-graph',
  'BLAST': 'blast',
  'MANTA': 'manta-pacific',
  'SUI': 'sui',
  'APT': 'aptos',
  'AR': 'arweave',
  'FIL': 'filecoin',
  'HBAR': 'hedera-hashgraph',
  'INJ': 'injective-protocol',
  'TIA': 'celestia',
  'SEI': 'sei-network',
  'FTM': 'fantom',
  'EGLD': 'multiversx-egold',
  'HNT': 'helium',
  'RNDR': 'render-token',
  'ALGO': 'algorand',
  'VET': 'vechain',
  'THETA': 'theta-token',
  'EGL': 'the-graph-protocol',
  'BAL': 'balancer',
  'CRV': 'curve-dao-token',
  'LDO': 'lido-dao',
  'APE': 'apecoin',
  'GMX': 'gmx',
  'PEPE': 'pepe',
  'SHIB': 'shiba-inu',
  'FLOKI': 'floki',
  'WIF': 'dogwifcoin',
  'JUP': 'jupiter-exchange-solana',
  'W': 'wormhole',
  'TURBO': 'turbo',
  'BONK': 'bonk',
  'JTO': 'jito-governance-token',
  'SAGA': 'saga',
  'ALIANX': 'alien-x',
  'ZKSYNC': 'zksync-2-network',
  'USDB': 'usdb',
  'POLYGON': 'polygon-ecosystem-token',
  'BTT': 'bittorrent'
};

// CoinGecko ID → Symbol reverse mapping (built once)
const CG_ID_TO_SYMBOL: Record<string, string> = {};
Object.entries(SYMBOL_TO_CG_ID).forEach(([sym, cgId]) => {
  CG_ID_TO_SYMBOL[cgId] = sym;
});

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

// 加速首屏：默认关闭扩展代币列表以大幅提升加载速度
// 设置为 true 以显示更多币种（但会增加 200+ 次价格请求）
const ENABLE_EXTRA_COINS = false;

// ==================== 批量市场数据获取（CoinGecko 单 API 调用） ====================

// 缓存层
let coinGeckoCache: { data: any[]; timestamp: number } | null = null;
const COINGECKO_CACHE_TTL = 60 * 1000;
let coinGeckoFetchPromise: Promise<any[]> | null = null;

let binanceCache: { data: any[]; timestamp: number } | null = null;
const BINANCE_CACHE_TTL = 30 * 1000;
let binanceFetchPromise: Promise<any[]> | null = null;

/**
 * 通用获取函数：尝试主 URL，失败后走代理 URL
 */
const fetchWithFallback = async (primaryUrl: string, fallbackUrl: string, timeoutMs = 8000): Promise<Response> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(primaryUrl, {
      headers: { 'Accept': 'application/json' },
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (response.ok) return response;
    throw new Error(`Primary failed: ${response.status}`);
  } catch (primaryError) {
    clearTimeout(timeoutId);
    // 主 URL 失败，尝试代理
    try {
      const response = await fetch(fallbackUrl, {
        headers: { 'Accept': 'application/json' }
      });
      if (response.ok) return response;
      throw new Error(`Fallback failed: ${response.status}`);
    } catch (fallbackError) {
      throw new Error(`Both URLs failed: ${primaryError instanceof Error ? primaryError.message : primaryError}; ${fallbackError instanceof Error ? fallbackError.message : fallbackError}`);
    }
  }
};

/**
 * 从 CoinGecko 批量获取多页市场数据
 * 并行抓取 4 页 × 250 = ~1000 个代币
 */
const COINGECKO_PAGES = 4;
const fetchCoinGeckoMarkets = async (): Promise<any[]> => {
  const now = Date.now();
  if (coinGeckoCache && now - coinGeckoCache.timestamp < COINGECKO_CACHE_TTL) {
    return coinGeckoCache.data;
  }

  if (coinGeckoFetchPromise) {
    return coinGeckoFetchPromise;
  }

  coinGeckoFetchPromise = (async () => {
    try {
      console.log(`📡 请求 CoinGecko 批量市场数据 (${COINGECKO_PAGES} 页 x 250 = ${COINGECKO_PAGES * 250} tokens)...`);
      
      // 并行获取多页数据
      const pagePromises = [];
      for (let page = 1; page <= COINGECKO_PAGES; page++) {
        const path = `/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${page}&sparkline=false&price_change_percentage=24h,7d`;
        const primaryUrl = `${API.COINGECKO}${path}`;
        const fallbackUrl = `${API.COINGECKO_PROXY}${path}`;
        pagePromises.push(fetchWithFallback(primaryUrl, fallbackUrl).then(r => r.json()));
      }
      
      const allPages = await Promise.allSettled(pagePromises);
      const combined: any[] = [];
      
      for (const result of allPages) {
        if (result.status === 'fulfilled' && Array.isArray(result.value)) {
          combined.push(...result.value);
        }
      }
      
      console.log(`✅ CoinGecko 返回 ${combined.length} 个代币的行情数据`);
      
      coinGeckoCache = { data: combined, timestamp: now };
      return combined;
    } catch (error) {
      console.warn('CoinGecko API 请求失败:', error);
      return [];
    } finally {
      coinGeckoFetchPromise = null;
    }
  })();

  return coinGeckoFetchPromise;
};

/**
 * 从 Binance 获取 24hr 行情
 * 优先直连（Binance 支持 CORS），失败后走 Vite 代理
 */
const fetchBinanceTicker24h = async (): Promise<any[]> => {
  const now = Date.now();
  if (binanceCache && now - binanceCache.timestamp < BINANCE_CACHE_TTL) {
    return binanceCache.data;
  }

  if (binanceFetchPromise) {
    return binanceFetchPromise;
  }

  binanceFetchPromise = (async () => {
    try {
      const path = '/ticker/24hr';
      const primaryUrl = `${API.BINANCE}${path}`;
      const fallbackUrl = `${API.BINANCE_PROXY}${path}`;
      console.log('📡 请求 Binance 24hr 行情数据...');
      
      const response = await fetchWithFallback(primaryUrl, fallbackUrl);
      const data = await response.json();
      console.log(`✅ Binance 返回 ${data.length} 个交易对行情`);
      
      binanceCache = { data, timestamp: now };
      return data;
    } catch (error) {
      console.warn('Binance API 请求失败:', error);
      return [];
    } finally {
      binanceFetchPromise = null;
    }
  })();

  return binanceFetchPromise;
};

/**
 * 将 CoinGecko 代币转换为市场列表格式
 * CoinGecko 返回字段: { id, symbol, name, image, current_price, 
 *   price_change_percentage_24h, price_change_percentage_7d_in_currency, 
 *   total_volume, market_cap }
 */
const mapCoinGeckoCoinToMarket = (coin: any, wsData?: any): any => {
  const price = wsData?.price ?? coin.current_price;
  const change24h = wsData?.change24h ?? coin.price_change_percentage_24h;
  
  return {
    id: coin.id,
    symbol: (coin.symbol || '').toUpperCase(),
    name: coin.name || '',
    icon: coin.image || '',
    price: price != null ? (typeof price === 'number' ? price.toFixed(2) : parseFloat(String(price)).toFixed(2)) : '0',
    change24h: change24h != null ? (typeof change24h === 'number' ? change24h.toFixed(2) : parseFloat(String(change24h)).toFixed(2)) : '0',
    change7d: coin.price_change_percentage_7d_in_currency != null ? coin.price_change_percentage_7d_in_currency.toFixed(2) : '0',
    volume: coin.total_volume != null ? coin.total_volume.toFixed(0) : '0',
    marketCap: coin.market_cap != null ? coin.market_cap.toFixed(0) : '0',
    source: 'coingecko'
  };
};

/**
 * 将 Binance 24hr ticker 转换为市场列表格式
 * Binance symbol 格式: BTCUSDT -> BTC
 */
const mapBinanceTickerToMarket = (ticker: any, wsData?: any): any => {
  const pairSymbol = ticker.symbol || '';
  // 去除 USDT/USDC 后缀得到代币 symbol
  let symbol = pairSymbol.replace(/USDT$|USDC$|BUSD$|TUSD$|FDUSD$/, '').toUpperCase();
  
  // 过滤掉过于复杂的交易对（如 BTCUSDTUSDT）
  if (symbol.length < 2 || symbol.length > 12) {
    symbol = pairSymbol.toUpperCase();
  }
  
  const price = wsData?.price ?? parseFloat(ticker.lastPrice);
  const change24h = wsData?.change24h ?? parseFloat(ticker.priceChangePercent);
  
  return {
    id: `binance_${pairSymbol.toLowerCase()}`,
    symbol,
    name: symbol,
    icon: '',
    price: !isNaN(price) && price > 0 ? price.toFixed(2) : '0',
    change24h: !isNaN(change24h) ? change24h.toFixed(2) : '0',
    change7d: '0',
    volume: parseFloat(ticker.volume) > 0 ? parseFloat(ticker.volume).toFixed(0) : '0',
    marketCap: '0',
    source: 'binance'
  };
};

/**
 * 核心市场数据获取函数
 * 数据源：CoinGecko（多页 ~1000 代币） + Binance（全交易对补充）
 * 直接使用 API 返回数据构建市场列表，不再限制于 mock assets
 */
export const getCryptoListFast = async (): Promise<any[]> => {
  // 1. 并行获取 CoinGecko 和 Binance 数据
  const [cgData, binanceData] = await Promise.all([
    fetchCoinGeckoMarkets(),
    fetchBinanceTicker24h()
  ]);

  // 2. 构建 Binance 查找索引（用于 WebSocket 价格覆盖）
  const binanceMap = new Map<string, any>();
  for (const ticker of binanceData) {
    const symbol = ticker.symbol.replace(/USDT$|USDC$|BUSD$/, '').toUpperCase();
    if (symbol && symbol.length >= 2 && symbol.length <= 12) {
      binanceMap.set(symbol, ticker);
    }
  }

  // 3. 构建 WebSocket 价格索引（仅在真实连接时使用）
  const wsStatus = websocketPriceService.getConnectionStatus();
  const wsPrices = (wsStatus.isConnected && wsStatus.lastUpdate > 0)
    ? websocketPriceService.getAllPrices()
    : new Map<string, any>();

  // 4. 先用 CoinGecko 数据构建市场列表（最完整的数据源）
  const seenSymbols = new Set<string>();
  const marketList: any[] = [];

  // 4a. CoinGecko 数据（按市值排序，包含市值、7d 变化、图标）
  for (const coin of cgData) {
    const symbol = (coin.symbol || '').toUpperCase();
    if (!symbol) continue;
    
    seenSymbols.add(symbol);
    const wsData = wsPrices.get(symbol);
    marketList.push(mapCoinGeckoCoinToMarket(coin, wsData));
  }

  // 4b. Binance 数据补充（CoinGecko 未覆盖的交易对）
  // 按 24h 成交量排序，取前 N 个
  const sortedBinance = [...binanceData]
    .filter(t => {
      const symbol = t.symbol.replace(/USDT$|USDC$|BUSD$/, '').toUpperCase();
      return symbol && !seenSymbols.has(symbol) && parseFloat(t.volume) > 0;
    })
    .sort((a, b) => parseFloat(b.quoteVolume || b.volume || 0) - parseFloat(a.quoteVolume || a.volume || 0));
  
  const BINANCE_EXTRA_LIMIT = 300; // 最多额外添加 300 个 Binance 代币
  let binanceCount = 0;
  for (const ticker of sortedBinance) {
    if (binanceCount >= BINANCE_EXTRA_LIMIT) break;
    
    const symbol = ticker.symbol.replace(/USDT$|USDC$|BUSD$/, '').toUpperCase();
    if (seenSymbols.has(symbol)) continue;
    seenSymbols.add(symbol);
    
    const wsData = wsPrices.get(symbol);
    marketList.push(mapBinanceTickerToMarket(ticker, wsData));
    binanceCount++;
  }

  console.log(`📊 市场列表构建完成: CoinGecko ${cgData.length} + Binance 补充 ${binanceCount} = ${marketList.length} 个代币`);

  cryptoListCache.set('crypto_list', {
    data: marketList,
    timestamp: Date.now()
  });

  return marketList;
};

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
  const CACHE_DURATION = 30 * 1000; // 30秒缓存

export const getCryptoList = async () => {
  const cacheKey = 'crypto_list';
  const cached = cryptoListCache.get(cacheKey);
  
  // 如果有有效缓存，直接返回缓存
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.data;
  }

  try {
    // 调用新的快速批量获取函数
    const data = await getCryptoListFast();
    
    cryptoListCache.set(cacheKey, {
      data,
      timestamp: Date.now()
    });
    
    console.log(`✅ 市场数据已加载，共 ${data.length} 个代币`);
    return data;
  } catch (error) {
    console.error('Error fetching crypto list:', error);
    // 降级：返回缓存（而非 mock 数据）
    return cached?.data || [];
  }
};

export const getCryptoKlines = async (symbol: string, interval: string, currentPrice?: number) => {
  // 使用最新价格生成K线数据
  console.log(`获取K线数据: ${symbol} ${interval}`);
  return await generateMockKlineData(symbol, interval, currentPrice);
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

// 强制刷新市场数据（清除所有缓存）
export const forceRefreshMarketData = () => {
  cryptoListCache.clear();
  coinGeckoCache = null;
  coinGeckoFetchPromise = null;
  binanceCache = null;
  binanceFetchPromise = null;
  console.log('🔄 已清除所有市场数据缓存，下次获取将使用最新数据');
};

// 获取WebSocket价格服务状态
export const getWebSocketPriceStatus = () => {
  return websocketPriceService.getConnectionStatus();
};

const parsePositivePrice = (value: unknown): number => {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const matchesTokenIdentity = (query: string, symbol?: string, name?: string): boolean => {
  const key = query.trim();
  if (!key) return false;
  const keyUpper = key.toUpperCase();
  const keyLower = key.toLowerCase();
  return (
    (symbol || '').toUpperCase() === keyUpper ||
    (name || '') === key ||
    (name || '').toLowerCase() === keyLower
  );
};

/** 从已加载的市场列表 / CoinGecko / Binance 缓存中解析真实价格，避免未知代币落到 $100 */
const lookupCachedMarketPrice = (symbol: string): number => {
  const cachedList = cryptoListCache.get('crypto_list');
  if (cachedList?.data) {
    const match = cachedList.data.find((item: any) => matchesTokenIdentity(symbol, item.symbol, item.name));
    const price = parsePositivePrice(match?.price);
    if (price > 0) return price;
  }

  if (coinGeckoCache?.data) {
    const match = coinGeckoCache.data.find((coin: any) => matchesTokenIdentity(symbol, coin.symbol, coin.name));
    const price = parsePositivePrice(match?.current_price);
    if (price > 0) return price;
  }

  if (binanceCache?.data) {
    const match = binanceCache.data.find((ticker: any) => {
      const pair = ticker.symbol || '';
      const base = pair.replace(/USDT$|USDC$|BUSD$|TUSD$|FDUSD$/, '');
      return matchesTokenIdentity(symbol, base, pair);
    });
    const price = parsePositivePrice(match?.lastPrice);
    if (price > 0) return price;
  }

  return 0;
};

const resolveKlineBasePrice = async (symbol: string, preferredPrice?: number): Promise<number> => {
  const fromProp = parsePositivePrice(preferredPrice);
  if (fromProp > 0) {
    console.log(`✅ 使用行情列表价格 ${symbol}: $${fromProp}`);
    return fromProp;
  }

  const fromCache = lookupCachedMarketPrice(symbol);
  if (fromCache > 0) {
    console.log(`✅ 使用市场缓存价格 ${symbol}: $${fromCache}`);
    return fromCache;
  }

  try {
    console.log(`📊 获取 ${symbol} 实时价格用于K线数据...`);
    const { getTokenPrice } = await import('../services/price');
    const latestPrice = await getTokenPrice(symbol, 'ETHEREUM');
    if (latestPrice > 0) {
      console.log(`✅ 使用实时价格 ${symbol}: $${latestPrice}`);
      return latestPrice;
    }
  } catch (error) {
    console.error(`❌ 获取 ${symbol} 实时价格失败:`, error);
  }

  console.warn(`⚠️ ${symbol}: 无法获取有效价格，不使用虚假默认价格`);
  return 0;
};

const generateMockKlineData = async (symbol: string, interval: string, currentPrice?: number) => {
  const now = Date.now();
  const intervalMs = {
    '1s': 1000,
    '5s': 5000,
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

  const basePrice = await resolveKlineBasePrice(symbol, currentPrice);
  if (basePrice <= 0) {
    return [];
  }

  const volatility = basePrice * 0.002;
  const klines = [];
  let cursorPrice = basePrice;

  // 生成历史数据，从过去到现在
  for (let i = 0; i < 100; i++) {
    const time = now - (100 - i) * intervalMs;
    const change = (Math.random() - 0.5) * volatility;
    cursorPrice = Math.max(0, cursorPrice + change);

    klines.push({
      time,
      open: cursorPrice,
      high: cursorPrice * (1 + Math.random() * 0.001),
      low: cursorPrice * (1 - Math.random() * 0.001),
      close: cursorPrice * (1 + (Math.random() - 0.5) * 0.0005),
      volume: Math.floor(cursorPrice * Math.random() * 100)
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