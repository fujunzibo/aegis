import { Connection, PublicKey, Keypair, Transaction, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { getAssociatedTokenAddress, createAssociatedTokenAccountInstruction, getAccount } from '@solana/spl-token';
import { SolanaDexService } from './dex/SolanaDexService';
import { TOKENS } from '../utils/constants';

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
  private connection: Connection;

  constructor() {
    this.dexService = SolanaDexService.getInstance();
    this.connection = new Connection('https://api.mainnet-beta.solana.com', 'confirmed');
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
      console.log('开始Solana链内兑换:', params);

      // 1. 验证输入参数
      this.validateSwapParams(params);

      // 2. 获取代币信息
      const tokenInInfo = this.getTokenInfo(params.tokenIn);
      const tokenOutInfo = this.getTokenInfo(params.tokenOut);

      if (!tokenInInfo || !tokenOutInfo) {
        throw new Error('不支持的代币');
      }

      // 3. 检查用户余额
      await this.checkUserBalance(params.userAddress, tokenInInfo, params.amount);

      // 4. 获取兑换报价
      const quote = await this.dexService.getQuote({
        tokenIn: tokenInInfo,
        tokenOut: tokenOutInfo,
        amount: params.amount,
        slippageTolerance: params.slippageTolerance || 0.5
      });

      console.log('兑换报价:', quote);

      // 5. 执行兑换交易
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
      console.error('Solana兑换失败:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : '兑换失败'
      };
    }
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

      if (tokenInfo.address === 'native') {
        // SOL余额
        const publicKey = new PublicKey(userAddress);
        const balance = await this.connection.getBalance(publicKey);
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
          const accountInfo = await getAccount(this.connection, tokenAccount);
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
   * 获取代币价格
   */
  async getTokenPrice(tokenSymbol: string): Promise<number> {
    try {
      // 这里可以集成价格API，比如CoinGecko或Jupiter的价格API
      // 暂时返回模拟价格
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
      
      return mockPrices[tokenSymbol] || 0;
    } catch (error) {
      console.error('获取代币价格失败:', error);
      return 0;
    }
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
      const userPublicKey = new PublicKey(userAddress);
      const tokenPublicKey = new PublicKey(tokenAddress);
      
      const tokenAccount = await getAssociatedTokenAddress(
        tokenPublicKey,
        userPublicKey
      );
      
      try {
        await getAccount(this.connection, tokenAccount);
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

