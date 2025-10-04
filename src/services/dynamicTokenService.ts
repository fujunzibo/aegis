import { API_CONFIG } from '../config/api.ts';

interface TokenInfo {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  chainId: number;
  logoURI?: string;
  coingeckoId?: string;
}

interface TokenSearchResult {
  id: string;
  symbol: string;
  name: string;
  platforms: Record<string, string>;
}

class DynamicTokenService {
  private tokenCache = new Map<string, TokenInfo>();
  private coingeckoIdCache = new Map<string, string>();
  private readonly CACHE_DURATION = 24 * 60 * 60 * 1000; // 24小时缓存
  private readonly MAX_CACHE_SIZE = 10000; // 最大缓存10000个代币

  /**
   * 通过合约地址获取代币信息
   */
  async getTokenByAddress(address: string, chainId: number = 1): Promise<TokenInfo | null> {
    const cacheKey = `${address.toLowerCase()}_${chainId}`;
    const cached = this.tokenCache.get(cacheKey);
    
    if (cached) {
      return cached;
    }

    try {
      // CoinGecko API已禁用，直接尝试从其他源获取
      console.log(`⚠️ CoinGecko API已禁用，跳过 ${address} 的CoinGecko查询`);
      
      const tokenInfo = await this.getTokenInfoFromOtherSources(address, chainId);
      if (tokenInfo) {
        this.cacheToken(cacheKey, tokenInfo);
        return tokenInfo;
      }

      return null;
    } catch (error) {
      console.error(`Error fetching token info for ${address}:`, error);
      return null;
    }
  }

  /**
   * 通过符号搜索代币
   */
  async searchTokenBySymbol(symbol: string, chainId: number = 1): Promise<TokenInfo[]> {
    console.log(`⚠️ CoinGecko API已禁用，跳过 ${symbol} 的搜索`);
    return [];
  }

  /**
   * 获取代币价格（支持动态代币）
   */
  async getTokenPrice(address: string, chainId: number = 1): Promise<number> {
    console.log(`⚠️ CoinGecko API已禁用，跳过 ${address} 的价格获取`);
    return 0;
  }

  /**
   * 检查代币是否在Uniswap上存在
   */
  async isTokenOnUniswap(address: string, chainId: number = 1): Promise<boolean> {
    try {
      // 这里可以调用Uniswap API检查代币是否存在
      // 暂时返回true，实际实现需要调用Uniswap的token API
      return true;
    } catch (error) {
      console.error(`Error checking if token ${address} is on Uniswap:`, error);
      return false;
    }
  }

  /**
   * 获取所有支持的代币列表
   */
  async getAllSupportedTokens(chainId: number = 1): Promise<TokenInfo[]> {
    try {
      // 从CoinGecko获取所有代币
      const response = await fetch(
        `https://api.coingecko.com/api/v3/coins/list?include_platform=true`,
        {
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'MultiChainWallet/1.0',
            'X-CG-Demo-API-Key': API_CONFIG.COINGECKO_API_KEY
          }
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      const tokens: TokenInfo[] = [];

      for (const token of data) {
        const platformAddress = this.getPlatformAddress(token, chainId);
        if (platformAddress) {
          tokens.push({
            address: platformAddress,
            symbol: token.symbol.toUpperCase(),
            name: token.name,
            decimals: 18, // 默认18位小数
            chainId,
            coingeckoId: token.id
          });
        }
      }

      return tokens;
    } catch (error) {
      console.error('Error getting all supported tokens:', error);
      return [];
    }
  }

  private async getCoingeckoIdByAddress(address: string, chainId: number): Promise<string | null> {
    const cacheKey = `coingecko_${address.toLowerCase()}_${chainId}`;
    const cached = this.coingeckoIdCache.get(cacheKey);
    
    if (cached) {
      return cached;
    }

    try {
      const platformId = this.getPlatformId(chainId);
      if (!platformId) {
        return null;
      }

      const response = await fetch(
        `https://api.coingecko.com/api/v3/coins/${platformId}/contract/${address}`,
        {
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'MultiChainWallet/1.0',
            'X-CG-Demo-API-Key': API_CONFIG.COINGECKO_API_KEY
          }
        }
      );

      if (response.ok) {
        const data = await response.json();
        const coingeckoId = data.id;
        this.coingeckoIdCache.set(cacheKey, coingeckoId);
        return coingeckoId;
      }

      return null;
    } catch (error) {
      console.error(`Error getting CoinGecko ID for ${address}:`, error);
      return null;
    }
  }

