import Web3 from 'web3';
import store  from '../store';
import { updateAssets } from '../store/slices/userSlice';
import { NETWORKS, TOKENS } from '../utils/constants';
import { getBatchTokenBalances } from './balance';
import { fetchSolanaWalletBalances } from './solanaWalletService';
import { fetchBTCWalletBalances } from './btcWalletService';
import { fetchSuiWalletBalances } from './suiWalletService';
import { createWeb3InstanceWithFallback, getNativeBalance, getTokenBalance as getTokenBalanceRobust, RpcConnectionError, isRpcConnectionError } from '../utils/rpcUtils';
import { inferWalletNetwork, networksCompatibleWithWallet } from '../utils/walletAddress';
import { discoverWalletTokens } from './tokenDiscovery';
import { findNetwork, listActiveNetworkIds, resolveNetworkConfig } from './customNetworks';
import { getImportedTokens } from './importedTokens';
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

export interface BalanceFetchResult {
  rpcUnavailable: boolean;
  failedNetworks: string[];
}

const OK_BALANCE_RESULT: BalanceFetchResult = { rpcUnavailable: false, failedNetworks: [] };

export const resetWeb3Connections = () => {
  web3Instances.clear();
};

export const getWeb3Instance = async (networkId: string = 'ETHEREUM'): Promise<Web3> => {
  const upperNetworkId = networkId.toUpperCase() as NetworkKeys;

  if (web3Instances.has(upperNetworkId)) {
    return web3Instances.get(upperNetworkId)!;
  }

  try {
    const web3 = await createWeb3InstanceWithFallback(upperNetworkId);
    web3Instances.set(upperNetworkId, web3);
    return web3;
  } catch (error) {
    console.error(`获取Web3实例失败: ${upperNetworkId}`, error);
    throw new RpcConnectionError(upperNetworkId);
  }
};

const getNetworkTokens = (networkId: string): TokenConfig[] => {
  const upperNetworkId = networkId.toUpperCase();
  return Object.values(TOKENS).filter((token): token is TokenConfig => {
    if (!token || typeof token !== 'object' || !('network' in token) || !('symbol' in token)) return false;
    return (token as TokenConfig).network.toUpperCase().trim() === upperNetworkId.trim();
  });
};

export const fetchWalletBalances = async (networkId: string = 'ETHEREUM'): Promise<BalanceFetchResult> => {
  try {
    const selectedWallet = store.getState().user.selectedWallet;

    if (!selectedWallet) {
      console.error('未选择钱包');
      return OK_BALANCE_RESULT;
    }

    const upperNetworkId = networkId.toUpperCase();
    const networkConfig = (NETWORKS[upperNetworkId as NetworkKeys] as NetworkConfig | undefined) || resolveNetworkConfig(upperNetworkId);
    if (!networkConfig) {
      console.error(`不支持的网络: ${networkId}`);
      return OK_BALANCE_RESULT;
    }
    const walletKind = inferWalletNetwork(selectedWallet.address);
    const nonEvm = upperNetworkId.startsWith('SOLANA') || upperNetworkId.startsWith('BITCOIN') || upperNetworkId === 'SUI' || upperNetworkId === 'SUI_TESTNET';
    if (walletKind === 'SOLANA' && !upperNetworkId.startsWith('SOLANA')) {
      return OK_BALANCE_RESULT;
    }
    if (walletKind === 'BITCOIN' && !upperNetworkId.startsWith('BITCOIN')) {
      return OK_BALANCE_RESULT;
    }
    if (walletKind === 'SUI' && upperNetworkId !== 'SUI' && upperNetworkId !== 'SUI_TESTNET') {
      return OK_BALANCE_RESULT;
    }
    if (walletKind === 'ETHEREUM' && nonEvm) {
      return OK_BALANCE_RESULT;
    }

    console.log(`开始获取 ${networkId} 网络资产余额`);

    // 根据网络类型选择不同的处理方式
    switch (upperNetworkId) {
      case 'SOLANA':
      case 'SOLANA_DEVNET':
        await fetchSolanaWalletBalances(upperNetworkId);
        break;
      case 'BITCOIN':
      case 'BITCOIN_TESTNET':
        await fetchBTCWalletBalances();
        break;
      case 'SUI':
      case 'SUI_TESTNET':
        await fetchSuiWalletBalances(upperNetworkId);
        break;
      default:
        // EVM兼容网络（Ethereum, Polygon, Arbitrum等）
        await fetchEVMWalletBalances(upperNetworkId, networkConfig);
        break;
    }

    console.log(`${networkId} 网络资产余额获取完成`);
    return OK_BALANCE_RESULT;
  } catch (error) {
    console.error('获取钱包余额失败:', error);
    if (isRpcConnectionError(error)) {
      web3Instances.delete(networkId.toUpperCase());
      return { rpcUnavailable: true, failedNetworks: [networkId.toUpperCase()] };
    }
    return OK_BALANCE_RESULT;
  }
};

