import Web3 from 'web3';
import { AbiItem } from 'web3-utils';
import BN from 'bn.js';
import { TOKENS, NETWORKS } from '../utils/constants';

interface BalanceCacheEntry {
  balance: string;
  timestamp: number;
  history: string[];  // 用于余额平滑
}

interface TokenBalanceRequest {
  symbol: string;
  network: string;
  address: string;
}

type SupportedNetworks = keyof typeof NETWORKS;

const BALANCE_CACHE = new Map<string, BalanceCacheEntry>();
const CACHE_DURATION = 30000; // 30秒缓存
const BALANCE_HISTORY_LENGTH = 3; // 保留最近3个余额点
const BALANCE_CHANGE_THRESHOLD = 0.05; // 5%余额变化阈值

const ERC20_ABI: AbiItem[] = [
  {
    constant: true,
    inputs: [{ name: '_owner', type: 'address' }],
    name: 'balanceOf',
    outputs: [{ name: 'balance', type: 'uint256' }],
    type: 'function'
  }
];

/**
 * 计算余额的中位数
 */
const getMedianBalance = (balances: string[]): string => {
  if (balances.length === 0) return '0';
  const sortedBalances = [...balances]
    .map(b => parseFloat(b))
    .sort((a, b) => a - b);
  const mid = Math.floor(sortedBalances.length / 2);
  const medianBalance = sortedBalances.length % 2 === 0
    ? (sortedBalances[mid - 1] + sortedBalances[mid]) / 2
    : sortedBalances[mid];
  return medianBalance.toString();
};

/**
 * 平滑余额
 */
const smoothBalance = (newBalance: string, history: string[]): string => {
  if (history.length === 0) return newBalance;
  const balances = [...history, newBalance];
  return getMedianBalance(balances);
};

/**
 * 检查余额变化是否超过阈值
 */
const isBalanceChangeSignificant = (oldBalance: string, newBalance: string): boolean => {
  if (!oldBalance) return true;
  const oldValue = parseFloat(oldBalance);
  const newValue = parseFloat(newBalance);
  if (oldValue === 0) return newValue !== 0;
  const change = Math.abs(newValue - oldValue) / oldValue;
  return change >= BALANCE_CHANGE_THRESHOLD;
};

/**
 * 格式化代币余额
 */
const formatTokenBalance = (rawBalance: string, decimals: number): string => {
  try {
    if (!rawBalance || rawBalance === '0') return '0';

    const balance = new BN(rawBalance);
    const divisor = new BN(10).pow(new BN(decimals));
    const integerPart = balance.div(divisor);
    const fractionalPart = balance.mod(divisor).toString().padStart(decimals, '0');

    const trimmedFractional = fractionalPart.replace(/0+$/, '');
    
    return trimmedFractional ? 
      `${integerPart.toString()}.${trimmedFractional}` :
      integerPart.toString();
  } catch (error) {
    console.error('格式化余额失败:', error);
    return '0';
  }
};

/**
 * 获取代币余额
 */
