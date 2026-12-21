import { Contract, JsonRpcProvider, formatUnits } from 'ethers';
import { NETWORKS } from '../utils/constants';
import { AEGIS_POOLS } from './liquidity/aegisPools';
import { websocketPriceService } from './websocketPriceService';
import { dynamicTokenService } from './dynamicTokenService';

interface PriceCacheEntry {
  price: number;
  timestamp: number;
  history: number[];  // 用于价格平滑
}

interface TokenPriceRequest {
  symbol: string;
  network: string;
}

type SupportedNetworks = keyof typeof NETWORKS;

const PRICE_CACHE = new Map<string, PriceCacheEntry>();
const AEGIS_POOL_PRICE_CACHE = new Map<string, { price: number; at: number }>();
const PRICE_HISTORY_LENGTH = 5; // 保留最近5个价格点
const PRICE_CHANGE_THRESHOLD = 0.02; // 2%价格变化阈值

// 代币符号到CoinGecko ID的映射
const TOKEN_SYMBOL_TO_ID: Record<string, string> = {
  'BTC': 'bitcoin',
  'ETH': 'ethereum',
  'BNB': 'binancecoin',
  'SOL': 'solana',
  'ADA': 'cardano',
  'XRP': 'ripple',
  'DOGE': 'dogecoin',
  'DOT': 'polkadot',
  'MATIC': 'polygon',
  'LINK': 'chainlink',
  'AVAX': 'avalanche-2',
  'ATOM': 'cosmos',
  'NEAR': 'near',
  'USDT': 'tether',
  'USDC': 'usd-coin',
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
  'WETH': 'weth',
  'CELO': 'celo',
  'LTC': 'litecoin',
  'BCH': 'bitcoin-cash',
  'TRX': 'tron',
  'XMR': 'monero',
  'DASH': 'dash',
  'ZEC': 'zcash',
  'ETC': 'ethereum-classic',
  'XLM': 'stellar',
  'OP': 'optimism',
  'ARB': 'arbitrum',
  'BASE': 'base',
  'BLAST': 'blast',
    'MANTA': 'manta-pacific',
    'ALIENX': 'alien-x',
    'ZKSYNC': 'zksync',
  'WORLD_CHAIN': 'world-coin',
  'ZORA': 'zora'
};

/**
 * 计算价格的中位数
 */
const getMedianPrice = (prices: number[]): number => {
  if (prices.length === 0) return 0;
  const sortedPrices = [...prices].sort((a, b) => a - b);
  const mid = Math.floor(sortedPrices.length / 2);
  return sortedPrices.length % 2 === 0
    ? (sortedPrices[mid - 1] + sortedPrices[mid]) / 2
    : sortedPrices[mid];
};

/**
 * 平滑价格
 */
const smoothPrice = (newPrice: number, history: number[]): number => {
  if (history.length === 0) return newPrice;
  const prices = [...history, newPrice];
  return getMedianPrice(prices);
};

/**
 * 检查价格变化是否超过阈值
 */
const isPriceChangeSignificant = (oldPrice: number, newPrice: number): boolean => {
  if (!oldPrice) return true;
  const change = Math.abs(newPrice - oldPrice) / oldPrice;
  return change >= PRICE_CHANGE_THRESHOLD;
};

/**
 * 获取增强的默认价格（更智能的默认价格策略）
 */
