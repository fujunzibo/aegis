// WebSocket价格服务 - 替代CoinGecko API
import { NETWORKS } from '../utils/constants';

interface PriceData {
  symbol: string;
  price: number;
  change24h: number;
  volume24h: number;
  timestamp: number;
}

interface WebSocketPriceCache {
  prices: Map<string, PriceData>;
  lastUpdate: number;
  isConnected: boolean;
}

class WebSocketPriceService {
  private static instance: WebSocketPriceService;
  private binanceWs: WebSocket | null = null;
  private okxWs: WebSocket | null = null;
  private cache: WebSocketPriceCache = {
    prices: new Map(),
    lastUpdate: 0,
    isConnected: false
  };
  
  private readonly CACHE_DURATION = 30000; // 30秒缓存
  private reconnectAttempts = 0;
  private readonly MAX_RECONNECT_ATTEMPTS = 10;
  private reconnectTimer: NodeJS.Timeout | null = null;
  
  // 支持的交易对映射
  private readonly SYMBOL_MAPPING: Record<string, string> = {
    'BTC': 'btcusdt',
    'ETH': 'ethusdt', 
    'BNB': 'bnbusdt',
    'SOL': 'solusdt',
    'ADA': 'adausdt',
    'XRP': 'xrpusdt',
    'DOGE': 'dogeusdt',
    'DOT': 'dotusdt',
    'LTC': 'ltcusdt',
    'BCH': 'bchusdt',
    'XLM': 'xlmusdt',
    'ETC': 'etcusdt',
    'ATOM': 'atomusdt',
    'NEAR': 'nearusdt',
    'MATIC': 'maticusdt',
    'AVAX': 'avaxusdt',
    'LINK': 'linkusdt',
    'UNI': 'uniusdt',
    'AAVE': 'aaveusdt',
    'SUSHI': 'sushiusdt',
    'CRV': 'crvusdt',
    'BAL': 'balusdt',
    'USDC': 'usdcusdt',
    'USDT': 'usdtusdt',
    'DAI': 'daiusdt',
    'WBTC': 'wbtcusdt',
    'WETH': 'ethusdt', // WETH价格使用ETH价格，因为WETH是ETH的包装版本
    'CELO': 'celousdt',
    'MANA': 'manausdt',
    'SAND': 'sandusdt',
    'AXS': 'axsusdt',
    'GALA': 'galausdt',
    'PEPE': 'pepeusdt',
    'SHIB': 'shibusdt',
    'FLOKI': 'flokiusdt',
    'BONK': 'bonkusdt',
    'WIF': 'wifusdt',
    'BOME': 'bomeusdt',
    'POPCAT': 'popcatusdt',
    'MEW': 'mewusdt',
    'MYRO': 'myrousdt',
    'SLERF': 'slerfusdt',
    'PNUT': 'pnutusdt',
    'ACT': 'actusdt',
    'GOAT': 'goatusdt',
    'FET': 'fetusdt',
    'AGIX': 'agixusdt',
    'OCEAN': 'oceanusdt',
    'RNDR': 'rndrusdt',
    'HNT': 'hntusdt',
    'IOTX': 'iotxusdt',
    'THETA': 'thetausdt',
    'TFUEL': 'tfuusdt',
    'CHZ': 'chzusdt',
    'HOT': 'hotusdt',
    'FIL': 'filusdt',
    'AR': 'arusdt',
    'STORJ': 'storjusdt',
    'ANKR': 'ankrusdt',
    'BAND': 'bandusdt',
    'SKL': 'sklusdt',
    'NKN': 'nknusdt',
    'OGN': 'ognusdt',
    'CVC': 'cvcusdt',
    'REN': 'renusdt',
    'KEEP': 'keepusdt',
    'XMR': 'xmrusdt',
    'ZEC': 'zecusdt',
    'DASH': 'dashusdt',
    'XVG': 'xvgusdt',
    'BEAM': 'beamusdt',
    'GRIN': 'grinusdt',
    'ZEN': 'zenusdt',
    'SCRT': 'scrtusdt',
    'TORN': 'tornusdt',
    'PRV': 'prvusdt',
    'FIRO': 'firousdt',
    'PIVX': 'pivxusdt',
    'NAV': 'navusdt',
    'RUNE': 'runeusdt',
    'CRO': 'crousdt',
    'KCS': 'kcsusdt',
    'LEO': 'leousdt',
    'HT': 'htusdt',
    'OKB': 'okbusdt',
    'FTT': 'fttusdt',
    'GT': 'gtusdt',
    'CAKE': 'cakeusdt',
    'BAKE': 'bakeusdt',
    'SXP': 'sxpusdt',
    'LDO': 'ldousdt',
    'CVX': 'cvxusdt',
    'FXS': 'fxsusdt',
    'LQTY': 'lqtyusdt',
    'RPL': 'rplusdt',
    'APE': 'apeusdt',
    'GMX': 'gmxusdt',
    'APT': 'aptusdt',
    'SEI': 'seiusdt',
    'INJ': 'injusdt',
    'TIA': 'tiausdt',
    'DYM': 'dymusdt',
    'EIGEN': 'eigenusdt',
    'ALT': 'altusdt',
    'METIS': 'metisusdt',
    'BOBA': 'bobausdt',
    'LRC': 'lrcusdt',
    'ZIL': 'zilusdt',
    'ONT': 'ontusdt',
    'DGB': 'dgbusdt',
    'RVN': 'rvnusdt',
    'DCR': 'dcrusdt',
    'BSV': 'bsvusdt',
    'BTG': 'btgusdt',
    'BTD': 'btdusdt',
    'BTCP': 'btcpusdt',
    'SUI': 'suiusdt',
    'OP': 'opusdt',
    'ARB': 'arbusdt',
    'BASE': 'baseusdt',
    'BLAST': 'blastusdt',
    'MANTA': 'mantausdt',
    'ZKSYNC': 'zksyncusdt',
    'WORLD_CHAIN': 'worldusdt',
    'ZORA': 'zorausdt',
    'LINEA': 'lineausdt',
    'SCROLL': 'scrollusdt',
    'MNT': 'mntusdt',
    'POL': 'polusdt'
  };