  private async searchCoingecko(query: string): Promise<TokenSearchResult[]> {
    try {
      const response = await fetch(
        `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(query)}`,
        {
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'MultiChainWallet/1.0',
            'X-CG-Demo-API-Key': API_CONFIG.COINGECKO_API_KEY
          }
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data.coins || [];
    } catch (error) {
      console.error(`Error searching CoinGecko for ${query}:`, error);
      return [];
    }
  }

  private async getTokenInfoFromCoingecko(coingeckoId: string, address: string, chainId: number): Promise<TokenInfo | null> {
    try {
      const response = await fetch(
        `https://api.coingecko.com/api/v3/coins/${coingeckoId}`,
        {
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'MultiChainWallet/1.0',
            'X-CG-Demo-API-Key': API_CONFIG.COINGECKO_API_KEY
          }
        }
      );

      if (!response.ok) {
        return null;
      }

      const data = await response.json();
      return {
        address,
        symbol: data.symbol.toUpperCase(),
        name: data.name,
        decimals: 18, // CoinGecko API不提供decimals，使用默认值
        chainId,
        logoURI: data.image?.small,
        coingeckoId
      };
    } catch (error) {
      console.error(`Error getting token info from CoinGecko for ${coingeckoId}:`, error);
      return null;
    }
  }

  private async getTokenInfoFromOtherSources(address: string, chainId: number): Promise<TokenInfo | null> {
    // 这里可以实现从其他数据源获取代币信息
    // 比如从区块链直接查询，或者从其他API
    return null;
  }

  private async getPriceFromCoingecko(coingeckoId: string): Promise<number> {
    try {
      const response = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${coingeckoId}&vs_currencies=usd`,
        {
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'MultiChainWallet/1.0',
            'X-CG-Demo-API-Key': API_CONFIG.COINGECKO_API_KEY
          }
        }
      );

      if (!response.ok) {
        return 0;
      }

      const data = await response.json();
      return data[coingeckoId]?.usd || 0;
    } catch (error) {
      console.error(`Error getting price from CoinGecko for ${coingeckoId}:`, error);
      return 0;
    }
  }

  private async getPriceFromDEX(address: string, chainId: number): Promise<number> {
    // 这里可以实现从DEX获取价格
    // 比如调用Uniswap V3 API或者直接查询链上数据
    return 0;
  }

  private getPlatformAddress(token: any, chainId: number): string | null {
    const platformMap: Record<number, string> = {
      1: 'ethereum',
      137: 'polygon-pos',
      56: 'binance-smart-chain',
      43114: 'avalanche',
      10: 'optimistic-ethereum',
      42161: 'arbitrum-one',
      8453: 'base',
      250: 'fantom',
      25: 'cronos',
      100: 'xdai',
      1284: 'moonbeam',
      1285: 'moonriver',
      1287: 'moonbase',
      42220: 'celo',
      324: 'zksync',
      169: 'manta-pacific',
      81457: 'blast',
      480: 'world-coin',
      7777777: 'zora'
    };

    const platformId = platformMap[chainId];
    if (!platformId || !token.platforms) {
      return null;
    }

    return token.platforms[platformId] || null;
  }

  private getPlatformId(chainId: number): string | null {
    const platformMap: Record<number, string> = {
      1: 'ethereum',
      137: 'polygon-pos',
      56: 'binance-smart-chain',
      43114: 'avalanche',
      10: 'optimistic-ethereum',
      42161: 'arbitrum-one',
      8453: 'base',
      250: 'fantom',
      25: 'cronos',
      100: 'xdai',
      1284: 'moonbeam',
      1285: 'moonriver',
      1287: 'moonbase',
      42220: 'celo',
      324: 'zksync',
      169: 'manta-pacific',
      81457: 'blast',
      480: 'world-coin',
      7777777: 'zora'
    };

    return platformMap[chainId] || null;
  }

  private cacheToken(key: string, token: TokenInfo) {
    // 如果缓存已满，删除最旧的条目
    if (this.tokenCache.size >= this.MAX_CACHE_SIZE) {
      const firstKey = this.tokenCache.keys().next().value;
      this.tokenCache.delete(firstKey);
    }
    
    this.tokenCache.set(key, token);
  }

  /**
   * 清理缓存
   */
  clearCache() {
    this.tokenCache.clear();
    this.coingeckoIdCache.clear();
  }

  /**
   * 获取缓存统计
   */
  getCacheStats() {
    return {
      tokenCacheSize: this.tokenCache.size,
      coingeckoIdCacheSize: this.coingeckoIdCache.size,
      maxCacheSize: this.MAX_CACHE_SIZE
    };
  }
}

// 创建单例实例
export const dynamicTokenService = new DynamicTokenService();

// 导出类型和函数
export type { TokenInfo, TokenSearchResult };
export { DynamicTokenService };