const getEnhancedDefaultPrice = (symbol: string): number => {
  const upperSymbol = symbol.toUpperCase();
  
  // 基于当前市场趋势的智能默认价格
  const enhancedDefaults: Record<string, number> = {
    // 主要加密货币（基于当前市场趋势）
    'BTC': 65000, 'ETH': 3500, 'BNB': 600, 'SOL': 200, 'ADA': 0.6,
    'XRP': 0.6, 'DOGE': 0.15, 'TRX': 0.12, 'DOT': 8, 'LTC': 90,
    'BCH': 400, 'XLM': 0.15, 'ETC': 25, 'ATOM': 12, 'NEAR': 6,
    'XMR': 200, 'DASH': 40, 'ZEC': 30, 'MATIC': 1.2, 'ARB': 2.0,
    'OP': 3.5, 'UNI': 12, 'LINK': 20, 'AAVE': 150, 'COMP': 60,
    'SNX': 4.0, 'YFI': 10000, 'MKR': 3000, 'SUSHI': 2.0, '1INCH': 0.6,
    'GRT': 0.25, 'USDC': 1, 'USDT': 1, 'DAI': 1, 'WBTC': 65000,
    'WETH': 3500, 'AVAX': 40, 'CELO': 1.0, 'CRO': 0.15,
    'MANA': 0.6, 'SAND': 0.8, 'ENJ': 0.4, 'AXS': 8, 'GALA': 0.05,
    'ILV': 120, 'CHZ': 0.15, 'HOT': 0.002, 'PEPE': 0.00001, 'SHIB': 0.000025,
    
    // 添加更多代币的智能默认价格
    'FTM': 0.8, 'EGLD': 15, 'FLOW': 0.8, 'HBAR': 0.1, 'ONE': 0.02,
    'LUNA': 0.8, 'RUNE': 5, 'KSM': 30, 'KAVA': 0.8, 'APT': 8,
    'SUI': 1.5, 'SEI': 0.3, 'INJ': 25, 'TIA': 15, 'DYM': 3,
    'PENDLE': 4, 'IMX': 2, 'METIS': 20, 'BOBA': 0.3, 'LRC': 0.2,
    'ZKSYNC': 0.1, 'SCRT': 0.8, 'BEAM': 0.02, 'GRIN': 0.02,
    'STORJ': 0.8, 'ANKR': 0.05, 'BAND': 2, 'SKL': 0.1, 'NKN': 0.1,
    'OGN': 0.1, 'CTK': 0.5, 'ALPHA': 0.1, 'RNDR': 8, 'HNT': 4,
    'IOTX': 0.05, 'THETA': 1.5, 'TFUEL': 0.05, 'SLP': 0.002,
    'WIN': 0.0001, 'BTT': 0.00001, 'JST': 0.05, 'SUN': 0.01,
    'BUSD': 1, 'TUSD': 1, 'USDP': 1, 'FRAX': 1, 'LUSD': 1,
    'SUSD': 1, 'GUSD': 1, 'HUSD': 1, 'USDN': 1, 'USTC': 0.01,
    'LUNC': 0.0001, 'KCS': 8, 'LEO': 4, 'HT': 2, 'OKB': 50,
    'FTT': 1, 'GT': 0.5, 'CAKE': 3, 'BAKE': 0.5, 'SXP': 0.5,
    'LDO': 2, 'CVX': 4, 'FXS': 6, 'LQTY': 1, 'RPL': 30,
    'APE': 2, 'GMX': 50, 'FLOKI': 0.00001, 'BONK': 0.00001,
    'WIF': 2, 'BOME': 0.00001, 'POPCAT': 0.1, 'MEW': 0.00001,
    'MYRO': 0.1, 'SLERF': 0.00001, 'PNUT': 0.00001, 'ACT': 0.1,
    'GOAT': 0.1, 'FET': 2, 'AGIX': 0.3, 'OCEAN': 0.8, 'RLC': 0.5,
    'NMR': 20, 'CTXC': 0.1, 'DBC': 0.01, 'WBNB': 600, 'WMATIC': 1.2,
    'WAVAX': 40, 'WFTM': 0.8, 'BAT': 0.3, 'RVN': 0.02, 'WAVES': 2,
    'DGB': 0.01, 'SC': 0.01, 'QTUM': 0.3, 'OMG': 0.5, 'ZRX': 0.3,
    'BSV': 50,
    'BLAST': 0.3,
    'MANTA': 0.5,
    'ALIENX': 0.1
  };
  
  const price = enhancedDefaults[upperSymbol];
  if (price) {
    console.log(`📊 Using enhanced default price for ${symbol}: $${price}`);
    return price;
  }
  
  // 如果找不到特定代币，使用基于代币名称的启发式价格
  if (upperSymbol.includes('USD') || upperSymbol.includes('USDT') || upperSymbol.includes('USDC')) {
    return 1;
  }
  
  if (upperSymbol.includes('BTC') || upperSymbol.includes('WBTC')) {
    return 65000;
  }
  
  if (upperSymbol.includes('ETH') || upperSymbol.includes('WETH')) {
    return 3500;
  }
  
  // 对于未知代币，返回0表示无法获取有效价格
  console.log(`📊 No price data available for unknown token: ${symbol}`);
  return 0;
};

