// 基于Uniswap机制的价格聚合服务
// 参考Uniswap的多源价格聚合、TWAP和滑点保护机制

export interface PriceData {
  symbol: string;
  price: number;
  timestamp: number;
  source: 'binance' | 'coinbase' | 'kraken' | 'uniswap' | 'cache';
  confidence: number; // 0-1, 价格可信度
  volume24h?: number;
  change24h?: number;
  weight?: number;
}

export interface PriceUpdate {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  timestamp: number;
  source: string;
}

// 价格聚合配置
const PRICE_CONFIG = {
  // 多源价格权重配置
  SOURCE_WEIGHTS: {
    binance: 0.4,
    coinbase: 0.3,
    kraken: 0.2,
    uniswap: 0.1
  },
  // TWAP配置
  TWAP_WINDOWS: [300, 900, 3600], // 5分钟, 15分钟, 1小时
  // 价格变化阈值
  PRICE_CHANGE_THRESHOLD: 0.01, // 1%
  // 滑点保护阈值
  SLIPPAGE_THRESHOLD: 0.05, // 5%
  // 缓存时间
  CACHE_DURATION: 30000, // 30秒
  // 最大价格偏差
  MAX_PRICE_DEVIATION: 0.1 // 10%
};

class PriceAggregator {
  private priceCache = new Map<string, PriceData[]>();
  private twapCache = new Map<string, Map<number, number[]>>();
  private lastUpdate = new Map<string, number>();
  private callbacks = new Set<(update: PriceUpdate) => void>();

  // 添加价格数据源
  addPriceData(symbol: string, price: number, source: PriceData['source'], volume24h?: number, change24h?: number) {
    const now = Date.now();
    const priceData: PriceData = {
      symbol: symbol.toUpperCase(),
      price,
      timestamp: now,
      source,
      confidence: this.calculateConfidence(source, volume24h),
      volume24h,
      change24h
    };

    // 更新价格缓存
    if (!this.priceCache.has(symbol)) {
      this.priceCache.set(symbol, []);
    }
    
    const prices = this.priceCache.get(symbol)!;
    prices.push(priceData);
    
    // 只保留最近1小时的数据
    const oneHourAgo = now - 3600000;
    const filteredPrices = prices.filter(p => p.timestamp > oneHourAgo);
    this.priceCache.set(symbol, filteredPrices);

    // 计算聚合价格
    const aggregatedPrice = this.calculateAggregatedPrice(symbol);
    if (aggregatedPrice) {
      this.updateTWAP(symbol, aggregatedPrice);
      this.notifyPriceUpdate(symbol, aggregatedPrice, source);
    }
  }

  // 计算价格可信度
  private calculateConfidence(source: PriceData['source'], volume24h?: number): number {
    const baseConfidence = PRICE_CONFIG.SOURCE_WEIGHTS[source] || 0.1;
    const volumeFactor = volume24h ? Math.min(volume24h / 1000000, 1) : 0.5; // 基于交易量调整
    return Math.min(baseConfidence + volumeFactor * 0.3, 1);
  }

  // 计算聚合价格（类似Uniswap的多源聚合）
  private calculateAggregatedPrice(symbol: string): number | null {
    const prices = this.priceCache.get(symbol);
    if (!prices || prices.length === 0) return null;

    // 按时间排序，只使用最近5分钟的数据
    const recentPrices = prices.filter(p => Date.now() - p.timestamp < 300000);
    if (recentPrices.length === 0) return null;

    // 按来源分组
    const pricesBySource = new Map<string, PriceData[]>();
    recentPrices.forEach(price => {
      if (!pricesBySource.has(price.source)) {
        pricesBySource.set(price.source, []);
      }
      pricesBySource.get(price.source)!.push(price);
    });

    // 计算每个来源的加权平均价格
    const sourcePrices: { price: number; weight: number }[] = [];
    
    pricesBySource.forEach((sourcePrices, source) => {
      const avgPrice = sourcePrices.reduce((sum, p) => sum + p.price, 0) / sourcePrices.length;
      const totalConfidence = sourcePrices.reduce((sum, p) => sum + p.confidence, 0);
      const weight = (PRICE_CONFIG.SOURCE_WEIGHTS[source as keyof typeof PRICE_CONFIG.SOURCE_WEIGHTS] || 0.1) * totalConfidence;
      
      sourcePrices.push({ 
        symbol: 'UNKNOWN',
        price: avgPrice, 
        timestamp: Date.now(),
        source: 'cache' as const,
        confidence: 0.5,
        weight 
      });
    });

    if (sourcePrices.length === 0) return null;

    // 计算加权平均价格
    const totalWeight = sourcePrices.reduce((sum, s) => sum + s.weight, 0);
    const weightedPrice = sourcePrices.reduce((sum, s) => sum + s.price * s.weight, 0) / totalWeight;

    return weightedPrice;
  }

