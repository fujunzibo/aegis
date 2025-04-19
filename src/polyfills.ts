import { Buffer } from 'buffer';
globalThis.Buffer = Buffer;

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
  { symbol: 'XRP', price: '0.5' },
  { symbol: 'ADA', price: '0.4' },
  { symbol: 'SOL', price: '100' },
  { symbol: 'DOGE', price: '0.1' },
  { symbol: 'DOT', price: '7' }
]; 