async function aegisWrappedPrice(network: 'AEGIS' | 'AEGIS_MAINNET'): Promise<number> {
  const cached = AEGIS_POOL_PRICE_CACHE.get(network);
  if (cached && Date.now() - cached.at < 30000) return cached.price;
  const deployment = AEGIS_POOLS[network];
  const chain = NETWORKS[network];
  const provider = new JsonRpcProvider(chain.rpcUrl, chain.chainId, { staticNetwork: true });
  const pool = new Contract(deployment.pool, [
    'function pairId(address,address) view returns (bytes32)',
    'function pairs(bytes32) view returns (address token0, address token1, uint256 reserve0, uint256 reserve1)'
  ], provider);
  const id: string = await pool.pairId(deployment.waeg, deployment.usdae);
  const pair = await pool.pairs(id);
  const reserve0 = BigInt(pair.reserve0);
  const reserve1 = BigInt(pair.reserve1);
  if (reserve0 === 0n || reserve1 === 0n) {
    AEGIS_POOL_PRICE_CACHE.set(network, { price: 0, at: Date.now() });
    return 0;
  }
  const waegIs0 = String(pair.token0).toLowerCase() === deployment.waeg.toLowerCase();
  const reserveWaeg = waegIs0 ? reserve0 : reserve1;
  const reserveUsd = waegIs0 ? reserve1 : reserve0;
  const price = Number(formatUnits(reserveUsd * 10n ** 18n / reserveWaeg, 18));
  AEGIS_POOL_PRICE_CACHE.set(network, { price, at: Date.now() });
  return price;
}

/**
 * 获取代币价格（使用WebSocket实时数据）
 */