export const getTokenBalance = async (
  web3: Web3,
  tokenAddress: string,
  walletAddress: string,
  decimals: number,
  network: SupportedNetworks
): Promise<string> => {
  try {
    const cacheKey = `${tokenAddress}_${walletAddress}_${network}`;
    const cachedBalance = BALANCE_CACHE.get(cacheKey);
    
    if (cachedBalance && Date.now() - cachedBalance.timestamp < CACHE_DURATION) {
      return cachedBalance.balance;
    }

    let newBalance: string;
    if (tokenAddress.toLowerCase() === 'native') {
      const balanceWei = await web3.eth.getBalance(walletAddress);
      newBalance = web3.utils.fromWei(balanceWei, 'ether');
    } else {
      if (!web3.utils.isAddress(tokenAddress) || !web3.utils.isAddress(walletAddress)) {
        console.error('无效的地址');
        return '0';
      }

      // 跳过已知的系统地址和无效地址
      const systemAddresses = [
        // 零地址系列
        '0x0000000000000000000000000000000000000000', // Zero address
        '0x0000000000000000000000000000000000000001', // Address 1
        '0x0000000000000000000000000000000000000002', // Address 2
        '0x0000000000000000000000000000000000000003', // Address 3
        '0x0000000000000000000000000000000000000004', // Address 4
        '0x0000000000000000000000000000000000000005', // Address 5
        '0x0000000000000000000000000000000000000006', // Address 6
        '0x0000000000000000000000000000000000000007', // Address 7
        '0x0000000000000000000000000000000000000008', // Address 8
        '0x0000000000000000000000000000000000000009', // Address 9
        '0x000000000000000000000000000000000000000a', // Address 10
        '0x000000000000000000000000000000000000000b', // Address 11
        '0x000000000000000000000000000000000000000c', // Address 12
        '0x000000000000000000000000000000000000000d', // Address 13
        '0x000000000000000000000000000000000000000e', // Address 14
        '0x000000000000000000000000000000000000000f', // Address 15
        '0x000000000000000000000000000000000000dead', // Dead address
        
        // 0x42 系列地址（Optimism/Manta 系统地址）
        '0x4200000000000000000000000000000000000001', // System address 1
        '0x4200000000000000000000000000000000000002', // System address 2
        '0x4200000000000000000000000000000000000003', // System address 3
        '0x4200000000000000000000000000000000000004', // System address 4
        '0x4200000000000000000000000000000000000005', // System address 5
        '0x4200000000000000000000000000000000000006', // WETH on Optimism/Manta
        '0x4200000000000000000000000000000000000007', // System address 7
        '0x4200000000000000000000000000000000000008', // System address 8
        '0x4200000000000000000000000000000000000009', // System address 9
        '0x420000000000000000000000000000000000000a', // System address 10
        '0x420000000000000000000000000000000000000b', // System address 11
        '0x420000000000000000000000000000000000000c', // System address 12
        '0x420000000000000000000000000000000000000d', // System address 13
        '0x420000000000000000000000000000000000000e', // System address 14
        '0x420000000000000000000000000000000000000f', // System address 15
        '0x4200000000000000000000000000000000000010', // System address 16
        '0x4200000000000000000000000000000000000011', // System address 17
        '0x4200000000000000000000000000000000000012', // System address 18
        '0x4200000000000000000000000000000000000013', // System address 19
        '0x4200000000000000000000000000000000000014', // System address 20
        '0x4200000000000000000000000000000000000015', // System address 21
        '0x4200000000000000000000000000000000000016', // System address 22
        '0x4200000000000000000000000000000000000017', // System address 23
        '0x4200000000000000000000000000000000000018', // System address 24
        '0x4200000000000000000000000000000000000019', // System address 25
        '0x420000000000000000000000000000000000001a', // System address 26
        '0x420000000000000000000000000000000000001b', // System address 27
        '0x420000000000000000000000000000000000001c', // System address 28
        '0x420000000000000000000000000000000000001d', // System address 29
        '0x420000000000000000000000000000000000001e', // System address 30
        '0x420000000000000000000000000000000000001f', // System address 31
        '0x4200000000000000000000000000000000000020', // System address 32
        '0x4200000000000000000000000000000000000021', // System address 33
        '0x4200000000000000000000000000000000000022', // System address 34 (Proxy: implementation not initialized)
        '0x4200000000000000000000000000000000000023', // System address 35 (Proxy: implementation not initialized)
        
        // 0x43 系列地址（系统地址）
        '0x4300000000000000000000000000000000000000', // System address
        '0x4300000000000000000000000000000000000001', // System address 1
        '0x4300000000000000000000000000000000000002', // System address 2
        '0x4300000000000000000000000000000000000003', // System address 3
        '0x4300000000000000000000000000000000000004', // System address 4
        '0x4300000000000000000000000000000000000005', // System address 5
        '0x4300000000000000000000000000000000000006', // System address 6
        '0x4300000000000000000000000000000000000007', // System address 7
        '0x4300000000000000000000000000000000000008', // System address 8
        '0x4300000000000000000000000000000000000009', // System address 9
        '0x430000000000000000000000000000000000000a', // System address 10
        '0x430000000000000000000000000000000000000b', // System address 11
        '0x430000000000000000000000000000000000000c', // System address 12
        '0x430000000000000000000000000000000000000d', // System address 13
        '0x430000000000000000000000000000000000000e', // System address 14
        '0x430000000000000000000000000000000000000f'  // System address 15
      ];
      
      if (systemAddresses.includes(tokenAddress.toLowerCase())) {
        console.log(`跳过系统地址 ${tokenAddress} 的余额查询`);
        return '0';
      }

      const contract = new web3.eth.Contract(ERC20_ABI, tokenAddress);
      
      try {
        const rawBalance = await contract.methods.balanceOf(walletAddress).call();
        console.log(`代币 ${tokenAddress} 余额: ${rawBalance}`);
        if (!rawBalance) {
          console.log(`代币 ${tokenAddress} 余额为空`);
          return '0';
        }

        newBalance = formatTokenBalance(rawBalance.toString(), decimals);
      } catch (contractError: any) {
        // 处理智能合约执行错误
        if (contractError.message?.includes('execution reverted')) {
          console.log(`代币 ${tokenAddress} 合约执行失败，可能是系统地址或未初始化的代理合约`);
          return '0';
        }
        if (contractError.message?.includes('Proxy: implementation not initialized')) {
          console.log(`代币 ${tokenAddress} 代理合约未初始化`);
          return '0';
        }
        if (contractError.message?.includes('Out of Gas')) {
          console.log(`代币 ${tokenAddress} 查询超出 Gas 限制`);
          return '0';
        }
        // 重新抛出其他错误
        throw contractError;
      }
    }

    if (newBalance !== '0') {
      const balanceHistory = cachedBalance?.history || [];
      const smoothedBalance = smoothBalance(newBalance, balanceHistory);

      if (!cachedBalance || isBalanceChangeSignificant(cachedBalance.balance, smoothedBalance)) {
        const newHistory = [...(balanceHistory.slice(-BALANCE_HISTORY_LENGTH + 1)), smoothedBalance];
        BALANCE_CACHE.set(cacheKey, {
          balance: smoothedBalance,
          timestamp: Date.now(),
          history: newHistory
        });
        return smoothedBalance;
      }

      return cachedBalance.balance;
    }

    return cachedBalance?.balance || '0';
  } catch (error) {
    console.error(`获取代币余额失败 ${tokenAddress}:`, error);
    const cachedBalance = BALANCE_CACHE.get(`${tokenAddress}_${walletAddress}_${network}`);
    
    // 如果有缓存余额，返回缓存值而不是 0
    if (cachedBalance && cachedBalance.balance !== '0') {
      console.log(`使用缓存的余额 ${tokenAddress}: ${cachedBalance.balance}`);
      return cachedBalance.balance;
    }
    
    // 如果没有缓存或缓存为 0，返回 0
    return '0';
  }
};

