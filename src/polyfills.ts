import { Buffer } from 'buffer';
import process from 'process';

globalThis.Buffer = Buffer;
(globalThis as typeof globalThis & { process?: typeof process }).process = process;

// 全局错误处理：捕获函数 name 属性修改错误
if (typeof window !== 'undefined') {
  const originalErrorHandler = window.onerror;
  window.onerror = function(message, source, lineno, colno, error) {
    // 如果是函数 name 属性相关的错误，尝试忽略或提供更友好的错误信息
    if (typeof message === 'string' && message.includes("Cannot assign to read only property 'name'")) {
      console.warn('检测到函数 name 属性修改错误，这通常来自某个库的兼容性问题:', {
        message,
        source,
        error
      });
      // 返回 true 表示错误已处理，阻止默认错误处理
      return true;
    }
    // 其他错误使用原始错误处理
    if (originalErrorHandler) {
      return originalErrorHandler.call(this, message, source, lineno, colno, error);
    }
    return false;
  };
}

// 添加全局模拟资产数据
interface MockAsset {
  symbol: string;
  price: string;
}

// 声明全局 window 对象的扩展
declare global {
  interface Window {
    mockAssets: MockAsset[];
  }
}

// 初始化模拟资产数据
window.mockAssets = [
  { symbol: 'BTC', price: '60000' },
  { symbol: 'ETH', price: '3000' },
  { symbol: 'BNB', price: '500' },
  { symbol: 'USDT', price: '1' },
  { symbol: 'USDC', price: '1' },
  { symbol: 'DAI', price: '1' },
  { symbol: 'XRP', price: '0.5' },
  { symbol: 'ADA', price: '0.4' },
  { symbol: 'SOL', price: '100' },
  { symbol: 'DOGE', price: '0.1' },
  { symbol: 'DOT', price: '7' }
]; 