export const getTokenPrice = async (symbol: string, network: SupportedNetworks = 'ETHEREUM'): Promise<number> => {
  if (network === 'AEGIS' || network === 'AEGIS_MAINNET') {
    const upper = symbol.toUpperCase();
    if (upper === 'USDAE') return 1;
    if (upper === 'AEG' || upper === 'WAEG') {
      try {
        return await aegisWrappedPrice(network);
      } catch (error) {
        console.warn('读取 Aegis 资金池价格失败', error);
        return 0;
      }
    }
  }
  try {
    console.log(`🔍 Getting price for ${symbol} on ${network}`);
    
    const cacheKey = `${symbol}_${network}`;
    const cachedPrice = PRICE_CACHE.get(cacheKey);
    
    // 检查本地缓存（30秒有效期，因为WebSocket数据更新频繁）
    if (cachedPrice && Date.now() - cachedPrice.timestamp < 30000) {
      console.log(`✅ Using cached price for ${symbol}: ${cachedPrice.price}`);
      return cachedPrice.price;
    }

    // 从WebSocket价格服务获取实时价格
    let newPrice = websocketPriceService.getPrice(symbol);
    
    if (newPrice > 0) {
      console.log(`✅ Got WebSocket price for ${symbol}: $${newPrice}`);
    } else {
      // 如果WebSocket没有数据，尝试动态代币检测
      console.log(`🔄 No WebSocket price available for ${symbol}, trying dynamic token detection`);
      
      // 如果是合约地址格式，尝试通过地址获取价格
      if (symbol.startsWith('0x') && symbol.length === 42) {
        const chainId = getChainIdFromNetwork(network);
        newPrice = await dynamicTokenService.getTokenPrice(symbol, chainId);
        if (newPrice > 0) {
          console.log(`✅ Got dynamic price for ${symbol}: $${newPrice}`);
        }
      } else {
        // 尝试通过符号搜索代币
        const chainId = getChainIdFromNetwork(network);
        const searchResults = await dynamicTokenService.searchTokenBySymbol(symbol, chainId);
        if (searchResults.length > 0) {
          newPrice = await dynamicTokenService.getTokenPrice(searchResults[0].address, chainId);
          if (newPrice > 0) {
            console.log(`✅ Got dynamic price for ${symbol}: $${newPrice}`);
          }
        }
      }
    }

    // 如果所有方法都没有数据，使用默认价格
    if (newPrice === 0) {
      console.log(`🔄 No real-time price available for ${symbol}, using default price`);
      newPrice = getEnhancedDefaultPrice(symbol);
    }

    if (newPrice > 0) {
      const priceHistory = cachedPrice?.history || [];
      const smoothedPrice = smoothPrice(newPrice, priceHistory);

      // 检查价格变化是否显著
      if (!cachedPrice || isPriceChangeSignificant(cachedPrice.price, smoothedPrice)) {
        const newHistory = [...(priceHistory.slice(-PRICE_HISTORY_LENGTH + 1)), smoothedPrice];
        PRICE_CACHE.set(cacheKey, {
          price: smoothedPrice,
          timestamp: Date.now(),
          history: newHistory
        });
        return smoothedPrice;
      }

      // 如果价格变化不显著，保持原价格
      return cachedPrice.price;
    }

    // 如果获取新价格失败，返回最后一个有效价格或默认价格
    if (cachedPrice?.price) return cachedPrice.price;
    
    return getEnhancedDefaultPrice(symbol);
  } catch (error) {
    console.error(`Error fetching ${symbol} price:`, error);
    const cachedPrice = PRICE_CACHE.get(`${symbol}_${network}`);
    return cachedPrice?.price || getEnhancedDefaultPrice(symbol);
  }
};

/**
 * 从网络名称获取链ID
 */
const getChainIdFromNetwork = (network: SupportedNetworks): number => {
  const chainIdMap: Record<string, number> = {
    'ETHEREUM': 1,
    'OPTIMISM': 10,
    'ARBITRUM': 42161,
    'POLYGON': 137,
    'BASE': 8453,
    'BNB': 56,
    'AVALANCHE': 43114,
    'CELO': 42220,
    'ZKSYNC': 324,
    'WORLD_CHAIN': 480,
    'ZORA': 7777777,
    'BLAST': 81457,
    'MANTA': 169,
    'ALIENX': 1001,
    'SUI': 0, // Sui不是EVM链，使用特殊值
    'BITCOIN': 0, // Bitcoin不是EVM链
    'SOLANA': 0 // Solana不是EVM链
  };
  return chainIdMap[network] || 1;
};

/**
 * 清除价格缓存
 */
export const clearPriceCache = (): void => {
  PRICE_CACHE.clear();
};

/**
 * 批量获取代币价格（使用WebSocket实时数据）
 */
