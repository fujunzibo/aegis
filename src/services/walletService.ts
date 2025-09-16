import Web3 from 'web3';
import store  from '../store';
import { updateAsset } from '../store/slices/userSlice';
import { NETWORKS, TOKENS } from '../utils/constants';
import { getTokenBalance, getBatchTokenBalances } from './balance';
import { fetchSolanaWalletBalances } from './solanaWalletService';
import { fetchBTCWalletBalances } from './btcWalletService';
import { fetchSuiWalletBalances } from './suiWalletService';

type SupportedNetworks = keyof typeof NETWORKS;

// 定义网络配置类型
interface NetworkConfig {
  name: string;
  chainId: number;
  rpcUrl: string;
  explorer: string;
  symbol: string;
}

interface TokenConfig {
  symbol: string;
  name: string;
  address: string;
  decimals: number;
  network: string;
}

type NetworksType = typeof NETWORKS;
type NetworkKeys = keyof NetworksType;

const web3Instances = new Map<string, Web3>();

// Blast 网络的备用 RPC 节点
const BLAST_BACKUP_RPCS = [
  'https://blast-rpc.publicnode.com',
  'https://endpoints.omniatech.io/v1/blast/mainnet/public',
  'https://blastl2-mainnet.public.blastapi.io'
];

const createWeb3Instance = async (rpcUrl: string): Promise<Web3 | null> => {
  try {
    const provider = new Web3.providers.HttpProvider(rpcUrl);
    const web3 = new Web3(provider);
    
    // 测试连接
    await web3.eth.getBlockNumber();
    return web3;
  } catch (error) {
    console.error(`RPC连接失败: ${rpcUrl}`, error);
    return null;
  }
};

export const getWeb3Instance = async (networkId: string = 'ETHEREUM'): Promise<Web3> => {
  const upperNetworkId = networkId.toUpperCase() as NetworkKeys;
  
  if (web3Instances.has(upperNetworkId)) {
    return web3Instances.get(upperNetworkId)!;
  }

  const networkConfig = NETWORKS[upperNetworkId];
  if (!networkConfig) {
    throw new Error(`不支持的网络: ${networkId}`);
  }

  // 对 Blast 网络使用特殊处理
  if (upperNetworkId === 'BLAST') {
    for (const rpcUrl of BLAST_BACKUP_RPCS) {
      const web3 = await createWeb3Instance(rpcUrl);
      if (web3) {
        web3Instances.set(upperNetworkId, web3);
        console.log(`Blast网络连接成功，使用RPC: ${rpcUrl}`);
        return web3;
      }
    }
    throw new Error('无法连接到Blast网络，所有RPC节点均失败');
  }

  // 其他网络
  const web3 = await createWeb3Instance(networkConfig.rpcUrl);
  if (!web3) {
    throw new Error(`无法连接到${networkId}网络`);
  }

  web3Instances.set(upperNetworkId, web3);
  return web3;
};

const getNetworkTokens = (networkId: string): TokenConfig[] => {
  const upperNetworkId = networkId.toUpperCase();
  console.log(`正在获取 ${upperNetworkId} 网络的代币列表`);
  
  const networkTokens = Object.values(TOKENS).filter((token): token is TokenConfig => {
    if (!token || typeof token !== 'object' || !('network' in token) || !('symbol' in token)) return false; //if (!token || typeof token !== 'object') return false;
    const tokenNetwork = (token as TokenConfig).network.toUpperCase().trim();
    const isMatch = tokenNetwork === upperNetworkId.trim();
    console.log(`检查代币 ${(token as TokenConfig).symbol} - 网络: ${tokenNetwork}, 目标网络: ${upperNetworkId}, 匹配: ${isMatch}`);
    return isMatch;
  });

  console.log(`找到 ${networkTokens.length} 个 ${upperNetworkId} 网络的代币`);
  networkTokens.forEach(token => {
    console.log(`- ${token.symbol}: ${token.address}`);
  });

  return networkTokens;
};

