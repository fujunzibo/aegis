import { PublicKey, Keypair, Transaction, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { getAssociatedTokenAddress, createAssociatedTokenAccountInstruction, getAccount } from '@solana/spl-token';
import { SolanaDexService } from './dex/SolanaDexService';
import { TOKENS } from '../utils/constants';
import { createWorkingSolanaConnection } from './solanaRpc';

export interface SolanaSwapParams {
  tokenIn: string; // 输入代币符号
  tokenOut: string; // 输出代币符号
  amount: string; // 输入金额
  slippageTolerance: number; // 滑点容忍度 (0.01 = 1%)
  userAddress: string; // 用户地址
  privateKey: string; // 用户私钥
}

export interface SolanaSwapResult {
  success: boolean;
  txHash?: string;
  error?: string;
  estimatedOutput?: string;
  priceImpact?: number;
  fees?: {
    platformFee: string;
    serviceFee: string;
    gasFee: string;
  };
}

export class SolanaSwapService {
  private static instance: SolanaSwapService;
  private dexService: SolanaDexService;
  private connectionPromise: ReturnType<typeof createWorkingSolanaConnection> | null = null;

  constructor() {
    this.dexService = SolanaDexService.getInstance();
  }

  private async getConnection() {
    if (!this.connectionPromise) {
      this.connectionPromise = createWorkingSolanaConnection('confirmed');
    }
    try {
      return await this.connectionPromise;
    } catch (error) {
      this.connectionPromise = null;
      throw error;
    }
  }

  static getInstance(): SolanaSwapService {
    if (!SolanaSwapService.instance) {
      SolanaSwapService.instance = new SolanaSwapService();
    }
    return SolanaSwapService.instance;
  }

  /**
   * 执行Solana链内代币兑换
   */
  async executeSwap(params: SolanaSwapParams): Promise<SolanaSwapResult> {
    try {
      console.log('🔄 开始Solana链内兑换:', params);

      // 1. 验证输入参数
      this.validateSwapParams(params);

      // 2. 获取代币信息
      const tokenInInfo = this.getTokenInfo(params.tokenIn);
      const tokenOutInfo = this.getTokenInfo(params.tokenOut);

      if (!tokenInInfo || !tokenOutInfo) {
        throw new Error(`不支持的代币: ${params.tokenIn} 或 ${params.tokenOut}`);
      }

      // 3. 检查用户余额
      await this.checkUserBalance(params.userAddress, tokenInInfo, params.amount);

      // 4. 检查并创建关联代币账户（如果需要）
      if (tokenOutInfo.address !== 'native') {
        const ataExists = await this.ensureAssociatedTokenAccount(
          params.userAddress,
          tokenOutInfo.address,
          params.privateKey
        );
        if (!ataExists) {
          console.log('⚠️ 关联代币账户创建失败，但继续尝试交易（Jupiter可能会自动创建）');
        }
      }

      // 5. 获取兑换报价
      const quote = await this.dexService.getQuote({
        tokenIn: tokenInInfo,
        tokenOut: tokenOutInfo,
        amount: params.amount,
        slippageTolerance: params.slippageTolerance || 0.5
      });

      console.log('📊 兑换报价:', {
        estimatedAmount: quote.estimatedAmount,
        priceImpact: quote.priceImpact,
        gasFee: quote.gasFee
      });

      // 6. 执行兑换交易
      const txHash = await this.dexService.executeTrade({
        tokenIn: tokenInInfo,
        tokenOut: tokenOutInfo,
        amount: params.amount,
        recipient: params.userAddress,
        slippageTolerance: params.slippageTolerance || 0.5,
        privateKey: params.privateKey || ''
      });

      return {
        success: true,
        txHash,
        estimatedOutput: quote.estimatedAmount,
        priceImpact: quote.priceImpact,
        fees: {
          platformFee: quote.poolFee,
          serviceFee: quote.serviceFee,
          gasFee: quote.gasFee
        }
      };

    } catch (error) {
      console.error('❌ Solana兑换失败:', error);
      
      // 提供更友好的错误消息
      let errorMessage = '兑换失败';
      if (error instanceof Error) {
        errorMessage = error.message;
        
        // 转换常见错误消息
        if (errorMessage.includes('余额不足') || errorMessage.includes('insufficient')) {
          errorMessage = '余额不足，请确保账户有足够的代币和SOL支付Gas费用';
        } else if (errorMessage.includes('滑点') || errorMessage.includes('slippage')) {
          errorMessage = '价格滑点过大，请增加滑点容忍度或减少交易金额';
        } else if (errorMessage.includes('私钥') || errorMessage.includes('privateKey')) {
          errorMessage = '私钥格式无效，请检查钱包配置';
        }
      }
      
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * 确保关联代币账户存在，如果不存在则创建
   */
  private async ensureAssociatedTokenAccount(
    userAddress: string,
    tokenAddress: string,
    privateKey: string
  ): Promise<boolean> {
    try {
      const connection = await this.getConnection();
      const userPublicKey = new PublicKey(userAddress);
      const tokenPublicKey = new PublicKey(tokenAddress);
      
      const tokenAccount = await getAssociatedTokenAddress(
        tokenPublicKey,
        userPublicKey
      );
      
      try {
        // 检查账户是否存在
        await getAccount(connection, tokenAccount);
        console.log('✅ 关联代币账户已存在');
        return true;
      } catch {
        // 账户不存在，需要创建
        console.log('📝 创建关联代币账户...');
        
        const { Keypair, Transaction } = await import('@solana/web3.js');
        
        // 解析私钥
        const keypair = this.parsePrivateKeyToKeypair(privateKey);
        
        const createAccountInstruction = createAssociatedTokenAccountInstruction(
          userPublicKey, // payer
          tokenAccount, // associatedToken
          userPublicKey, // owner
          tokenPublicKey // mint
        );
        
        const transaction = new Transaction().add(createAccountInstruction);
        
        // 获取最新的区块哈希
        const { blockhash } = await connection.getLatestBlockhash('confirmed');
        transaction.recentBlockhash = blockhash;
        transaction.feePayer = userPublicKey;
        
        // 签名并发送
        transaction.sign(keypair);
        const txHash = await connection.sendTransaction(transaction, [keypair]);
        
        // 等待确认
        await connection.confirmTransaction(txHash, 'confirmed');
        
        console.log('✅ 关联代币账户创建成功:', txHash);
        return true;
      }
    } catch (error) {
      console.error('❌ 创建关联代币账户失败:', error);
      return false;
    }
  }

  /**
   * 解析私钥为Keypair（与SolanaDexService中的方法相同）
   */
  private parsePrivateKeyToKeypair(privateKey: string | number[]): any {
    const { Keypair } = require('@solana/web3.js');
    
    let privateKeyArray: Uint8Array;
    
    if (Array.isArray(privateKey)) {
      privateKeyArray = new Uint8Array(privateKey);
    } else if (typeof privateKey === 'string') {
      if (privateKey.startsWith('[') && privateKey.endsWith(']')) {
        try {
          privateKeyArray = new Uint8Array(JSON.parse(privateKey));
        } catch {
          throw new Error('私钥格式无效: JSON解析失败');
        }
      } else if (privateKey.includes(',')) {
        privateKeyArray = new Uint8Array(
          privateKey.split(',').map((num: string) => parseInt(num.trim(), 10))
        );
      } else {
        try {
          const bs58 = require('bs58');
          privateKeyArray = bs58.decode(privateKey);
        } catch {
          throw new Error('私钥格式无效: 无法解析为Base58或数组格式');
        }
      }
    } else {
      throw new Error('私钥格式无效: 必须是字符串或数组');
    }
    
    if (privateKeyArray.length !== 64) {
      throw new Error(`私钥长度无效: 期望64字节，实际${privateKeyArray.length}字节`);
    }
    
    return Keypair.fromSecretKey(privateKeyArray);
  }

  /**
   * 获取可用的Solana代币列表
   */
  getAvailableTokens(): any[] {
    return Object.values(TOKENS).filter(token => 
      typeof token === 'object' && 
      token !== null && 
      'network' in token && 
      token.network === 'SOLANA'
    );
  }

  /**
   * 获取代币余额
   */
  async getTokenBalance(userAddress: string, tokenSymbol: string): Promise<string> {
    try {
      const tokenInfo = this.getTokenInfo(tokenSymbol);
      if (!tokenInfo) {
        return '0';
      }

      const connection = await this.getConnection();
      if (tokenInfo.address === 'native') {
        // SOL余额
        const publicKey = new PublicKey(userAddress);
        const balance = await connection.getBalance(publicKey);
        return (balance / LAMPORTS_PER_SOL).toString();
      } else {
        // SPL代币余额
        const userPublicKey = new PublicKey(userAddress);
        const tokenPublicKey = new PublicKey(tokenInfo.address);
        
        const tokenAccount = await getAssociatedTokenAddress(
          tokenPublicKey,
          userPublicKey
        );
        
        try {
          const accountInfo = await getAccount(connection, tokenAccount);
          const balance = Number(accountInfo.amount) / Math.pow(10, tokenInfo.decimals);
          return balance.toString();
        } catch {
          return '0';
        }
      }
    } catch (error) {
      console.error('获取代币余额失败:', error);
      return '0';
    }
  }

  /**
   * 获取代币价格 - 集成真实价格API
   */
  async getTokenPrice(tokenSymbol: string): Promise<number> {
    try {
      // Solana代币在CoinGecko的ID映射
      const coinGeckoIds: { [key: string]: string } = {
        'SOL': 'solana',
        'USDC': 'usd-coin',
        'USDT': 'tether',
        'RAY': 'raydium',
        'SRM': 'serum',
        'ORCA': 'orca',
        'BONK': 'bonk',
        'WIF': 'dogwifcoin',
        'JUP': 'jupiter-exchange-solana'
      };
      
      const coinId = coinGeckoIds[tokenSymbol.toUpperCase()];
      if (!coinId) {
        console.warn(`未找到代币 ${tokenSymbol} 的CoinGecko ID，使用默认价格`);
        return this.getDefaultPrice(tokenSymbol);
      }
      
      // 尝试从CoinGecko获取价格
      try {
        const response = await fetch(
          `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`
        );
        
        if (response.ok) {
          const data = await response.json();
          const price = data[coinId]?.usd;
          
          if (price && price > 0) {
            console.log(`✅ 从CoinGecko获取 ${tokenSymbol} 价格: $${price}`);
            return price;
          }
        }
      } catch (coinGeckoError) {
        console.warn('CoinGecko API失败，尝试Jupiter价格API:', coinGeckoError);
      }
      
      // 回退到Jupiter价格API（如果可用）
      try {
        const jupiterPrice = await this.getJupiterPrice(tokenSymbol);
        if (jupiterPrice > 0) {
          return jupiterPrice;
        }
      } catch (jupiterError) {
        console.warn('Jupiter价格API失败:', jupiterError);
      }
      
      // 最终回退到默认价格
      return this.getDefaultPrice(tokenSymbol);
      
    } catch (error) {
      console.error('获取代币价格失败:', error);
      return this.getDefaultPrice(tokenSymbol);
    }
  }

  /**
   * 从Jupiter获取代币价格
   */
  private async getJupiterPrice(tokenSymbol: string): Promise<number> {
    try {
      const tokenInfo = this.getTokenInfo(tokenSymbol);
      if (!tokenInfo || tokenInfo.address === 'native') {
        // SOL价格需要特殊处理
        return 0;
      }
      
      // 使用USDC作为基准获取价格
      const usdcToken = this.getTokenInfo('USDC');
      if (!usdcToken) {
        return 0;
      }
      
      // 获取1个代币可以兑换多少USDC
      const quote = await this.dexService.getQuote({
        tokenIn: tokenInfo,
        tokenOut: usdcToken,
        amount: '1',
        slippageTolerance: 0.5
      });
      
      const price = parseFloat(quote.estimatedAmount || '0');
      if (price > 0) {
        console.log(`✅ 从Jupiter获取 ${tokenSymbol} 价格: $${price}`);
        return price;
      }
      
      return 0;
    } catch (error) {
      console.warn('Jupiter价格获取失败:', error);
      return 0;
    }
  }

  /**
   * 获取默认价格（回退方案）
   */
  private getDefaultPrice(tokenSymbol: string): number {
    const mockPrices: { [key: string]: number } = {
      'SOL': 100,
      'USDC': 1,
      'USDT': 1,
      'RAY': 2.5,
      'SRM': 0.5,
      'ORCA': 1.2,
      'BONK': 0.00001,
      'WIF': 0.1,
      'JUP': 0.8
    };
    
    const price = mockPrices[tokenSymbol.toUpperCase()] || 0;
    if (price > 0) {
      console.warn(`⚠️ 使用默认价格 ${tokenSymbol}: $${price}`);
    }
    
    return price;
  }

  /**
   * 验证兑换参数
   */
  private validateSwapParams(params: SolanaSwapParams): void {
    if (!params.tokenIn || !params.tokenOut) {
      throw new Error('代币符号不能为空');
    }

    if (params.tokenIn === params.tokenOut) {
      throw new Error('输入和输出代币不能相同');
    }

    if (!params.amount || parseFloat(params.amount) <= 0) {
      throw new Error('兑换金额必须大于0');
    }

    if (!params.userAddress) {
      throw new Error('用户地址不能为空');
    }

    if (!params.privateKey) {
      throw new Error('私钥不能为空');
    }

    if (params.slippageTolerance < 0 || params.slippageTolerance > 1) {
      throw new Error('滑点容忍度必须在0-1之间');
    }
  }

  /**
   * 获取代币信息
   */
  private getTokenInfo(symbol: string): any {
    const tokenKey = `${symbol}_SOLANA`;
    return TOKENS[tokenKey as keyof typeof TOKENS] || null;
  }

  /**
   * 检查用户余额
   */
  private async checkUserBalance(userAddress: string, tokenInfo: any, amount: string): Promise<void> {
    const balance = await this.getTokenBalance(userAddress, tokenInfo.symbol);
    const requiredAmount = parseFloat(amount);
    const userBalance = parseFloat(balance);

    if (userBalance < requiredAmount) {
      throw new Error(`余额不足: 需要 ${amount} ${tokenInfo.symbol}，当前余额 ${balance}`);
    }
  }

  /**
   * 创建关联代币账户（如果需要）
   */
  async createAssociatedTokenAccountIfNeeded(
    userAddress: string, 
    tokenAddress: string
  ): Promise<boolean> {
    try {
      const connection = await this.getConnection();
      const userPublicKey = new PublicKey(userAddress);
      const tokenPublicKey = new PublicKey(tokenAddress);
      
      const tokenAccount = await getAssociatedTokenAddress(
        tokenPublicKey,
        userPublicKey
      );
      
      try {
        await getAccount(connection, tokenAccount);
        return true; // 账户已存在
      } catch {
        // 账户不存在，需要创建
        const createAccountInstruction = createAssociatedTokenAccountInstruction(
          userPublicKey, // payer
          tokenAccount, // associatedToken
          userPublicKey, // owner
          tokenPublicKey // mint
        );
        
        const transaction = new Transaction().add(createAccountInstruction);
        
        // 这里需要用户签名，暂时返回false
        console.log('需要创建关联代币账户:', tokenAccount.toString());
        return false;
      }
    } catch (error) {
      console.error('检查关联代币账户失败:', error);
      return false;
    }
  }
}

// 导出单例实例
export const solanaSwapService = SolanaSwapService.getInstance();

