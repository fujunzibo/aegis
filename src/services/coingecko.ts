import { NETWORKS } from '../utils/constants';

const COINGECKO_API_BASE = 'https://api.coingecko.com/api/v3';

// CoinGecko 平台ID映射
const PLATFORM_IDS: Record<string, string> = {
  'ETHEREUM': 'ethereum',
  'OPTIMISM': 'optimistic-ethereum',
  'ARBITRUM': 'arbitrum-one',
  'POLYGON': 'polygon-pos',
  'BASE': 'base',
  'BNB': 'binance-smart-chain',
  'AVALANCHE': 'avalanche',
  'CELO': 'celo',
  'ZKSYNC': 'zksync',
  'BLAST': 'blast',
  'MANTA': 'manta-pacific'
};

// 代币ID映射
const TOKEN_IDS: Record<string, string> = {
  'ETH': 'ethereum',
  'MATIC': 'matic-network',
  'BNB': 'binancecoin',
  'AVAX': 'avalanche-2',
  'CELO': 'celo',
  'OP': 'optimism',
  'ARB': 'arbitrum',
  'USDC': 'usd-coin',
  'USDT': 'tether',
  'DAI': 'dai',
  'WBTC': 'wrapped-bitcoin'
};

interface CoinGeckoPrice {
  [tokenId: string]: {
    usd: number;
  };
}

/**
 * 从CoinGecko获取代币价格
 */
export const getTokenPriceFromCoinGecko = async (symbol: string, network: keyof typeof NETWORKS): Promise<number> => {
  try {
    // 获取代币ID，并根据网络进行调整
    let tokenId = TOKEN_IDS[symbol];
    if (!tokenId) {
      // 如果找不到直接映射，尝试使用网络特定的映射
      const networkSpecificId = `${symbol.toLowerCase()}-${PLATFORM_IDS[network]}`;
      console.log(`Trying network-specific token ID: ${networkSpecificId}`);
      tokenId = networkSpecificId;
    }
    if (!tokenId) {
      console.error(`Token ID not found for symbol: ${symbol}`);
      return 0;
    }

    // 构建API URL
    const url = `${COINGECKO_API_BASE}/simple/price?ids=${tokenId}&vs_currencies=usd`;

    // 发送请求
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json() as CoinGeckoPrice;
    const price = data[tokenId]?.usd;

    if (!price) {
      console.error(`Price not found for token: ${symbol}`);
      return 0;
    }

    return price;
  } catch (error) {
    console.error(`Error fetching price from CoinGecko for ${symbol}:`, error);
    return 0;
  }
};

/**
 * 从CoinGecko获取代币合约价格
 */
export const getTokenContractPriceFromCoinGecko = async (
  contractAddress: string,
  network: keyof typeof NETWORKS
): Promise<number> => {
  try {
    const platformId = PLATFORM_IDS[network];
    if (!platformId) {
      console.error(`Platform ID not found for network: ${network}`);
      return 0;
    }

    // 构建API URL
    const url = `${COINGECKO_API_BASE}/simple/token_price/${platformId}?contract_addresses=${contractAddress}&vs_currencies=usd`;

    // 发送请求
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json() as Record<string, { usd: number }>;
    const price = data[contractAddress.toLowerCase()]?.usd;

    if (!price) {
      console.error(`Price not found for contract: ${contractAddress} on ${network}`);
      return 0;
    }

    return price;
  } catch (error) {
    console.error(`Error fetching price from CoinGecko for contract ${contractAddress}:`, error);
    return 0;
  }
};