// EVM兼容网络的余额获取
const fetchEVMWalletBalances = async (upperNetworkId: string, networkConfig: NetworkConfig) => {
  const selectedWallet = store.getState().user.selectedWallet;
  if (!selectedWallet) return;

  const web3 = await getWeb3Instance(upperNetworkId);
  const networkTokens = getNetworkTokens(upperNetworkId);
  const balanceRequests = networkTokens.map(token => ({
    symbol: token.symbol,
    network: upperNetworkId,
    address: selectedWallet.address
  }));

  const [nativeBalance, balances] = await Promise.all([
    getNativeBalance(web3, selectedWallet.address, upperNetworkId as SupportedNetworks),
    getBatchTokenBalances(web3, balanceRequests).catch((error) => {
      console.error(`批量获取代币余额失败: ${upperNetworkId}`, error);
      return new Map<string, string>();
    })
  ]);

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

  const importedTokens = getImportedTokens(selectedWallet.address, upperNetworkId);
  const seenContracts = new Set(assetsWithBalance.map((asset) => asset.contractAddress.toLowerCase()));
  for (const token of importedTokens) {
    if (seenContracts.has(token.address.toLowerCase())) continue;
    let balance = '0';
    try {
      balance = await getTokenBalanceRobust(web3, token.address, selectedWallet.address, token.decimals, upperNetworkId as SupportedNetworks);
    } catch (error) {
      console.warn(`读取导入代币 ${token.symbol} 余额失败`, error);
    }
    assetsWithBalance.push({
      symbol: token.symbol,
      name: token.name || token.symbol,
      balance,
      contractAddress: token.address,
      decimals: token.decimals
    });
  }

  if (assetsWithBalance.length > 0) {
    const toAsset = (a: typeof assetsWithBalance[number], price = 0) => ({
      symbol: a.symbol,
      name: a.name,
      balance: a.balance,
      price: price > 0 ? price.toString() : '0',
      contractAddress: a.contractAddress,
      decimals: a.decimals,
      network: upperNetworkId,
      walletAddress: selectedWallet.address
    });

    store.dispatch(updateAssets(assetsWithBalance.map((a) => toAsset(a))));

    try {
      const { getBatchTokenPrices } = await import('./price');
      const priceMap = await getBatchTokenPrices(
        assetsWithBalance.map(a => ({ symbol: a.symbol, network: upperNetworkId }))
      );
      store.dispatch(updateAssets(assetsWithBalance.map((a) => (
        toAsset(a, priceMap.get(`${a.symbol}_${upperNetworkId}`) || 0)
      ))));
    } catch (error) {
      console.warn('批量获取价格失败，使用默认价格', error);
    }
  }

  try {
    const discovered = await discoverWalletTokens(upperNetworkId, selectedWallet.address);
    const knownAddresses = new Set(
      networkTokens
        .map(token => token.address.toLowerCase())
        .filter(address => address && address !== 'native')
    );
    const extras = (await Promise.all(discovered
      .filter(token => !knownAddresses.has(token.address.toLowerCase()))
      .map(async token => {
        let balance = token.balance;
        try {
          const onChain = await getTokenBalanceRobust(
            web3,
            token.address,
            selectedWallet.address,
            token.decimals,
            upperNetworkId as SupportedNetworks
          );
          if (parseFloat(onChain) > 0) balance = onChain;
        } catch (error) {
          console.warn(`链上读取 ${token.symbol} 余额失败，使用索引余额`, error);
        }
        return {
          symbol: token.symbol,
          name: token.name,
          balance,
          contractAddress: token.address,
          decimals: token.decimals,
          price: token.price,
          icon: token.icon
        };
      })))
      .filter(token => parseFloat(token.balance) > 0);
    if (extras.length > 0) {
      store.dispatch(updateAssets(extras.map(asset => ({
        symbol: asset.symbol,
        name: asset.name,
        balance: asset.balance,
        price: asset.price || '0',
        contractAddress: asset.contractAddress,
        decimals: asset.decimals,
        network: upperNetworkId,
        walletAddress: selectedWallet.address,
        icon: asset.icon
      }))));
    }
  } catch (error) {
    console.warn(`发现 ${upperNetworkId} 链上代币失败`, error);
  }
};