export const fetchWalletBalances = async (networkId: string = 'ETHEREUM') => {
  try {
    const selectedWallet = store.getState().user.selectedWallet;

    if (!selectedWallet) {
      console.error('未选择钱包');
      return;
    }

    const upperNetworkId = networkId.toUpperCase() as NetworkKeys;
    const networkConfig = NETWORKS[upperNetworkId] as NetworkConfig;
    if (!networkConfig) {
      console.error(`不支持的网络: ${networkId}`);
      return;
    }

    console.log(`开始获取 ${networkId} 网络资产余额`);

    // 根据网络类型选择不同的处理方式
    switch (upperNetworkId) {
      case 'SOLANA':
        await fetchSolanaWalletBalances();
        break;
      case 'BITCOIN':
        await fetchBTCWalletBalances();
        break;
      case 'SUI':
        await fetchSuiWalletBalances();
        break;
      default:
        // EVM兼容网络（Ethereum, Polygon, Arbitrum等）
        await fetchEVMWalletBalances(upperNetworkId, networkConfig);
        break;
    }

    console.log(`${networkId} 网络资产余额获取完成`);
  } catch (error) {
    console.error('获取钱包余额失败:', error);
    throw error;
  }
};

// EVM兼容网络的余额获取
const fetchEVMWalletBalances = async (upperNetworkId: string, networkConfig: NetworkConfig) => {
  const selectedWallet = store.getState().user.selectedWallet;
  if (!selectedWallet) return;

  // 获取 Web3 实例，添加重试机制
  let web3;
  try {
    web3 = await getWeb3Instance(upperNetworkId);
  } catch (error) {
    console.error(`获取Web3实例失败: ${upperNetworkId}`, error);
    return;
  }

  // 获取原生代币余额
  try {
    const nativeBalance = await getTokenBalance(
      web3,
      'native',
      selectedWallet.address,
      18,
      upperNetworkId as any
    );

    console.log(`${upperNetworkId} 原生代币余额:`, nativeBalance);

    // 更新Redux中的原生代币余额
    store.dispatch(updateAsset({
      symbol: networkConfig.symbol,
      name: networkConfig.name,
      balance: nativeBalance,
      network: upperNetworkId,
      contractAddress: 'native',
      decimals: 18
    }));
  } catch (error) {
    console.error(`获取原生代币余额失败: ${upperNetworkId}`, error);
  }

  // 获取ERC20代币余额
  const networkTokens = getNetworkTokens(upperNetworkId);
  console.log(`发现 ${networkTokens.length} 个 ${upperNetworkId} 网络的代币`);
  
  // 准备批量获取余额的请求
  const balanceRequests = networkTokens.map(token => ({
    symbol: token.symbol,
    network: upperNetworkId,
    address: selectedWallet.address
  }));

  try {
    // 批量获取代币余额
    const balances = await getBatchTokenBalances(web3, balanceRequests);

    // 更新Redux中的代币余额
    networkTokens.forEach(token => {
      const balance = balances.get(`${token.symbol}_${upperNetworkId}`) || '0';
      store.dispatch(updateAsset({
        symbol: token.symbol,
        name: token.name,
        balance: balance,
        contractAddress: token.address,
        decimals: token.decimals,
        network: upperNetworkId
      }));
      console.log(`${token.symbol} 余额更新成功:`, balance);
    });
  } catch (error) {
    console.error(`批量获取代币余额失败: ${upperNetworkId}`, error);
  }
};

// 添加余额缓存
const BALANCE_CACHE = new Map<string, { balance: string; timestamp: number }>();
const CACHE_DURATION = 300000; // 5分钟缓存
const BATCH_SIZE = 20; // 增加批处理大小到20个代币
const MAX_RETRIES = 3; // 最大重试次数
const RETRY_DELAY = 1000; // 重试延迟（毫秒）

const getCachedBalance = (key: string) => {
  const cached = BALANCE_CACHE.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.balance;
  }
  return null;
};

const setCachedBalance = (key: string, balance: string) => {
  BALANCE_CACHE.set(key, { balance, timestamp: Date.now() });
};

// 添加重试机制的包装函数
const withRetry = async <T>(
  operation: () => Promise<T>,
  retries = MAX_RETRIES,
  delay = RETRY_DELAY
): Promise<T> => {
  try {
    return await operation();
  } catch (error) {
    if (retries > 0) {
      await new Promise(resolve => setTimeout(resolve, delay));
      return withRetry(operation, retries - 1, delay * 2);
    }
    throw error;
  }
};

