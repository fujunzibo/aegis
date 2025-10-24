// 多源价格数据获取服务
// 参考Uniswap的多源价格聚合策略

import priceAggregator, { PriceData } from './priceAggregator';

// 价格数据源配置
const PRICE_SOURCES = {
  BINANCE: {
    name: 'binance',
    api: 'https://api.binance.com/api/v3',
    ws: 'wss://stream.binance.com:9443/ws',
    weight: 0.4
  },
  COINBASE: {
    name: 'coinbase',
    api: 'https://api.exchange.coinbase.com',
    ws: 'wss://ws-feed.exchange.coinbase.com',
    weight: 0.3
  },
  KRAKEN: {
    name: 'kraken',
    api: 'https://api.kraken.com/0/public',
    ws: 'wss://ws.kraken.com',
    weight: 0.2
  }
};

// 支持的交易对
const SUPPORTED_PAIRS = [
  'BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'ADAUSDT', 'SOLUSDT',
  'XRPUSDT', 'DOTUSDT', 'DOGEUSDT', 'AVAXUSDT', 'MATICUSDT'
];

class MultiSourcePriceService {
  private wsConnections = new Map<string, WebSocket>();
  private reconnectTimeouts = new Map<string, NodeJS.Timeout>();
  private isRunning = false;

  // 启动多源价格服务
  async start() {
    if (this.isRunning) return;
    this.isRunning = true;

    console.log('Starting multi-source price service...');
    
    // 启动WebSocket连接
    await this.startBinanceWebSocket();
    await this.startCoinbaseWebSocket();
    await this.startKrakenWebSocket();

    // 启动REST API轮询作为备用
    this.startRestApiPolling();
  }

  // 停止服务
  stop() {
    this.isRunning = false;
    
    this.wsConnections.forEach((ws, source) => {
      ws.close();
    });
    this.wsConnections.clear();

    this.reconnectTimeouts.forEach(timeout => {
      clearTimeout(timeout);
    });
    this.reconnectTimeouts.clear();
  }

