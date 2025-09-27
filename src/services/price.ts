import { Token } from '../types/token';
import { NETWORKS, TOKENS, DEX_CONFIGS } from '../utils/constants';
import { DexFactory } from './dex/DexFactory';
import { getTokenPriceFromCoinGecko, getTokenContractPriceFromCoinGecko } from './coingecko';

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
const CACHE_DURATION = 60000; // 60秒缓存
const PRICE_HISTORY_LENGTH = 5; // 保留最近5个价格点
const PRICE_CHANGE_THRESHOLD = 0.02; // 2%价格变化阈值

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
 * 从CoinGecko获取价格
 */
const getCoinGeckoPrice = async (network: SupportedNetworks, tokenSymbol: string): Promise<number> => {
  try {
    // 首先尝试使用代币符号获取价格
    let price = await getTokenPriceFromCoinGecko(tokenSymbol, network);
    
    // 如果通过符号获取失败，尝试使用合约地址获取
    if (price === 0) {
      const tokenAddress = getTokenAddress(tokenSymbol, network);
      if (tokenAddress && tokenAddress !== 'native') {
        price = await getTokenContractPriceFromCoinGecko(tokenAddress, network);
      }
    }

    return price;
  } catch (error) {
    console.error(`Error fetching price from CoinGecko for ${tokenSymbol}:`, error);
    return 0;
  }
};

/**
 * 从DEX获取价格（作为备用）
 */
const getDexPrice = async (network: SupportedNetworks, tokenSymbol: string): Promise<number> => {
  try {
    // 非 EVM 网络直接跳过 DEX 路径
    const nonEvm: SupportedNetworks[] = ['BITCOIN', 'SOLANA', 'SUI'] as any;
    if ((nonEvm as any).includes(network)) {
      return 0;
    }
    // 获取网络配置
    const networkConfig = NETWORKS[network];
    if (!networkConfig) {
      console.error(`Network configuration not found for ${network}`);
      return 0;
    }

    // 获取代币地址
    const tokenAddress = getTokenAddress(tokenSymbol, network);
    if (!tokenAddress) {
      console.error(`Token address not found for ${tokenSymbol} on ${network}`);
      return 0;
    }

    // 获取USDC地址
    const usdcAddress = TOKENS[`USDC_${network}` as keyof typeof TOKENS]?.address;
    if (!usdcAddress) {
      console.error(`USDC address not found for ${network}`);
      return 0;
    }

    // 创建代币实例
    const token = new Token(
      networkConfig.chainId,
      tokenAddress,
      18, // 假设所有代币都是18位小数，实际应该从TOKENS配置中获取
      tokenSymbol,
      tokenSymbol
    );

    const usdc = new Token(
      networkConfig.chainId,
      usdcAddress,
      6,
      'USDC',
      'USD Coin'
    );

    // 使用DexFactory获取正确的DEX服务
    const dexFactory = DexFactory.getInstance();
    const dexService = await dexFactory.getDexService(networkConfig.chainId);

    // 获取报价
    const quote = await dexService.getQuote({
      tokenIn: token,
      tokenOut: usdc,
      amount: '1',
      fee: DEX_CONFIGS[network].defaultFee
    });

    console.log(`Price quote for ${tokenSymbol} on ${network}:`, quote);

    const price = parseFloat(quote.estimatedAmount);
    if (isNaN(price) || price <= 0) {
      console.error(`Invalid price received for ${tokenSymbol} on ${network}`);
      return 0;
    }

    return price;
  } catch (error) {
    console.error(`Error fetching DEX price for ${tokenSymbol} on ${network}:`, error);
    return 0;
  }
};

/**
 * 获取代币价格
 */
export const getTokenPrice = async (symbol: string, network: SupportedNetworks = 'ETHEREUM'): Promise<number> => {
  try {
    const cacheKey = `${symbol}_${network}`;
    const cachedPrice = PRICE_CACHE.get(cacheKey);
    
    if (cachedPrice && Date.now() - cachedPrice.timestamp < CACHE_DURATION) {
      return cachedPrice.price;
    }

    // 首先尝试从DEX获取价格
    let newPrice = await getDexPrice(network, symbol);
    
    // 如果DEX获取失败，回退到CoinGecko价格
    if (newPrice === 0) {
      console.log(`DEX price not available for ${symbol}, falling back to CoinGecko price`);
      newPrice = await getCoinGeckoPrice(network, symbol);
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

    // 如果获取新价格失败，返回最后一个有效价格
    return cachedPrice?.price || 0;
  } catch (error) {
    console.error(`Error fetching ${symbol} price:`, error);
    const cachedPrice = PRICE_CACHE.get(`${symbol}_${network}`);
    return cachedPrice?.price || 0;
  }
};

/**
 * 获取代币地址
 */
const getTokenAddress = (symbol: string, network: SupportedNetworks): string | null => {
  // 查找特定网络的代币配置
  const tokenKey = Object.keys(TOKENS).find(key => {
    const token = TOKENS[key as keyof typeof TOKENS];
    return token.symbol === symbol && token.network === network;
  });

  if (!tokenKey) {
    console.error(`Token configuration not found for ${symbol} on ${network}`);
    return null;
  }

  const token = TOKENS[tokenKey as keyof typeof TOKENS];
  if (token.address === 'native') {
    // 仅对 EVM 网络使用包装地址
    const evmNetworks: SupportedNetworks[] = ['ETHEREUM','OPTIMISM','POLYGON','ARBITRUM','BSC','AVALANCHE','BASE','CELO','ZKSYNC','MANTA','BLAST','WORLDCHAIN','ZORA'] as any;
    if (!(evmNetworks as any).includes(network)) {
      return null;
    }
    // 如果是原生代币，根据网络使用相应的包装代币地址
    const wrappedTokenSymbol = network === 'POLYGON' ? 'WMATIC' : 'WETH';
    const wrappedKey = Object.keys(TOKENS).find(key => {
      const t = TOKENS[key as keyof typeof TOKENS];
      return t.symbol === wrappedTokenSymbol && t.network === network;
    });
    return wrappedKey ? TOKENS[wrappedKey as keyof typeof TOKENS].address : null;
  }

  return token.address;
};

/**
 * 清除价格缓存
 */
export const clearPriceCache = (): void => {
  PRICE_CACHE.clear();
};

/**
 * 批量获取代币价格
 */
export const getBatchTokenPrices = async (tokens: TokenPriceRequest[]): Promise<Map<string, number>> => {
  const prices = new Map<string, number>();
  
  // 使用Promise.all并发获取所有价格
  const pricePromises = tokens.map(async ({ symbol, network }) => {
    try {
      const price = await getTokenPrice(symbol, network as SupportedNetworks);
      prices.set(`${symbol}_${network}`, price);
    } catch (error) {
      console.error(`获取${symbol}价格失败:`, error);
      const cachedPrice = PRICE_CACHE.get(`${symbol}_${network}`);
      prices.set(`${symbol}_${network}`, cachedPrice?.price || 0);
    }
  });

  await Promise.all(pricePromises);
  return prices;
};