  // 更新TWAP（时间加权平均价格）
  private updateTWAP(symbol: string, price: number) {
    if (!this.twapCache.has(symbol)) {
      this.twapCache.set(symbol, new Map());
    }

    const twapData = this.twapCache.get(symbol)!;
    const now = Date.now();

    PRICE_CONFIG.TWAP_WINDOWS.forEach(windowMs => {
      if (!twapData.has(windowMs)) {
        twapData.set(windowMs, []);
      }
      
      const windowPrices = twapData.get(windowMs)!;
      windowPrices.push(price);
      
      // 只保留窗口期内的数据
      const cutoff = now - windowMs;
      const filteredPrices = windowPrices.filter((_, index) => {
        const priceTime = now - (windowPrices.length - index - 1) * 1000; // 假设每秒一个价格点
        return priceTime > cutoff;
      });
      
      twapData.set(windowMs, filteredPrices);
    });
  }

  // 获取TWAP价格
  getTWAP(symbol: string, windowMs: number): number | null {
    const twapData = this.twapCache.get(symbol);
    if (!twapData) return null;

    const prices = twapData.get(windowMs);
    if (!prices || prices.length === 0) return null;

    return prices.reduce((sum, price) => sum + price, 0) / prices.length;
  }

  // 检查价格滑点
  checkSlippage(symbol: string, expectedPrice: number, actualPrice: number): boolean {
    const slippage = Math.abs(actualPrice - expectedPrice) / expectedPrice;
    return slippage <= PRICE_CONFIG.SLIPPAGE_THRESHOLD;
  }

  // 获取最佳价格（考虑滑点保护）
  getBestPrice(symbol: string, side: 'buy' | 'sell'): { price: number; source: string; slippage: number } | null {
    const prices = this.priceCache.get(symbol);
    if (!prices || prices.length === 0) return null;

    // 按时间排序，获取最新价格
    const recentPrices = prices
      .filter(p => Date.now() - p.timestamp < PRICE_CONFIG.CACHE_DURATION)
      .sort((a, b) => b.timestamp - a.timestamp);

    if (recentPrices.length === 0) return null;

    // 选择最佳价格（考虑滑点）
    let bestPrice = recentPrices[0];
    let minSlippage = Infinity;

    recentPrices.forEach(price => {
      const slippage = Math.abs(price.price - bestPrice.price) / bestPrice.price;
      if (slippage < minSlippage && slippage <= PRICE_CONFIG.SLIPPAGE_THRESHOLD) {
        bestPrice = price;
        minSlippage = slippage;
      }
    });

    return {
      price: bestPrice.price,
      source: bestPrice.source,
      slippage: minSlippage
    };
  }

  // 订阅价格更新
  subscribe(callback: (update: PriceUpdate) => void) {
    this.callbacks.add(callback);
    return () => this.callbacks.delete(callback);
  }

  // 通知价格更新
  private notifyPriceUpdate(symbol: string, price: number, source: string) {
    const lastPrice = this.lastUpdate.get(symbol);
    const change = lastPrice ? price - lastPrice : 0;
    const changePercent = lastPrice ? (change / lastPrice) * 100 : 0;

    // 只有价格变化超过阈值时才通知
    if (Math.abs(changePercent) >= PRICE_CONFIG.PRICE_CHANGE_THRESHOLD * 100) {
      const update: PriceUpdate = {
        symbol,
        price,
        change,
        changePercent,
        timestamp: Date.now(),
        source
      };

      this.callbacks.forEach(callback => callback(update));
    }

    this.lastUpdate.set(symbol, price);
  }

  // 获取价格历史
  getPriceHistory(symbol: string, windowMs: number = 3600000): PriceData[] {
    const prices = this.priceCache.get(symbol);
    if (!prices) return [];

    const cutoff = Date.now() - windowMs;
    return prices.filter(p => p.timestamp > cutoff);
  }

  // 清理过期数据
  cleanup() {
    const now = Date.now();
    const cutoff = now - 3600000; // 1小时前

    this.priceCache.forEach((prices, symbol) => {
      const filtered = prices.filter(p => p.timestamp > cutoff);
      if (filtered.length === 0) {
        this.priceCache.delete(symbol);
      } else {
        this.priceCache.set(symbol, filtered);
      }
    });

    this.twapCache.forEach((twapData, symbol) => {
      twapData.forEach((prices, windowMs) => {
        const cutoff = now - windowMs;
        const filtered = prices.filter((_, index) => {
          const priceTime = now - (prices.length - index - 1) * 1000;
          return priceTime > cutoff;
        });
        twapData.set(windowMs, filtered);
      });
    });
  }
}

// 单例实例
export const priceAggregator = new PriceAggregator();

// 定期清理过期数据
setInterval(() => {
  priceAggregator.cleanup();
}, 60000); // 每分钟清理一次

export default priceAggregator;

