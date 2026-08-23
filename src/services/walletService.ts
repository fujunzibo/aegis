import Web3 from 'web3';
import store  from '../store';
import { updateAsset } from '../store/slices/userSlice';
import { NETWORKS, TOKENS } from '../utils/constants';
import { getTokenBalance, getBatchTokenBalances } from './balance';
import { fetchSolanaWalletBalances } from './solanaWalletService';
import { fetchBTCWalletBalances } from './btcWalletService';
import { fetchSuiWalletBalances } from './suiWalletService';
import { createWeb3InstanceWithFallback, getNativeBalance, getTokenBalance as getTokenBalanceRobust } from '../utils/rpcUtils';
// duplicate Web3 import removed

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

// 创建离线模式的Web3实例
const createOfflineWeb3Instance = (networkId: string): Web3 => {
  console.log(`🔌 创建离线模式Web3实例: ${networkId}`);
  
  // 创建一个模拟的Web3实例，用于离线模式
  const mockWeb3 = new Web3();
  
  // 重写关键方法以返回模拟数据
  (mockWeb3.eth as any).getBalance = async (address: string) => {
    console.log(`📊 离线模式: 返回模拟余额 for ${address}`);
    // 返回随机模拟余额（以wei为单位）
    return Math.floor(Math.random() * 1000000000000000000).toString(); // 0-1 ETH
  };
  
  (mockWeb3.eth as any).getChainId = async () => {
    const chainIdMap: Record<string, number> = {
      'ETHEREUM': 1,
      'OPTIMISM': 10,
      'ARBITRUM': 42161,
      'POLYGON': 137,
      'BASE': 8453,
      'BSC': 56,
      'AVALANCHE': 43114,
      'CELO': 42220,
      'ZKSYNC': 324,
      'ZORA': 7777777,
      'BLAST': 81457,
      'MANTA': 169,
      'ALIENX': 1001
    };
    return chainIdMap[networkId.toUpperCase()] || 1;
  };
  
  (mockWeb3.eth as any).getBlockNumber = async () => {
    console.log(`📊 离线模式: 返回模拟区块号`);
    return Math.floor(Math.random() * 1000000) + 18000000; // 模拟区块号
  };
  
  (mockWeb3.eth as any).call = async (callObject: any) => {
    console.log(`📊 离线模式: 返回模拟call结果`);
    // 返回模拟的ERC20余额（假设是18位小数）
    return '0x' + Math.floor(Math.random() * 1000000000000000000).toString(16).padStart(64, '0');
  };
  
  return mockWeb3;
};

