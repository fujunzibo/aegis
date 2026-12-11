import Web3 from 'web3';
import { NETWORKS } from './constants';
import { findNetwork } from '../services/customNetworks';

/** 所有候选 RPC 都无法连接时抛出。余额查询不得改用编造数据。 */
export class RpcConnectionError extends Error {
  readonly networkId: string;

  constructor(networkId: string) {
    super(`所有RPC节点都连接失败: ${networkId}`);
    this.name = 'RpcConnectionError';
    this.networkId = networkId;
  }
}

export const isRpcConnectionError = (error: unknown): error is RpcConnectionError => {
  if (error instanceof RpcConnectionError) return true;
  return error instanceof Error && (
    error.message.includes('所有RPC节点都连接失败') ||
    error.message.includes('无法连接到网络')
  );
};

export function isArchiveTokenRpcError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /archive requests require a personal token|allnodes\.com\/publicnode/i.test(message);
}

// 网络特定的RPC配置（不用 PublicNode：免费节点对 archive 请求会要求 token，发送交易会被误报成回滚）
const NETWORK_RPC_CONFIGS = {
  ETHEREUM: {
    primary: 'https://eth.llamarpc.com',
    fallbacks: [
      'https://rpc.ankr.com/eth',
      'https://cloudflare-eth.com',
      'https://eth.merkle.io',
      'https://eth-mainnet.g.alchemy.com/v2/HQX6e_lRSqPIZpBmcEZgZsOAGNAZZNI5'
    ]
  },
  OPTIMISM: {
    primary: 'https://mainnet.optimism.io',
    fallbacks: [
      'https://rpc.ankr.com/optimism',
      'https://optimism.llamarpc.com',
      'https://opt-mainnet.g.alchemy.com/v2/HQX6e_lRSqPIZpBmcEZgZsOAGNAZZNI5'
    ]
  },
  ARBITRUM: {
    primary: 'https://arb1.arbitrum.io/rpc',
    fallbacks: [
      'https://rpc.ankr.com/arbitrum',
      'https://arbitrum.llamarpc.com',
      'https://arb-mainnet.g.alchemy.com/v2/HQX6e_lRSqPIZpBmcEZgZsOAGNAZZNI5'
    ]
  },
  POLYGON: {
    primary: 'https://polygon-rpc.com',
    fallbacks: [
      'https://rpc.ankr.com/polygon',
      'https://polygon.llamarpc.com',
      'https://polygon-mainnet.g.alchemy.com/v2/HQX6e_lRSqPIZpBmcEZgZsOAGNAZZNI5'
    ]
  },
  BASE: {
    primary: 'https://mainnet.base.org',
    fallbacks: [
      'https://rpc.ankr.com/base',
      'https://base.llamarpc.com'
    ]
  },
  BSC: {
    primary: 'https://bsc-dataseed.binance.org',
    fallbacks: [
      'https://bsc-dataseed1.binance.org',
      'https://bsc-dataseed2.binance.org',
      'https://1rpc.io/bnb',
      'https://binance.llamarpc.com'
    ]
  },
  AVALANCHE: {
    primary: 'https://api.avax.network/ext/bc/C/rpc',
    fallbacks: [
      'https://rpc.ankr.com/avalanche',
      'https://avalanche.drpc.org'
    ]
  },
  CELO: {
    primary: 'https://forno.celo.org',
    fallbacks: [
      'https://1rpc.io/celo',
      'https://rpc.ankr.com/celo'
    ]
  },
  ZKSYNC: {
    primary: 'https://mainnet.era.zksync.io',
    fallbacks: [
      'https://rpc.ankr.com/zksync_era',
      'https://1rpc.io/zksync2-era'
    ]
  },
  WORLD_CHAIN: {
    primary: 'http://localhost:3001/api/rpc/world-chain',
    fallbacks: []
  },
  ZORA: {
    primary: 'https://rpc.zora.energy',
    fallbacks: [
      'https://rpc.zora.energy'
    ]
  },
  BLAST: {
    primary: 'https://rpc.blast.io',
    fallbacks: [
      'https://rpc.blast.io'
    ]
  },
  MANTA: {
    // 通过代理访问，避免 CORS 错误
    primary: 'https://localhost:3001/api/rpc/manta',
    fallbacks: [
      'https://localhost:3001/api/rpc/manta', // 使用代理作为主要和备用
      'https://manta-pacific.drpc.org' // 如果代理失败，尝试直接访问（可能仍有 CORS）
    ]
  },
  ALIENX: {
    // 通过代理访问，避免 CORS 错误
    primary: 'https://localhost:3001/api/rpc/alienx',
    fallbacks: [
      'https://localhost:3001/api/rpc/alienx', // 使用代理作为主要和备用
      import.meta.env.VITE_ALIENX_NETWORK || 'https://rpc.alienxchain.io' // 如果代理失败，尝试直接访问
    ]
  },
  AEGIS: {
    primary: 'https://rpc-testnet.aegscan.com',
    fallbacks: ['https://rpc-testnet.aegscan.com']
  },
  AEGIS_MAINNET: {
    primary: 'https://rpc.aegscan.com',
    fallbacks: ['https://rpc.aegscan.com']
  }
};