// 添加余额缓存
const BALANCE_CACHE = new Map<string, { balance: string; timestamp: number }>();
const CACHE_DURATION = 30000; // 30秒缓存（原为5分钟，太长会导致余额不更新）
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

export const fetchAllNetworkAssets = async (): Promise<BalanceFetchResult> => {
  try {
    const selectedWallet = store.getState().user.selectedWallet;

    if (!selectedWallet) {
      console.error('未选择钱包');
      return OK_BALANCE_RESULT;
    }

    console.log('并行获取所有网络的资产余额');

    const compatible = networksCompatibleWithWallet(selectedWallet.address);
    const knownIds = [...new Set([...Object.keys(NETWORKS), ...listActiveNetworkIds()])];
    const networkIds = (compatible
      ? knownIds.filter((id) => compatible.includes(id))
      : knownIds
    ).filter((id) => findNetwork(id)?.environment !== 'testnet');
    const failedNetworks: string[] = [];
    
    // 所有网络并行获取（使用 Promise.allSettled 避免单网络失败影响其他）
    const results = await Promise.allSettled(
      networkIds.map(async (networkId) => {
        const cacheKey = `${selectedWallet.address}_${networkId}`;
        const cachedBalance = getCachedBalance(cacheKey);
        
        if (cachedBalance) {
          console.log(`使用缓存的 ${networkId} 网络余额数据`);
          return;
        }

        try {
          const upperNetworkId = networkId.toUpperCase();
          const networkConfig = (NETWORKS[upperNetworkId as NetworkKeys] as NetworkConfig | undefined) || resolveNetworkConfig(upperNetworkId);
          if (!networkConfig) return;

          switch (upperNetworkId) {
            case 'SOLANA':
            case 'SOLANA_DEVNET':
              await fetchSolanaWalletBalances(upperNetworkId);
              break;
            case 'BITCOIN':
            case 'BITCOIN_TESTNET':
              await fetchBTCWalletBalances();
              break;
            case 'SUI':
            case 'SUI_TESTNET':
              await fetchSuiWalletBalances(upperNetworkId);
              break;
            default:
              await fetchEVMWalletBalances(upperNetworkId, networkConfig);
              break;
          }

          console.log(`${networkId} 网络资产余额获取成功`);
        } catch (error) {
          console.error(`获取${networkId}网络余额失败:`, error);
          web3Instances.delete(networkId.toUpperCase());
          failedNetworks.push(networkId);
        }
      })
    );

    const succeeded = results.filter(r => r.status === 'fulfilled').length;
    console.log(`✅ 所有网络资产余额获取完成: ${succeeded}/${networkIds.length} 个网络成功`);
    return {
      rpcUnavailable: networkIds.length > 0 && failedNetworks.length === networkIds.length,
      failedNetworks
    };
  } catch (error) {
    console.error('获取所有网络资产余额失败:', error);
    if (isRpcConnectionError(error)) {
      return { rpcUnavailable: true, failedNetworks: [] };
    }
    return OK_BALANCE_RESULT;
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

    const upperNetworkId = (networkId || '').toUpperCase();
    const networkConfig = (NETWORKS as any)[upperNetworkId] || resolveNetworkConfig(upperNetworkId);
    if (!networkConfig) {
      console.warn(`不支持的网络: ${upperNetworkId}`);
      return;
    }

    switch (upperNetworkId) {
      case 'SOLANA':
      case 'SOLANA_DEVNET':
        await fetchSolanaWalletBalances(upperNetworkId);
        break;
      case 'BITCOIN':
      case 'BITCOIN_TESTNET':
        await fetchBTCWalletBalances();
        break;
      case 'SUI':
      case 'SUI_TESTNET':
        await fetchSuiWalletBalances(upperNetworkId);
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
  immediate?: boolean;
  onResult?: (result: BalanceFetchResult) => void;
}

export const startBalanceUpdates = ({ 
  intervalMs = 3000000,
  networkId = 'ETHEREUM',
  allNetworks = false,
  immediate = true,
  onResult
}: BalanceUpdateOptions = {}) => {
  console.log(`开始${allNetworks ? '所有' : networkId}网络余额更新，间隔: ${intervalMs}ms`);
  
  const updateBalances = async () => {
    const result = allNetworks
      ? await fetchAllNetworkAssets()
      : await fetchWalletBalances(networkId);
    onResult?.(result);
    return result;
  };
  
  if (immediate) {
    updateBalances();
  }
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