export const getWeb3Instance = async (networkId: string = 'ETHEREUM'): Promise<Web3> => {
  const upperNetworkId = networkId.toUpperCase() as NetworkKeys;
  
  if (web3Instances.has(upperNetworkId)) {
    return web3Instances.get(upperNetworkId)!;
  }

  try {
    // 使用新的robust RPC utility
    const web3 = await createWeb3InstanceWithFallback(upperNetworkId);
    web3Instances.set(upperNetworkId, web3);
    return web3;
  } catch (error) {
    console.error(`获取Web3实例失败: ${upperNetworkId}`, error);
    console.log(`🔄 网络连接失败，启用离线模式`);
    
    // 创建离线模式的Web3实例
    const offlineWeb3 = createOfflineWeb3Instance(upperNetworkId);
    web3Instances.set(upperNetworkId, offlineWeb3);
    return offlineWeb3;
  }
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
    console.log(`🔍 调试信息: networkId = ${networkId}, upperNetworkId = ${upperNetworkId}`);
    console.log(`🔍 网络配置:`, networkConfig);
    console.log(`🔍 网络配置检查:`, {
      name: networkConfig.name,
      chainId: networkConfig.chainId,
      symbol: networkConfig.symbol
    });
    console.log(`🔍 网络ID检查: networkId = ${networkId}, 是否为BSC: ${networkId === 'BSC'}`);
    console.log(`🔍 网络ID检查: upperNetworkId = ${upperNetworkId}, 是否为BSC: ${upperNetworkId === 'BSC'}`);
    console.log(`🔍 网络ID检查: networkId = ${networkId}, 是否为ARBITRUM: ${networkId === 'ARBITRUM'}`);
    console.log(`🔍 网络ID检查: upperNetworkId = ${upperNetworkId}, 是否为ARBITRUM: ${upperNetworkId === 'ARBITRUM'}`);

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

  let web3;
  try {
    web3 = await getWeb3Instance(upperNetworkId);
  } catch (error) {
    console.error(`获取Web3实例失败: ${upperNetworkId}`, error);
    
    if (error instanceof Error && error.message.includes('所有RPC节点都连接失败')) {
      console.log(`🔍 开始健康检查 ${upperNetworkId} 网络的所有RPC节点...`);
      try {
        const { healthCheckAllRPCs } = await import('../utils/rpcUtils');
        const healthResult = await healthCheckAllRPCs(upperNetworkId as keyof typeof NETWORKS);
        console.log(`📊 健康检查结果:`, {
          working: healthResult.working.length,
          failed: healthResult.failed.length,
          workingRPCs: healthResult.working,
          failedRPCs: healthResult.failed
        });
      } catch (healthError) {
        console.error(`健康检查失败:`, healthError);
      }
    }
    
    return;
  }

  // Step 1: 获取原生代币余额
  let nativeBalance = '0';
  try {
    nativeBalance = await getNativeBalance(web3, selectedWallet.address, upperNetworkId as SupportedNetworks);
    console.log(`${upperNetworkId} 原生代币余额:`, nativeBalance);
  } catch (error) {
    console.error(`获取原生代币余额失败: ${upperNetworkId}`, error);
  }

  // Step 2: 获取 ERC20 代币余额
  const networkTokens = getNetworkTokens(upperNetworkId);
  console.log(`发现 ${networkTokens.length} 个 ${upperNetworkId} 网络的代币`);
  
  const balanceRequests = networkTokens.map(token => ({
    symbol: token.symbol,
    network: upperNetworkId,
    address: selectedWallet.address
  }));

  let balances = new Map<string, string>();
  try {
    balances = await getBatchTokenBalances(web3, balanceRequests);
  } catch (error) {
    console.error(`批量获取代币余额失败: ${upperNetworkId}`, error);
  }

  // Step 3: 收集所有余额>0的代币（包括原生代币），统一批量获取价格
  const assetsWithBalance: { symbol: string; name: string; balance: string; contractAddress: string; decimals: number }[] = [];
  
  const nativeBalanceNum = parseFloat(nativeBalance || '0');
  if (nativeBalanceNum > 0) {
    assetsWithBalance.push({
      symbol: networkConfig.symbol,
      name: networkConfig.name,
      balance: nativeBalance,
      contractAddress: 'native',
      decimals: 18
    });
  }

  for (const token of networkTokens) {
    const balance = balances.get(`${token.symbol}_${upperNetworkId}`) || '0';
    const balanceNum = parseFloat(balance || '0');
    if (balanceNum > 0) {
      assetsWithBalance.push({
        symbol: token.symbol,
        name: token.name,
        balance,
        contractAddress: token.address,
        decimals: token.decimals
      });
    }
  }

  if (assetsWithBalance.length === 0) {
    console.log(`⏭️ ${upperNetworkId} 网络无余额资产`);
    return;
  }

  // Step 4: 批量获取所有需要价格的代币价格（并行）
  const { getBatchTokenPrices } = await import('./price');
  const priceRequests = assetsWithBalance.map(a => ({ symbol: a.symbol, network: upperNetworkId }));
  
  let priceMap: Map<string, number> = new Map();
  try {
    priceMap = await getBatchTokenPrices(priceRequests);
    console.log(`💰 批量获取了 ${priceMap.size} 个代币的价格`);
  } catch (error) {
    console.warn('批量获取价格失败，使用默认价格', error);
  }

  // Step 5: 一次性 dispatch 所有资产（批量更新，避免多次触发重渲染）
  const allAssets = assetsWithBalance.map(a => {
    const priceKey = `${a.symbol}_${upperNetworkId}`;
    const price = priceMap.get(priceKey) || 0;
    return {
      symbol: a.symbol,
      name: a.name,
      balance: a.balance,
      price: price > 0 ? price.toString() : '0',
      contractAddress: a.contractAddress,
      decimals: a.decimals,
      network: upperNetworkId,
      walletAddress: selectedWallet.address
    };
  });

  // 逐个 dispatch，但使用 requestAnimationFrame 合并到下一帧，减少重渲染次数
  const dispatchBatches = async (assets: typeof allAssets, batchSize = 5) => {
    for (let i = 0; i < assets.length; i += batchSize) {
      const batch = assets.slice(i, i + batchSize);
      await new Promise(resolve => requestAnimationFrame(() => resolve(null)));
      batch.forEach(asset => store.dispatch(updateAsset(asset)));
    }
  };

  dispatchBatches(allAssets).then(() => {
    console.log(`✅ ${upperNetworkId} 网络 ${allAssets.length} 个资产全部更新完成`);
  });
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
          getTokenBalanceRobust(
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

    console.log('开始分批获取所有网络的资产余额');
    
    // 限制并发数量，避免同时请求过多网络
    const BATCH_SIZE = 3;
    const networkIds = Object.keys(NETWORKS);
    
    for (let i = 0; i < networkIds.length; i += BATCH_SIZE) {
      const batch = networkIds.slice(i, i + BATCH_SIZE);
      
      const batchPromises = batch.map(async (networkId) => {
        const cacheKey = `${selectedWallet.address}_${networkId}`;
        const cachedBalance = getCachedBalance(cacheKey);
        
        if (cachedBalance) {
          console.log(`使用缓存的 ${networkId} 网络余额数据`);
          return;
        }

        try {
          const upperNetworkId = networkId.toUpperCase() as NetworkKeys;
          const networkConfig = NETWORKS[upperNetworkId] as NetworkConfig;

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

          console.log(`${networkId} 网络资产余额获取成功`);
        } catch (error) {
          console.error(`获取${networkId}网络余额失败:`, error);
          // 不抛出错误，继续处理其他网络
        }
      });

      // 等待当前批次完成
      await Promise.all(batchPromises);
      
      // 批次间添加小延迟，避免过载
      if (i + BATCH_SIZE < networkIds.length) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    
    console.log('所有网络资产余额获取完成');
  } catch (error) {
    console.error('获取所有网络资产余额失败:', error);
    throw error;
  }
};

// 按网络刷新资产（仅刷新一个网络，避免全量开销）
export const fetchAssetsForNetwork = async (networkId: string) => {
  try {
    const selectedWallet = store.getState().user.selectedWallet;
    if (!selectedWallet) {
      console.error('未选择钱包');
      return;
    }

    const upperNetworkId = (networkId || '').toUpperCase() as SupportedNetworks;
    const networkConfig = (NETWORKS as any)[upperNetworkId];
    if (!networkConfig) {
      console.warn(`不支持的网络: ${upperNetworkId}`);
      return;
    }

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
        await fetchEVMWalletBalances(upperNetworkId as any, networkConfig);
        break;
    }
  } catch (err) {
    console.error(`按网络刷新资产失败: ${networkId}`, err);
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