  private constructor() {
    // 立即使用默认价格，然后尝试连接WebSocket
    this.useDefaultPrices();
    this.connect();
  }

  public static getInstance(): WebSocketPriceService {
    if (!WebSocketPriceService.instance) {
      WebSocketPriceService.instance = new WebSocketPriceService();
    }
    return WebSocketPriceService.instance;
  }

  private connect() {
    this.connectBinance();
    this.connectOKX();
  }

  private connectBinance() {
    try {
      console.log('🔄 Connecting to Binance WebSocket...');
      this.binanceWs = new WebSocket('wss://stream.binance.com:9443/ws');
      
      // 设置连接超时
      const connectionTimeout = setTimeout(() => {
        if (this.binanceWs?.readyState === WebSocket.CONNECTING) {
          console.log('⏰ Binance WebSocket connection timeout');
          this.binanceWs.close();
        }
      }, 10000);
      
      this.binanceWs.onopen = () => {
        clearTimeout(connectionTimeout);
        console.log('✅ Binance WebSocket connected');
        this.cache.isConnected = true;
        this.reconnectAttempts = 0;
        this.subscribeToSymbols();
      };

      this.binanceWs.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleBinanceMessage(data);
        } catch (error) {
          console.error('Error parsing Binance message:', error);
        }
      };

      this.binanceWs.onclose = (event) => {
        clearTimeout(connectionTimeout);
        console.log('❌ Binance WebSocket disconnected:', event.code, event.reason);
        this.cache.isConnected = false;
        this.scheduleReconnect();
      };