  // Binance WebSocket
  private async startBinanceWebSocket() {
    try {
      const ws = new WebSocket(`${PRICE_SOURCES.BINANCE.ws}/!ticker@arr`);
      
      ws.onopen = () => {
        console.log('Binance WebSocket connected');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (Array.isArray(data)) {
            data.forEach((ticker: any) => {
              if (SUPPORTED_PAIRS.includes(ticker.s)) {
                const symbol = ticker.s.replace('USDT', '');
                priceAggregator.addPriceData(
                  symbol,
                  parseFloat(ticker.c),
                  'binance',
                  parseFloat(ticker.v),
                  parseFloat(ticker.P)
                );
              }
            });
          }
        } catch (error) {
          console.error('Binance WebSocket data parsing error:', error);
        }
      };

      ws.onclose = () => {
        console.log('Binance WebSocket disconnected');
        this.scheduleReconnect('binance', () => this.startBinanceWebSocket());
      };

      ws.onerror = (error) => {
        console.error('Binance WebSocket error:', error);
      };

      this.wsConnections.set('binance', ws);
    } catch (error) {
      console.error('Failed to start Binance WebSocket:', error);
    }
  }

  // Coinbase WebSocket
  private async startCoinbaseWebSocket() {
    try {
      const ws = new WebSocket(PRICE_SOURCES.COINBASE.ws);
      
      ws.onopen = () => {
        console.log('Coinbase WebSocket connected');
        // 订阅价格更新
        const subscribeMessage = {
          type: 'subscribe',
          product_ids: SUPPORTED_PAIRS.map(pair => pair.replace('USDT', '-USD')),
          channels: ['ticker']
        };
        ws.send(JSON.stringify(subscribeMessage));
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'ticker' && data.product_id) {
            const symbol = data.product_id.replace('-USD', '');
            priceAggregator.addPriceData(
              symbol,
              parseFloat(data.price),
              'coinbase',
              parseFloat(data.volume_24h || '0'),
              parseFloat(data.price_percent_chg_24h || '0')
            );
          }
        } catch (error) {
          console.error('Coinbase WebSocket data parsing error:', error);
        }
      };

      ws.onclose = () => {
        console.log('Coinbase WebSocket disconnected');
        this.scheduleReconnect('coinbase', () => this.startCoinbaseWebSocket());
      };

      ws.onerror = (error) => {
        console.error('Coinbase WebSocket error:', error);
      };

      this.wsConnections.set('coinbase', ws);
    } catch (error) {
      console.error('Failed to start Coinbase WebSocket:', error);
    }
  }

  // Kraken WebSocket
  private async startKrakenWebSocket() {
    try {
      const ws = new WebSocket(PRICE_SOURCES.KRAKEN.ws);
      
      ws.onopen = () => {
        console.log('Kraken WebSocket connected');
        // 订阅价格更新
        const subscribeMessage = {
          event: 'subscribe',
          pair: SUPPORTED_PAIRS.map(pair => pair.replace('USDT', '/USDT')),
          subscription: { name: 'ticker' }
        };
        ws.send(JSON.stringify(subscribeMessage));
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (Array.isArray(data) && data[2] === 'ticker') {
            const pair = data[3];
            const tickerData = data[1];
            if (pair && tickerData) {
              const symbol = pair.replace('/USDT', '');
              priceAggregator.addPriceData(
                symbol,
                parseFloat(tickerData.c[0]), // 最新价格
                'kraken',
                parseFloat(tickerData.v[1] || '0'), // 24小时成交量
                parseFloat(tickerData.p[1] || '0') // 24小时价格变化
              );
            }
          }
        } catch (error) {
          console.error('Kraken WebSocket data parsing error:', error);
        }
      };

      ws.onclose = () => {
        console.log('Kraken WebSocket disconnected');
        this.scheduleReconnect('kraken', () => this.startKrakenWebSocket());
      };

      ws.onerror = (error) => {
        console.error('Kraken WebSocket error:', error);
      };

      this.wsConnections.set('kraken', ws);
    } catch (error) {
      console.error('Failed to start Kraken WebSocket:', error);
    }
  }

  // REST API轮询作为备用
  private startRestApiPolling() {
    const pollInterval = 30000; // 30秒轮询一次

    const pollPrices = async () => {
      if (!this.isRunning) return;

      try {
        // 轮询Binance API
        await this.pollBinanceAPI();
        // 轮询Coinbase API
        await this.pollCoinbaseAPI();
        // 轮询Kraken API
        await this.pollKrakenAPI();
      } catch (error) {
        console.error('REST API polling error:', error);
      }

      setTimeout(pollPrices, pollInterval);
    };

    pollPrices();
  }

  // 轮询Binance API
  private async pollBinanceAPI() {
    try {
      const response = await fetch(`${PRICE_SOURCES.BINANCE.api}/ticker/24hr`);
      const data = await response.json();
      
      data.forEach((ticker: any) => {
        if (SUPPORTED_PAIRS.includes(ticker.symbol)) {
          const symbol = ticker.symbol.replace('USDT', '');
          priceAggregator.addPriceData(
            symbol,
            parseFloat(ticker.lastPrice),
            'binance',
            parseFloat(ticker.volume),
            parseFloat(ticker.priceChangePercent)
          );
        }
      });
    } catch (error) {
      console.error('Binance API polling error:', error);
    }
  }

  // 轮询Coinbase API
  private async pollCoinbaseAPI() {
    try {
      const products = SUPPORTED_PAIRS.map(pair => pair.replace('USDT', '-USD')).join(',');
      const response = await fetch(`${PRICE_SOURCES.COINBASE.api}/products/ticker?ids=${products}`);
      const data = await response.json();
      
      data.forEach((ticker: any) => {
        const symbol = ticker.product_id.replace('-USD', '');
        priceAggregator.addPriceData(
          symbol,
          parseFloat(ticker.price),
          'coinbase',
          parseFloat(ticker.volume_24h || '0'),
          parseFloat(ticker.price_percent_chg_24h || '0')
        );
      });
    } catch (error) {
      console.error('Coinbase API polling error:', error);
    }
  }

  // 轮询Kraken API
  private async pollKrakenAPI() {
    try {
      const pairs = SUPPORTED_PAIRS.map(pair => pair.replace('USDT', 'USDT')).join(',');
      const response = await fetch(`${PRICE_SOURCES.KRAKEN.api}/Ticker?pair=${pairs}`);
      const data = await response.json();
      
      Object.entries(data.result || {}).forEach(([pair, tickerData]: [string, any]) => {
        const symbol = pair.replace('USDT', '');
        priceAggregator.addPriceData(
          symbol,
          parseFloat(tickerData.c[0]),
          'kraken',
          parseFloat(tickerData.v[1] || '0'),
          parseFloat(tickerData.p[1] || '0')
        );
      });
    } catch (error) {
      console.error('Kraken API polling error:', error);
    }
  }

  // 安排重连
  private scheduleReconnect(source: string, reconnectFn: () => void) {
    if (!this.isRunning) return;

    const timeout = setTimeout(() => {
      console.log(`Reconnecting ${source} WebSocket...`);
      reconnectFn();
    }, 5000); // 5秒后重连

    this.reconnectTimeouts.set(source, timeout);
  }

  // 获取连接状态
  getConnectionStatus() {
    const status: Record<string, 'connected' | 'disconnected' | 'error' | 'connecting'> = {};
    
    this.wsConnections.forEach((ws, source) => {
      if (ws.readyState === WebSocket.OPEN) {
        status[source] = 'connected';
      } else if (ws.readyState === WebSocket.CONNECTING) {
        status[source] = 'connecting';
      } else {
        status[source] = 'disconnected';
      }
    });

    return status;
  }
}

// 单例实例
export const multiSourcePriceService = new MultiSourcePriceService();

export default multiSourcePriceService;