// 批量获取代币余额
const batchGetTokenBalances = async (
  web3: Web3,
  tokens: TokenConfig[],
  walletAddress: string,
  networkId: string
): Promise<Map<string, string>> => {
  const balances = new Map<string, string>();
  
  // 将代币分成多个批次
  for (let i = 0; i < tokens.length; i += BATCH_SIZE) {
    const batch = tokens.slice(i, i + BATCH_SIZE);
    
    // 并行处理每个批次，带有重试机制
    const batchPromises = batch.map(async token => {
      const cacheKey = `${token.address}_${walletAddress}_${networkId}`;
      const cachedBalance = getCachedBalance(cacheKey);
      
      if (cachedBalance) {
        balances.set(token.symbol, cachedBalance);
        return;
      }

      try {
        const balance = await withRetry(async () => 
          getTokenBalance(
            web3,
            token.address,
            walletAddress,
            token.decimals,
            networkId as SupportedNetworks
          )
        );

        balances.set(token.symbol, balance);
        setCachedBalance(cacheKey, balance);
      } catch (error) {
        console.error(`获取${token.symbol}余额失败:`, error);
        balances.set(token.symbol, '0');
      }
    });

    await Promise.all(batchPromises);
  }

  return balances;
};

export const fetchAllNetworkAssets = async () => {
  try {
    const selectedWallet = store.getState().user.selectedWallet;

    if (!selectedWallet) {
      console.error('未选择钱包');
      return;
    }

    console.log('开始并行获取所有网络的资产余额');
    
    // 并行获取所有网络的余额，带有重试机制
    const networkPromises = Object.keys(NETWORKS).map(async (networkId) => {
      const cacheKey = `${selectedWallet.address}_${networkId}`;
      const cachedBalance = getCachedBalance(cacheKey);
      
      if (cachedBalance) {
        console.log(`使用缓存的 ${networkId} 网络余额数据`);
        return;
      }

      try {
        // 获取Web3实例，带有重试机制
        const web3 = await withRetry(() => getWeb3Instance(networkId));
        const upperNetworkId = networkId.toUpperCase() as NetworkKeys;
        const networkConfig = NETWORKS[upperNetworkId] as NetworkConfig;

        // 获取原生代币余额，带有重试机制
        const nativeBalance = await withRetry(() => 
          getTokenBalance(
            web3,
            'native',
            selectedWallet.address,
            18,
            upperNetworkId
          )
        );

        // 更新原生代币余额
        store.dispatch(updateAsset({
          symbol: networkConfig.symbol,
          name: networkConfig.name,
          balance: nativeBalance,
          network: upperNetworkId,
          contractAddress: 'native',
          decimals: 18     //2025.01.04
        }));

        // 获取网络代币列表
        const networkTokens = getNetworkTokens(upperNetworkId);
        
        // 批量获取代币余额，带有重试机制
        const tokenBalances = await withRetry(() => 
          batchGetTokenBalances(
            web3,
            networkTokens,
            selectedWallet.address,
            upperNetworkId
          )
        );

        // 更新代币余额
        networkTokens.forEach(token => {
          const balance = tokenBalances.get(token.symbol) || '0';
          store.dispatch(updateAsset({
            symbol: token.symbol,
            name: token.name,
            balance: balance,
            network: upperNetworkId,
            contractAddress: token.address,
            decimals: token.decimals     //2025.01.04
          }));
        });

        console.log(`${networkId} 网络资产余额获取成功`);
      } catch (error) {
        console.error(`获取${networkId}网络余额失败:`, error);
        // 不抛出错误，继续处理其他网络
      }
    });

    // 等待所有网络请求完成
    await Promise.all(networkPromises);
    console.log('所有网络资产余额获取完成');
  } catch (error) {
    console.error('获取所有网络资产余额失败:', error);
    throw error;
  }
};

interface BalanceUpdateOptions {
  intervalMs?: number;
  networkId?: string;
  allNetworks?: boolean;
}

export const startBalanceUpdates = ({ 
  intervalMs = 3000000,
  networkId = 'ETHEREUM',
  allNetworks = false 
}: BalanceUpdateOptions = {}) => {
  console.log(`开始${allNetworks ? '所有' : networkId}网络余额更新，间隔: ${intervalMs}ms`);
  
  const updateBalances = () => {
    if (allNetworks) {
      return fetchAllNetworkAssets();
    }
    return fetchWalletBalances(networkId);
  };
  
  updateBalances(); // 初始获取
  return setInterval(updateBalances, intervalMs);
};

export const isValidAddress = (address: string): boolean => {
  try {
    const web3 = new Web3();
    return web3.utils.isAddress(address);
  } catch (error) {
    console.error('验证地址失败:', error);
    return false;
  }
};