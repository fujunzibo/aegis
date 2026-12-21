import { Connection, PublicKey, Keypair, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { getAssociatedTokenAddress, getAccount } from '@solana/spl-token';
import bs58 from 'bs58';
import store  from '../store';
import { TOKENS } from '../utils/constants';
import { RpcConnectionError } from '../utils/rpcUtils';
import { createSolanaConnection, createWorkingSolanaConnection } from './solanaRpc';

// 获取Solana连接实例
export const getSolanaConnection = (_networkId: string = 'SOLANA'): Connection => {
  return createSolanaConnection('processed');
};

const secretKeyToPhantomKey = (secretKey: Uint8Array): string => bs58.encode(secretKey);

// 创建Solana钱包（私钥按 Phantom 习惯存 base58）
export const createSolanaWallet = (): { publicKey: string; privateKey: string } => {
  const keypair = Keypair.generate();
  return {
    publicKey: keypair.publicKey.toString(),
    privateKey: secretKeyToPhantomKey(keypair.secretKey)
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
    privateKey: secretKeyToPhantomKey(keypair.secretKey),
  };
};

export const formatSolanaPrivateKeyForDisplay = (privateKey: string): string => {
  try {
    return importSolanaWalletFromPrivateKey(privateKey).privateKey;
  } catch {
    return privateKey;
  }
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
    const connection = await createWorkingSolanaConnection('processed');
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
    const connection = await createWorkingSolanaConnection('processed');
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
export const fetchSolanaWalletBalances = async (networkId = 'SOLANA') => {
  let published = false;
  try {
    const selectedWallet = store.getState().user.selectedWallet;

    if (!selectedWallet) {
      console.error('未选择钱包');
      return;
    }

    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(selectedWallet.address)) {
      console.warn('当前钱包不是 Solana 地址，跳过 Solana 资产查询');
      return;
    }

    const { findNetwork } = await import('./customNetworks');
    const rpcUrl = networkId === 'SOLANA' ? undefined : findNetwork(networkId)?.rpcUrl;
    const connection = await createWorkingSolanaConnection('processed', rpcUrl);
    const owner = new PublicKey(selectedWallet.address);
    const { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } = await import('@solana/spl-token');

    let solLamports = 0;
    const mintBalances = new Map<string, { amount: string; decimals: number }>();
    const [balanceResult, classicResult, token2022Result] = await Promise.allSettled([
      connection.getBalance(owner, 'processed'),
      connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }, 'processed'),
      connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID }, 'processed')
    ]);
    if (balanceResult.status === 'fulfilled') {
      solLamports = balanceResult.value;
    } else {
      console.error('获取 SOL 余额失败:', balanceResult.reason);
    }
    try {
      const classicAccounts = classicResult.status === 'fulfilled' ? classicResult.value : { value: [] as any[] };
      const token2022Accounts = token2022Result.status === 'fulfilled' ? token2022Result.value : { value: [] as any[] };
      if (classicResult.status === 'rejected' && token2022Result.status === 'rejected') {
        throw classicResult.reason;
      }
      for (const item of [...classicAccounts.value, ...token2022Accounts.value]) {
        const info = item.account.data?.parsed?.info;
        const mint = info?.mint;
        const tokenAmount = info?.tokenAmount;
        if (!mint || !tokenAmount) continue;
        const uiAmount = tokenAmount.uiAmount;
        if (!uiAmount || uiAmount <= 0) continue;
        mintBalances.set(mint, {
          amount: tokenAmount.uiAmountString || String(uiAmount),
          decimals: Number(tokenAmount.decimals || 0)
        });
      }
    } catch (error) {
      console.warn('批量读取 SPL 账户失败，改为逐个查询:', error);
      const solanaTokens = Object.values(TOKENS).filter(token =>
        typeof token === 'object' &&
        token !== null &&
        'network' in token &&
        token.network === 'SOLANA' &&
        token.address !== 'native'
      ) as Array<{ address: string; decimals: number }>;
      const tokenResults = await Promise.all(
        solanaTokens.map(async (token) => {
          const balance = await getSplTokenBalance(selectedWallet.address, token.address, token.decimals);
          return { mint: token.address, balance, decimals: token.decimals };
        })
      );
      for (const item of tokenResults) {
        if (parseFloat(item.balance || '0') > 0) {
          mintBalances.set(item.mint, { amount: item.balance, decimals: item.decimals });
        }
      }
    }

    const solanaTokens = Object.values(TOKENS).filter(token =>
      typeof token === 'object' &&
      token !== null &&
      'network' in token &&
      token.network === 'SOLANA' &&
      token.address !== 'native'
    ) as Array<{ symbol: string; address: string; decimals: number; name?: string }>;

    const assetsWithBalance: Array<{
      symbol: string;
      name: string;
      balance: string;
      contractAddress: string;
      decimals: number;
    }> = [];

    const solBalance = (solLamports / LAMPORTS_PER_SOL).toString();
    if (parseFloat(solBalance) > 0) {
      assetsWithBalance.push({
        symbol: 'SOL',
        name: 'Solana',
        balance: solBalance,
        contractAddress: 'native',
        decimals: 9
      });
    }

    const knownMints = new Set<string>();
    for (const token of solanaTokens) {
      knownMints.add(token.address);
      const found = mintBalances.get(token.address);
      if (!found) continue;
      assetsWithBalance.push({
        symbol: token.symbol,
        name: token.name || token.symbol,
        balance: found.amount,
        contractAddress: token.address,
        decimals: found.decimals || token.decimals
      });
    }
    for (const [mint, found] of mintBalances) {
      if (knownMints.has(mint)) continue;
      assetsWithBalance.push({
        symbol: mint.slice(0, 4).toUpperCase(),
        name: mint,
        balance: found.amount,
        contractAddress: mint,
        decimals: found.decimals
      });
    }

    if (assetsWithBalance.length === 0) {
      console.log('⏭️ Solana 网络无余额资产');
      return;
    }

    const { updateAssets } = await import('../store/slices/userSlice');
    store.dispatch(updateAssets(assetsWithBalance.map((asset) => ({
      ...asset,
      price: '0',
      network: 'SOLANA',
      walletAddress: selectedWallet.address
    }))));
    published = true;

    try {
      const { getBatchTokenPrices } = await import('./price');
      const priceMap = await getBatchTokenPrices(
        assetsWithBalance.map((asset) => ({ symbol: asset.symbol, network: 'SOLANA' }))
      );
      store.dispatch(updateAssets(assetsWithBalance.map((asset) => {
        const price = priceMap.get(`${asset.symbol}_SOLANA`) || 0;
        return {
          ...asset,
          price: price > 0 ? price.toString() : '0',
          network: 'SOLANA',
          walletAddress: selectedWallet.address
        };
      })));
    } catch (error) {
      console.warn('获取 Solana 代币价格失败:', error);
    }

    console.log('Solana网络资产余额获取完成');
  } catch (error) {
    console.error('获取Solana钱包余额失败:', error);
    if (published) return;
    if (error instanceof RpcConnectionError) throw error;
    throw new RpcConnectionError('SOLANA');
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