      this.binanceWs.onerror = (error) => {
        clearTimeout(connectionTimeout);
        console.error('❌ Binance WebSocket error:', error);
        this.cache.isConnected = false;
        // 如果连接失败，使用默认价格
        this.useDefaultPrices();
      };

    } catch (error) {
      console.error('Failed to connect to Binance WebSocket:', error);
      this.useDefaultPrices();
      this.scheduleReconnect();
    }
  }

  private connectOKX() {
    try {
      console.log('🔄 Connecting to OKX WebSocket...');
      this.okxWs = new WebSocket('wss://ws.okx.com:8443/ws/v5/public');
      
      this.okxWs.onopen = () => {
        console.log('✅ OKX WebSocket connected');
        this.subscribeToOKXSymbols();
      };

      this.okxWs.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handleOKXMessage(data);
        } catch (error) {
          console.error('Error parsing OKX message:', error);
        }
      };

      this.okxWs.onclose = () => {
        console.log('❌ OKX WebSocket disconnected');
      };

      this.okxWs.onerror = (error) => {
        console.error('❌ OKX WebSocket error:', error);
      };

    } catch (error) {
      console.error('Failed to connect to OKX WebSocket:', error);
    }
  }

  private subscribeToSymbols() {
    if (!this.binanceWs || this.binanceWs.readyState !== WebSocket.OPEN) {
      return;
    }

    // 订阅所有支持的交易对
    const symbols = Object.values(this.SYMBOL_MAPPING);
    const streams = symbols.map(symbol => `${symbol}@ticker`);
    
    const subscribeMessage = {
      method: 'SUBSCRIBE',
      params: streams,
      id: 1
    };

    this.binanceWs.send(JSON.stringify(subscribeMessage));
    console.log(`📡 Subscribed to ${streams.length} Binance ticker streams`);
  }

  private subscribeToOKXSymbols() {
    if (!this.okxWs || this.okxWs.readyState !== WebSocket.OPEN) {
      return;
    }

    // 订阅OKX ticker数据
    const subscribeMessage = {
      op: 'subscribe',
      args: [
        {
          channel: 'tickers',
          instId: 'BTC-USDT'
        },
        {
          channel: 'tickers',
          instId: 'ETH-USDT'
        },
        {
          channel: 'tickers',
          instId: 'BNB-USDT'
        },
        {
          channel: 'tickers',
          instId: 'SOL-USDT'
        },
        {
          channel: 'tickers',
          instId: 'ADA-USDT'
        },
        {
          channel: 'tickers',
          instId: 'XRP-USDT'
        },
        {
          channel: 'tickers',
          instId: 'DOGE-USDT'
        },
        {
          channel: 'tickers',
          instId: 'DOT-USDT'
        },
        {
          channel: 'tickers',
          instId: 'LTC-USDT'
        },
        {
          channel: 'tickers',
          instId: 'BCH-USDT'
        }
      ]
    };

    this.okxWs.send(JSON.stringify(subscribeMessage));
    console.log('📡 Subscribed to OKX ticker streams');
  }

  private handleBinanceMessage(data: any) {
    if (data.e === '24hrTicker') {
      const symbol = data.s.replace('USDT', '');
      const price = parseFloat(data.c);
      const change24h = parseFloat(data.P);
      const volume24h = parseFloat(data.v);
      
      this.updatePrice(symbol, price, change24h, volume24h);
      
      // 特殊处理：WETH使用ETH的价格
      if (symbol === 'ETH') {
        this.updatePrice('WETH', price, change24h, volume24h);
      }
    }
  }

  private handleOKXMessage(data: any) {
    if (data.arg?.channel === 'tickers' && data.data) {
      const ticker = data.data[0];
      const symbol = ticker.instId.replace('-USDT', '');
      const price = parseFloat(ticker.last);
      const change24h = parseFloat(ticker.sodUtc8);
      const volume24h = parseFloat(ticker.vol24h);
      
      this.updatePrice(symbol, price, change24h, volume24h);
      
      // 特殊处理：WETH使用ETH的价格
      if (symbol === 'ETH') {
        this.updatePrice('WETH', price, change24h, volume24h);
      }
    }
  }

  private updatePrice(symbol: string, price: number, change24h: number, volume24h: number) {
    const priceData: PriceData = {
      symbol: symbol.toUpperCase(),
      price,
      change24h,
      volume24h,
      timestamp: Date.now()
    };

    this.cache.prices.set(symbol.toUpperCase(), priceData);
    this.cache.lastUpdate = Date.now();
    
    // 特殊处理：确保WETH和ETH价格同步
    if (symbol.toUpperCase() === 'ETH') {
      const wethPriceData: PriceData = {
        symbol: 'WETH',
        price,
        change24h,
        volume24h,
        timestamp: Date.now()
      };
      this.cache.prices.set('WETH', wethPriceData);
    }
    
    console.log(`💰 ${symbol}: $${price.toFixed(4)} (${change24h > 0 ? '+' : ''}${change24h.toFixed(2)}%)`);
  }

  private useDefaultPrices() {
    console.log('🔄 Using default prices as fallback...');
    const defaultPrices: Record<string, PriceData> = {
      'BTC': { symbol: 'BTC', price: 65000, change24h: 2.5, volume24h: 1000000000, timestamp: Date.now() },
      'ETH': { symbol: 'ETH', price: 3500, change24h: 1.8, volume24h: 800000000, timestamp: Date.now() },
      'BNB': { symbol: 'BNB', price: 600, change24h: 3.2, volume24h: 200000000, timestamp: Date.now() },
      'SOL': { symbol: 'SOL', price: 200, change24h: 4.1, volume24h: 300000000, timestamp: Date.now() },
      'ADA': { symbol: 'ADA', price: 0.6, change24h: 2.3, volume24h: 150000000, timestamp: Date.now() },
      'XRP': { symbol: 'XRP', price: 0.6, change24h: 1.9, volume24h: 180000000, timestamp: Date.now() },
      'DOGE': { symbol: 'DOGE', price: 0.15, change24h: 5.2, volume24h: 250000000, timestamp: Date.now() },
      'DOT': { symbol: 'DOT', price: 8, change24h: 2.8, volume24h: 120000000, timestamp: Date.now() },
      'LTC': { symbol: 'LTC', price: 90, change24h: 1.5, volume24h: 80000000, timestamp: Date.now() },
      'BCH': { symbol: 'BCH', price: 400, change24h: 2.1, volume24h: 60000000, timestamp: Date.now() },
      'MATIC': { symbol: 'MATIC', price: 1.2, change24h: 3.5, volume24h: 200000000, timestamp: Date.now() },
      'AVAX': { symbol: 'AVAX', price: 40, change24h: 2.7, volume24h: 150000000, timestamp: Date.now() },
      'LINK': { symbol: 'LINK', price: 20, change24h: 1.8, volume24h: 100000000, timestamp: Date.now() },
      'UNI': { symbol: 'UNI', price: 12, change24h: 2.4, volume24h: 80000000, timestamp: Date.now() },
      'AAVE': { symbol: 'AAVE', price: 150, change24h: 3.1, volume24h: 60000000, timestamp: Date.now() },
      'USDC': { symbol: 'USDC', price: 1, change24h: 0.1, volume24h: 500000000, timestamp: Date.now() },
      'USDT': { symbol: 'USDT', price: 1, change24h: 0.05, volume24h: 800000000, timestamp: Date.now() },
      'DAI': { symbol: 'DAI', price: 1, change24h: 0.02, volume24h: 200000000, timestamp: Date.now() },
      'WBTC': { symbol: 'WBTC', price: 65000, change24h: 2.5, volume24h: 300000000, timestamp: Date.now() },
      'WETH': { symbol: 'WETH', price: 3500, change24h: 1.8, volume24h: 400000000, timestamp: Date.now() } // 与ETH价格相同
    };

    for (const [symbol, priceData] of Object.entries(defaultPrices)) {
      this.cache.prices.set(symbol, priceData);
    }
    
    this.cache.lastUpdate = Date.now();
    console.log(`✅ Using default prices for ${Object.keys(defaultPrices).length} tokens.`);
  }

  private scheduleReconnect() {
    if (this.reconnectAttempts >= this.MAX_RECONNECT_ATTEMPTS) {
      console.error('❌ Max reconnection attempts reached, using default prices');
      this.useDefaultPrices();
      return;
    }

    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
    this.reconnectAttempts++;

    console.log(`🔄 Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.MAX_RECONNECT_ATTEMPTS})`);

    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delay);
  }

  public getPrice(symbol: string): number {
    const upperSymbol = symbol.toUpperCase();
    const priceData = this.cache.prices.get(upperSymbol);
    
    // 如果有价格数据，总是返回（无论WebSocket是否连接）
    if (priceData) {
      // 如果WebSocket已连接，总是返回最新价格
      if (this.cache.isConnected) {
        return priceData.price;
      }
      
      // 如果WebSocket未连接，检查缓存时间
      if (Date.now() - priceData.timestamp < this.CACHE_DURATION) {
        return priceData.price;
      }
    }
    
    return 0;
  }

  public getPriceData(symbol: string): PriceData | null {
    const upperSymbol = symbol.toUpperCase();
    const priceData = this.cache.prices.get(upperSymbol);
    
    // 如果有价格数据，总是返回（无论WebSocket是否连接）
    if (priceData) {
      // 如果WebSocket已连接，总是返回最新价格数据
      if (this.cache.isConnected) {
        return priceData;
      }
      
      // 如果WebSocket未连接，检查缓存时间
      if (Date.now() - priceData.timestamp < this.CACHE_DURATION) {
        return priceData;
      }
    }
    
    return null;
  }

  public getAllPrices(): Map<string, PriceData> {
    // 清理过期数据
    const now = Date.now();
    for (const [symbol, data] of this.cache.prices.entries()) {
      if (now - data.timestamp > this.CACHE_DURATION) {
        this.cache.prices.delete(symbol);
      }
    }
    
    return this.cache.prices;
  }

  public getConnectionStatus() {
    return {
      isConnected: this.cache.isConnected,
      lastUpdate: this.cache.lastUpdate,
      priceCount: this.cache.prices.size,
      reconnectAttempts: this.reconnectAttempts
    };
  }

  public disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.binanceWs) {
      this.binanceWs.close();
      this.binanceWs = null;
    }

    if (this.okxWs) {
      this.okxWs.close();
      this.okxWs = null;
    }

    this.cache.isConnected = false;
    console.log('🔌 WebSocket connections closed');
  }

  public destroy() {
    this.disconnect();
    this.cache.prices.clear();
    WebSocketPriceService.instance = null as any;
  }
}

// 创建单例实例
export const websocketPriceService = WebSocketPriceService.getInstance();

// 导出类型和函数
export type { PriceData, WebSocketPriceCache };
export { WebSocketPriceService };