export const getBatchTokenPrices = async (tokens: TokenPriceRequest[]): Promise<Map<string, number>> => {
  const prices = new Map<string, number>();
  
  console.log(`🔍 Batch fetching prices for ${tokens.length} tokens using WebSocket service`);
  
  const allWebSocketPrices = websocketPriceService.getAllPrices();
  
  // First pass: collect from WebSocket (synchronous, no network calls)
  const tokensNeedingFallback: { symbol: string; network: string }[] = [];
  
  for (const { symbol, network } of tokens) {
    try {
      const cacheKey = `${symbol}_${network}`;
      const upperSymbol = symbol.toUpperCase();
      const aegisLocked = (network === 'AEGIS' || network === 'AEGIS_MAINNET')
        && (upperSymbol === 'USDAE' || upperSymbol === 'AEG' || upperSymbol === 'WAEG');
      if (aegisLocked) {
        tokensNeedingFallback.push({ symbol, network });
        continue;
      }
      
      const wsPriceData = allWebSocketPrices.get(upperSymbol);
      if (wsPriceData && wsPriceData.price > 0) {
        prices.set(cacheKey, wsPriceData.price);
        const priceHistory = PRICE_CACHE.get(cacheKey)?.history || [];
        const smoothedPrice = smoothPrice(wsPriceData.price, priceHistory);
        PRICE_CACHE.set(cacheKey, {
          price: smoothedPrice,
          timestamp: Date.now(),
          history: [...(priceHistory.slice(-PRICE_HISTORY_LENGTH + 1)), smoothedPrice]
        });
      } else {
        tokensNeedingFallback.push({ symbol, network });
      }
    } catch (error) {
      console.error(`获取${symbol}价格失败:`, error);
      const fallbackPrice = getEnhancedDefaultPrice(symbol);
      prices.set(`${symbol}_${network}`, fallbackPrice);
    }
  }

  // Second pass: fetch fallback prices in parallel using Promise.all
  if (tokensNeedingFallback.length > 0) {
    console.log(`📡 Fetching ${tokensNeedingFallback.length} token prices in parallel...`);
    
    const fallbackResults = await Promise.allSettled(
      tokensNeedingFallback.map(async ({ symbol, network }) => {
        try {
          const price = await getTokenPrice(symbol, network as SupportedNetworks);
          const cacheKey = `${symbol}_${network}`;
          prices.set(cacheKey, price > 0 ? price : getEnhancedDefaultPrice(symbol));
        } catch (error) {
          prices.set(`${symbol}_${network}`, getEnhancedDefaultPrice(symbol));
        }
      })
    );
  }
  
  return prices;
};

/**
 * 获取WebSocket价格服务状态
 */
export const getWebSocketPriceStatus = () => {
  return websocketPriceService.getConnectionStatus();
};

/**
 * 手动触发价格更新（WebSocket会自动更新）
 */
export const forcePriceUpdate = async () => {
  console.log('WebSocket价格服务会自动更新，无需手动触发');
};

/**
 * 通过合约地址获取代币信息
 */
export const getTokenByAddress = async (address: string, network: SupportedNetworks = 'ETHEREUM') => {
  const chainId = getChainIdFromNetwork(network);
  return await dynamicTokenService.getTokenByAddress(address, chainId);
};

/**
 * 搜索代币
 */
export const searchTokens = async (symbol: string, network: SupportedNetworks = 'ETHEREUM') => {
  const chainId = getChainIdFromNetwork(network);
  return await dynamicTokenService.searchTokenBySymbol(symbol, chainId);
};

/**
 * 获取所有支持的代币
 */
export const getAllSupportedTokens = async (network: SupportedNetworks = 'ETHEREUM') => {
  const chainId = getChainIdFromNetwork(network);
  return await dynamicTokenService.getAllSupportedTokens(chainId);
};

/**
 * 检查代币是否在Uniswap上存在
 */
export const isTokenOnUniswap = async (address: string, network: SupportedNetworks = 'ETHEREUM') => {
  const chainId = getChainIdFromNetwork(network);
  return await dynamicTokenService.isTokenOnUniswap(address, chainId);
};

/**
 * 获取动态代币服务缓存统计
 */
export const getDynamicTokenCacheStats = () => {
  return dynamicTokenService.getCacheStats();
};

/**
 * 清理动态代币服务缓存
 */
export const clearDynamicTokenCache = () => {
  dynamicTokenService.clearCache();
};