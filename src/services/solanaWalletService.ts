import { Connection, PublicKey, Keypair, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { getAssociatedTokenAddress, getAccount } from '@solana/spl-token';
import bs58 from 'bs58';
import store  from '../store';
import { updateAsset } from '../store/slices/userSlice';
import { NETWORKS, TOKENS } from '../utils/constants';
import { RpcConnectionError } from '../utils/rpcUtils';

// Solana连接实例缓存
const connectionCache = new Map<string, Connection>();

// 获取Solana连接实例
export const getSolanaConnection = (networkId: string = 'SOLANA'): Connection => {
  if (connectionCache.has(networkId)) {
    return connectionCache.get(networkId)!;
  }

  const networkConfig = NETWORKS[networkId as keyof typeof NETWORKS];
  if (!networkConfig) {
    throw new Error(`不支持的网络: ${networkId}`);
  }

  const connection = new Connection(networkConfig.rpcUrl, 'confirmed');
  connectionCache.set(networkId, connection);
  return connection;
};

// 创建Solana钱包
export const createSolanaWallet = (): { publicKey: string; privateKey: string } => {
  const keypair = Keypair.generate();
  const publicKey = keypair.publicKey.toString();
  const privateKey = Buffer.from(keypair.secretKey).toString('hex');
  
  return {
    publicKey,
    privateKey
  };
};

const bytesToKeypair = (bytes: Uint8Array): { publicKey: string; privateKey: string } => {
  let keypair: Keypair;
  if (bytes.length === 64) {
    keypair = Keypair.fromSecretKey(bytes);
  } else if (bytes.length === 32) {
    keypair = Keypair.fromSeed(bytes);
  } else {
    throw new Error(`Solana私钥长度无效: ${bytes.length} 字节，需要 32 或 64 字节`);
  }
  return {
    publicKey: keypair.publicKey.toString(),
    privateKey: Buffer.from(keypair.secretKey).toString('hex'),
  };
};

const parseHexBytes = (hex: string): Uint8Array => {
  const buf = new Uint8Array(hex.length / 2);
  for (let i = 0; i < buf.length; i++) {
    buf[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return buf;
};

const parseJsonByteArray = (raw: string): Uint8Array | null => {
  const compact = raw.replace(/\s+/g, '');
  if (!compact.startsWith('[') || !compact.endsWith(']')) return null;
  try {
    const parsed = JSON.parse(compact);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    if (!parsed.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) return null;
    return Uint8Array.from(parsed);
  } catch {
    return null;
  }
};

// 从私钥导入Solana钱包（hex / base58 / JSON 字节数组；32 字节种子或 64 字节 secretKey）
export const importSolanaWalletFromPrivateKey = (privateKey: string): { publicKey: string; privateKey: string } => {
  const raw = (privateKey || '').trim();
  if (!raw) throw new Error('无效的Solana私钥');

  const jsonBytes = parseJsonByteArray(raw);
  if (jsonBytes) {
    try {
      return bytesToKeypair(jsonBytes);
    } catch (e) {
      console.error('Solana JSON 私钥解析失败:', e);
    }
  }

  const trimmed = raw.replace(/^0x/i, '');

  if (/^[0-9a-fA-F]+$/.test(trimmed) && (trimmed.length === 64 || trimmed.length === 128)) {
    try {
      return bytesToKeypair(parseHexBytes(trimmed));
    } catch (e) {
      console.error('Solana hex 解析失败:', e);
    }
  }

  try {
    return bytesToKeypair(bs58.decode(trimmed));
  } catch (e) {
    console.error('导入Solana钱包失败:', e);
    throw new Error('无效的Solana私钥。请选择 Solana 网络，并粘贴 Phantom/Solflare 的 base58 私钥、64/128 位 hex，或 JSON 字节数组');
  }
};

// 获取SOL余额
export const getSolanaBalance = async (address: string): Promise<string> => {
  try {
    // 基本地址校验，避免 Non-base58 character 异常
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
      console.warn('无效的 Solana 地址，跳过查询:', address);
      return '0';
    }
    const connection = getSolanaConnection();
    const publicKey = new PublicKey(address);
    const balance = await connection.getBalance(publicKey);
    return (balance / LAMPORTS_PER_SOL).toString();
  } catch (error) {
    console.error('获取SOL余额失败:', error);
    throw new RpcConnectionError('SOLANA');
  }
};

// 获取SPL代币余额
export const getSplTokenBalance = async (
  walletAddress: string,
  tokenAddress: string,
  decimals: number
): Promise<string> => {
  try {
    const connection = getSolanaConnection();
    const walletPublicKey = new PublicKey(walletAddress);
    const tokenPublicKey = new PublicKey(tokenAddress);
    
    // 获取关联代币账户地址
    const tokenAccount = await getAssociatedTokenAddress(
      tokenPublicKey,
      walletPublicKey
    );
    
    try {
      // 获取代币账户信息
      const accountInfo = await getAccount(connection, tokenAccount);
      const balance = Number(accountInfo.amount) / Math.pow(10, decimals);
      return balance.toString();
    } catch {
      // 如果代币账户不存在，返回0
      return '0';
    }
  } catch (error) {
    console.error('获取SPL代币余额失败:', error);
    return '0';
  }
};

// 获取Solana钱包所有资产余额
export const fetchSolanaWalletBalances = async () => {
  try {
    const selectedWallet = store.getState().user.selectedWallet;

    if (!selectedWallet) {
      console.error('未选择钱包');
      return;
    }

    console.log('开始获取Solana网络资产余额');

    // 获取SOL余额
    const solBalance = await getSolanaBalance(selectedWallet.address);
    
    // 获取SOL价格
    let solPrice = '0';
    try {
      const { getTokenPrice } = await import('./price');
      const tokenPrice = await getTokenPrice('SOL', 'SOLANA' as any);
      solPrice = tokenPrice > 0 ? tokenPrice.toString() : '0';
      console.log(`💰 获取 SOL 价格: $${solPrice}`);
    } catch (error) {
      console.warn(`获取 SOL 价格失败:`, error);
    }
    
    // 更新Redux中的SOL余额（只更新余额大于0的资产）
    const solBalanceNum = parseFloat(solBalance || '0');
    if (solBalanceNum > 0) {
      store.dispatch(updateAsset({
        symbol: 'SOL',
        name: 'Solana',
        balance: solBalance,
        price: solPrice,
        network: 'SOLANA',
        contractAddress: 'native',
        decimals: 9,
        walletAddress: selectedWallet.address
      }));
      console.log('SOL余额:', solBalance);
    } else {
      console.log(`⏭️ 跳过余额为0的SOL资产，余额: ${solBalance}`);
    }

    // 获取Solana代币列表
    const solanaTokens = Object.values(TOKENS).filter(token => 
      typeof token === 'object' && 
      token !== null && 
      'network' in token && 
      token.network === 'SOLANA' && 
      token.address !== 'native'
    );

    // 获取SPL代币余额
    for (const token of solanaTokens) {
      if (typeof token === 'object' && token !== null) {
        const { symbol, address, decimals } = token as { 
          symbol: string; 
          address: string; 
          decimals: number;
          name?: string;
        };
        
        const tokenBalance = await getSplTokenBalance(
          selectedWallet.address,
          address,
          decimals
        );
        
        // 获取代币价格
        let tokenPrice = '0';
        try {
          const { getTokenPrice } = await import('./price');
          const price = await getTokenPrice(symbol, 'SOLANA' as any);
          tokenPrice = price > 0 ? price.toString() : '0';
          console.log(`💰 获取 ${symbol} 价格: $${tokenPrice}`);
        } catch (error) {
          console.warn(`获取 ${symbol} 价格失败:`, error);
        }
        
        // 更新Redux中的代币余额（只更新余额大于0的资产）
        const tokenBalanceNum = parseFloat(tokenBalance || '0');
        if (tokenBalanceNum > 0) {
          store.dispatch(updateAsset({
            symbol,
            name: symbol, // 使用symbol作为名称，避免token.name可能不存在的问题
            balance: tokenBalance,
            price: tokenPrice,
            network: 'SOLANA',
            contractAddress: address,
            decimals,
            walletAddress: selectedWallet.address
          }));
          console.log(`${symbol}余额:`, tokenBalance);
        } else {
          console.log(`⏭️ 跳过余额为0的SPL代币: ${symbol}, 余额: ${tokenBalance}`);
        }
      }
    }

    console.log('Solana网络资产余额获取完成');
  } catch (error) {
    console.error('获取Solana钱包余额失败:', error);
    throw error;
  }
};

// 验证Solana地址是否有效
export const isValidSolanaAddress = (address: string): boolean => {
  try {
    new PublicKey(address);
    return true;
  } catch {
    return false;
  }
};