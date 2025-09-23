// 价格更新管理器
// 参考Uniswap的价格更新策略，整合多源数据和TWAP机制

import priceAggregator, { PriceUpdate } from './priceAggregator';
import multiSourcePriceService from './multiSourcePriceService';

export interface PriceUpdateCallback {
  (update: PriceUpdate): void;
}

export interface PriceManagerConfig {
  // 更新频率配置
  updateInterval: number; // 毫秒
  // 价格变化阈值
  priceChangeThreshold: number; // 百分比
  // 滑点保护
  slippageProtection: boolean;
  // TWAP配置
  enableTWAP: boolean;
  twapWindows: number[]; // 毫秒
  // 缓存配置
  cacheEnabled: boolean;
  cacheDuration: number; // 毫秒
}

const DEFAULT_CONFIG: PriceManagerConfig = {
  updateInterval: 1000, // 1秒更新一次
  priceChangeThreshold: 0.1, // 0.1%变化阈值
  slippageProtection: true,
  enableTWAP: true,
  twapWindows: [300000, 900000, 3600000], // 5分钟, 15分钟, 1小时
  cacheEnabled: true,
  cacheDuration: 30000 // 30秒缓存
};

class PriceUpdateManager {
  private config: PriceManagerConfig;
  private callbacks = new Set<PriceUpdateCallback>();
  private updateInterval: NodeJS.Timeout | null = null;
  private isRunning = false;
  private lastPrices = new Map<string, number>();
  private priceHistory = new Map<string, number[]>();

  constructor(config: Partial<PriceManagerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  // 启动价格更新管理器
  async start() {
    if (this.isRunning) return;
    this.isRunning = true;

    console.log('Starting price update manager...');
    
    // 启动多源价格服务
    await multiSourcePriceService.start();
    
    // 订阅价格聚合器更新
    priceAggregator.subscribe(this.handlePriceUpdate.bind(this));
    
    // 启动定期更新
    this.startUpdateInterval();
  }

  // 停止价格更新管理器
  stop() {
    this.isRunning = false;
    
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
    
    multiSourcePriceService.stop();
    this.callbacks.clear();
  }

  // 订阅价格更新
  subscribe(callback: PriceUpdateCallback) {
    this.callbacks.add(callback);
    return () => this.callbacks.delete(callback);
  }

  // 处理价格更新
  private handlePriceUpdate(update: PriceUpdate) {
    const { symbol, price, changePercent } = update;
    
    // 检查价格变化阈值
    if (Math.abs(changePercent) < this.config.priceChangeThreshold) {
      return;
    }

    // 滑点保护
    if (this.config.slippageProtection) {
      const lastPrice = this.lastPrices.get(symbol);
      if (lastPrice) {
        const slippage = Math.abs(price - lastPrice) / lastPrice;
        if (slippage > 0.05) { // 5%滑点保护
          console.warn(`Price slippage detected for ${symbol}: ${slippage * 100}%`);
          return;
        }
      }
    }

    // 更新价格历史
    this.updatePriceHistory(symbol, price);
    
    // 更新最后价格
    this.lastPrices.set(symbol, price);
    
    // 通知订阅者
    this.notifyCallbacks(update);
  }

  // 更新价格历史
  private updatePriceHistory(symbol: string, price: number) {
    if (!this.priceHistory.has(symbol)) {
      this.priceHistory.set(symbol, []);
    }
    
    const history = this.priceHistory.get(symbol)!;
    history.push(price);
    
    // 只保留最近100个价格点
    if (history.length > 100) {
      history.shift();
    }
  }

  // 通知回调
  private notifyCallbacks(update: PriceUpdate) {
    this.callbacks.forEach(callback => {
      try {
        callback(update);
      } catch (error) {
        console.error('Price update callback error:', error);
      }
    });
  }

  // 启动定期更新
  private startUpdateInterval() {
    this.updateInterval = setInterval(() => {
      if (!this.isRunning) return;
      
      // 定期清理过期数据
      this.cleanup();
      
      // 检查连接状态
      this.checkConnectionStatus();
    }, this.config.updateInterval);
  }

  // 清理过期数据
  private cleanup() {
    const now = Date.now();
    const cutoff = now - this.config.cacheDuration;
    
    // 清理价格历史
    this.priceHistory.forEach((history, symbol) => {
      const filtered = history.filter((_, index) => {
        const priceTime = now - (history.length - index - 1) * 1000;
        return priceTime > cutoff;
      });
      
      if (filtered.length === 0) {
        this.priceHistory.delete(symbol);
      } else {
        this.priceHistory.set(symbol, filtered);
      }
    });
  }

  // 检查连接状态
  private checkConnectionStatus() {
    const status = multiSourcePriceService.getConnectionStatus();
    const connectedSources = Object.values(status).filter(s => s === 'connected').length;
    
    if (connectedSources === 0) {
      console.warn('No price sources connected, attempting to restart...');
      multiSourcePriceService.start();
    }
  }

  // 获取当前价格
  getCurrentPrice(symbol: string): number | null {
    return this.lastPrices.get(symbol) || null;
  }

  // 获取价格历史
  getPriceHistory(symbol: string): number[] {
    return this.priceHistory.get(symbol) || [];
  }

  // 获取TWAP价格
  getTWAP(symbol: string, windowMs: number): number | null {
    if (!this.config.enableTWAP) return null;
    return priceAggregator.getTWAP(symbol, windowMs);
  }

  // 获取最佳价格
  getBestPrice(symbol: string, side: 'buy' | 'sell') {
    return priceAggregator.getBestPrice(symbol, side);
  }

  // 获取价格变化统计
  getPriceStats(symbol: string) {
    const history = this.getPriceHistory(symbol);
    if (history.length < 2) return null;

    const current = history[history.length - 1];
    const previous = history[history.length - 2];
    const change = current - previous;
    const changePercent = (change / previous) * 100;

    // 计算波动率
    const returns = [];
    for (let i = 1; i < history.length; i++) {
      returns.push((history[i] - history[i - 1]) / history[i - 1]);
    }
    
    const avgReturn = returns.reduce((sum, r) => sum + r, 0) / returns.length;
    const variance = returns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / returns.length;
    const volatility = Math.sqrt(variance) * 100;

    return {
      current,
      change,
      changePercent,
      volatility,
      historyLength: history.length
    };
  }

  // 更新配置
  updateConfig(newConfig: Partial<PriceManagerConfig>) {
    this.config = { ...this.config, ...newConfig };
    
    // 重启更新间隔
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.startUpdateInterval();
    }
  }

  // 获取配置
  getConfig(): PriceManagerConfig {
    return { ...this.config };
  }

  // 获取连接状态
  getConnectionStatus() {
    return multiSourcePriceService.getConnectionStatus();
  }
}

// 单例实例
export const priceUpdateManager = new PriceUpdateManager();

export default priceUpdateManager;