/**
 * 批量获取代币余额
 */
export const getBatchTokenBalances = async (
  web3: Web3,
  tokens: TokenBalanceRequest[]
): Promise<Map<string, string>> => {
  const balances = new Map<string, string>();
  
  const balancePromises = tokens.map(async ({ symbol, network, address }) => {
    
      const tokenConfig = Object.values(TOKENS).find(
        t => t.symbol === symbol && t.network === network
      );

      if (!tokenConfig) {
        console.error(`找不到代币配置: ${symbol} on ${network}`);
        return;
      }
      try {
      const balance = await getTokenBalance(
        web3,
        tokenConfig.address,
        address,
        tokenConfig.decimals,
        network as SupportedNetworks
      );

      balances.set(`${symbol}_${network}`, balance);
      console.log(`${symbol} 余额: ${balance}`);
      
    } catch (error) {
      console.error(`获取${symbol}余额失败:`, error);
      const cacheKey = `${tokenConfig?.address}_${address}_${network}`;
      const cachedBalance = BALANCE_CACHE.get(cacheKey);
      
      // 如果有缓存余额且不为 0，使用缓存值
      if (cachedBalance && cachedBalance.balance !== '0') {
        console.log(`使用缓存的${symbol}余额: ${cachedBalance.balance}`);
        balances.set(`${symbol}_${network}`, cachedBalance.balance);
      } else {
        // 否则返回 0
        balances.set(`${symbol}_${network}`, '0');
      }
    }
  });

  await Promise.all(balancePromises);
  return balances;
};

/**
 * 清除余额缓存
 */
export const clearBalanceCache = (): void => {
  BALANCE_CACHE.clear();
};