// 网络特定的方法支持
const NETWORK_METHOD_SUPPORT = {
  ETHEREUM: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  OPTIMISM: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  ARBITRUM: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  POLYGON: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  BASE: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  BSC: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  AVALANCHE: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  CELO: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  ZKSYNC: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  WORLD_CHAIN: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  ZORA: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  BLAST: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  MANTA: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  ALIENX: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  AEGIS: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
  AEGIS_MAINNET: ['eth_getBalance', 'eth_call', 'eth_sendTransaction']
};

// 创建Web3实例，支持多RPC备选
export const createWeb3InstanceWithFallback = async (network: string): Promise<Web3> => {
  const config = NETWORK_RPC_CONFIGS[network as keyof typeof NETWORK_RPC_CONFIGS];
  const customRpc = config ? '' : findNetwork(network)?.rpcUrl;
  if (!config && !customRpc) {
    throw new Error(`不支持的网络: ${network}`);
  }

  const rpcUrls = config ? [config.primary, ...config.fallbacks] : [customRpc]
    .filter((url, index, list) => Boolean(url) && !/publicnode\.com/i.test(url) && list.indexOf(url) === index)
    .slice(0, 4);

  const tryUrl = async (url: string): Promise<Web3> => {
    const provider = new Web3.providers.HttpProvider(url);
    const web3 = new Web3(provider);
    await Promise.race([
      web3.eth.getChainId(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Connection timeout')), 2500))
    ]);
    return web3;
  };

  let lastError: unknown;
  for (const url of rpcUrls) {
    try {
      return await tryUrl(url);
    } catch (error) {
      lastError = error;
      console.warn(`RPC 不可用 ${network}: ${url}`, error);
    }
  }
  if (isArchiveTokenRpcError(lastError)) {
    throw new Error('当前 RPC 节点需要付费档案接口，已切换失败。请稍后重试发送。');
  }
  throw new Error(`所有RPC节点都连接失败: ${network}。请检查网络连接或稍后重试。`);
};

// 检查方法是否支持
export const isMethodSupported = (network: string, method: string): boolean => {
  const supportedMethods = NETWORK_METHOD_SUPPORT[network as keyof typeof NETWORK_METHOD_SUPPORT];
  if (supportedMethods) return supportedMethods.includes(method);
  const custom = findNetwork(network);
  if (custom?.id.startsWith('CUSTOM_')) {
    return method === 'eth_getBalance' || method === 'eth_call' || method === 'eth_sendTransaction';
  }
  return false;
};

// 获取原生代币余额（带错误处理）
export const getNativeBalance = async (web3: Web3, address: string, network: string): Promise<string> => {
  try {
    // 检查方法是否支持
    if (!isMethodSupported(network, 'eth_getBalance')) {
      console.warn(`网络 ${network} 不支持 eth_getBalance 方法`);
      return '0';
    }
    
    const balance = await web3.eth.getBalance(address);
    return web3.utils.fromWei(balance, 'ether');
  } catch (error) {
    console.error(`获取原生代币余额失败 (${network}):`, error);
    throw new RpcConnectionError(String(network));
  }
};

// 获取代币余额（带错误处理）
export const getTokenBalance = async (
  web3: Web3, 
  tokenAddress: string, 
  walletAddress: string, 
  decimals: number,
  network: keyof typeof NETWORKS
): Promise<string> => {
  try {
    // 检查方法是否支持
    if (!isMethodSupported(network, 'eth_call')) {
      console.warn(`网络 ${network} 不支持 eth_call 方法`);
      return '0';
    }
    
    const contract = new web3.eth.Contract([
      {
        constant: true,
        inputs: [{ name: '_owner', type: 'address' }],
        name: 'balanceOf',
        outputs: [{ name: 'balance', type: 'uint256' }],
        type: 'function'
      }
    ], tokenAddress);
    
    // 添加超时和重试机制
    const balance = await Promise.race([
      contract.methods.balanceOf(walletAddress).call(),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Token balance call timeout')), 3000)
      )
    ]);
    
    const balanceStr = (balance || '0').toString();
    
    // 处理不同精度的代币
    if (decimals === 18) {
      return web3.utils.fromWei(balanceStr, 'ether');
    } else {
      const divisor = Math.pow(10, decimals);
      return (parseFloat(balanceStr) / divisor).toString();
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    
    // 处理特定的错误类型
    if (errorMsg.includes('execution reverted')) {
      console.warn(`代币合约调用失败 (${network}): ${tokenAddress} - 可能是无效合约地址`);
      return '0';
    } else if (errorMsg.includes('timeout')) {
      console.warn(`代币余额查询超时 (${network}): ${tokenAddress}`);
      return '0';
    } else if (errorMsg.includes('CALL_EXCEPTION')) {
      console.warn(`代币合约调用异常 (${network}): ${tokenAddress} - ${errorMsg}`);
      return '0';
    }
    
    console.error(`获取代币余额失败 (${network}):`, error);
    return '0';
  }
};

// 测试RPC连接
export const testRpcConnection = async (network: keyof typeof NETWORKS): Promise<boolean> => {
  try {
    const web3 = await createWeb3InstanceWithFallback(network);
    const chainId = await web3.eth.getChainId();
    console.log(`✅ ${network} 连接测试成功, Chain ID: ${chainId}`);
    return true;
  } catch (error) {
    console.error(`❌ ${network} 连接测试失败:`, error);
    return false;
  }
};

// 健康检查所有RPC节点
export const healthCheckAllRPCs = async (network: keyof typeof NETWORKS): Promise<{
  working: string[];
  failed: string[];
}> => {
  const config = NETWORK_RPC_CONFIGS[network];
  if (!config) {
    return { working: [], failed: [] };
  }

  const rpcUrls = [config.primary, ...config.fallbacks];
  const working: string[] = [];
  const failed: string[] = [];

  for (const rpcUrl of rpcUrls) {
    try {
      const provider = new Web3.providers.HttpProvider(rpcUrl);
      
      const web3 = new Web3(provider);
      await Promise.race([
        web3.eth.getChainId(),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Health check timeout')), 3000)
        )
      ]);
      
      working.push(rpcUrl);
      console.log(`✅ RPC健康检查通过: ${rpcUrl}`);
    } catch (error) {
      failed.push(rpcUrl);
      console.log(`❌ RPC健康检查失败: ${rpcUrl}`);
    }
  }

  return { working, failed };
};

