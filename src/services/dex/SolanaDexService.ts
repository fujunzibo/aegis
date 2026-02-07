import { IDexService, SwapParams, SwapQuote, QuoteParams } from './IDexService';
import type { Keypair } from '@solana/web3.js';

export class SolanaDexService implements IDexService {
  private static instance: SolanaDexService;

  static getInstance(): SolanaDexService {
    if (!SolanaDexService.instance) {
      SolanaDexService.instance = new SolanaDexService();
    }
    return SolanaDexService.instance;
  }

  async getQuote(params: QuoteParams): Promise<SwapQuote> {
    const { tokenIn, tokenOut, amount } = params;
    
    console.log('Solana DEX Quote:', {
      tokenIn: tokenIn.symbol,
      tokenOut: tokenOut.symbol,
      amount
    });

    try {
      // 使用Jupiter API获取Solana DEX报价
      const quote = await this.getJupiterQuote(tokenIn, tokenOut, amount);
      
      // 将输出金额转换为可读格式（需要知道输出代币的decimals）
      const outAmount = quote.outAmount || '0';
      const priceImpact = quote.priceImpactPct || 0;
      const price = quote.price || '0';
      
      return {
        amountOut: outAmount,
        estimatedAmount: outAmount,
        poolFee: quote.platformFee?.amount || '0',
        serviceFee: '0.0003',
        gasFee: '0.000005',
        gasFeeToken: 'SOL',
        priceImpact: priceImpact,
        exchangeRate: price,
        route: quote.routePlan?.map((step: any) => step.swapInfo?.ammKey) || [],
        fee: 0.25, // 0.25% fee
        gasEstimate: '0.000005',
        dexInfo: {
          name: 'Jupiter (Solana)',
          network: 'SOLANA',
          router: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
          type: 'solana_dex',
          serviceFeeAddress: '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM',
          serviceFeePercent: 0.3,
          chainId: 101
        }
      };
    } catch (error) {
      console.error('Solana DEX Quote Error:', error);
      throw new Error(`Solana DEX报价失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  async executeTrade(params: SwapParams): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance, privateKey } = params;
    
    console.log('🔄 Solana DEX交易:', {
      tokenIn: tokenIn.symbol,
      tokenOut: tokenOut.symbol,
      amount,
      recipient,
      slippageTolerance
    });

    try {
      // 1. 获取交易报价（使用用户指定的滑点）
      const quote = await this.getJupiterQuote(tokenIn, tokenOut, amount, slippageTolerance);
      
      // 2. 创建交易
      const transaction = await this.createJupiterTransaction(quote, recipient, slippageTolerance);
      
      // 3. 签名并发送交易（传递私钥）
      const txHash = await this.signAndSendTransaction(transaction, privateKey);
      
      console.log('✅ Solana DEX交易成功:', txHash);
      return txHash;
      
    } catch (error) {
      console.error('❌ Solana DEX交易错误:', error);
      
      // 增强错误处理
      const errorMessage = error instanceof Error ? error.message : '未知错误';
      
      if (errorMessage.includes('余额不足') || errorMessage.includes('insufficient')) {
        throw new Error('余额不足，请确保账户有足够的代币和SOL支付Gas费用');
      } else if (errorMessage.includes('滑点') || errorMessage.includes('slippage')) {
        throw new Error('价格滑点过大，请增加滑点容忍度或减少交易金额');
      } else if (errorMessage.includes('私钥') || errorMessage.includes('privateKey')) {
        throw new Error('私钥格式无效或无法解析');
      }
      
      throw new Error(`Solana DEX交易失败: ${errorMessage}`);
    }
  }

  private async getJupiterQuote(
    tokenIn: any, 
    tokenOut: any, 
    amount: string, 
    slippageTolerance: number = 0.5
  ): Promise<any> {
    // 将代币金额转换为最小单位
    const amountInSmallestUnit = this.convertToSmallestUnit(amount, tokenIn.decimals);
    
    // 将滑点容忍度转换为基点 (basis points, 1% = 100 bps)
    const slippageBps = Math.floor(slippageTolerance * 10000);
    
    // 构建Jupiter API URL
    const jupiterUrl = `https://quote-api.jup.ag/v6/quote?` +
      `inputMint=${tokenIn.address}&` +
      `outputMint=${tokenOut.address}&` +
      `amount=${amountInSmallestUnit}&` +
      `slippageBps=${slippageBps}`;

    console.log('📡 获取Jupiter报价:', jupiterUrl);

    try {
      const response = await fetch(jupiterUrl);
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Jupiter API错误: ${response.status} ${response.statusText} - ${errorText}`);
      }
      
      const data = await response.json();
      
      if (data.error) {
        throw new Error(`Jupiter报价错误: ${data.error}`);
      }
      
      console.log('✅ Jupiter报价成功:', {
        inputAmount: data.inAmount,
        outputAmount: data.outAmount,
        priceImpact: data.priceImpactPct,
        route: data.routePlan?.length || 0
      });
      
      return data;
    } catch (error) {
      console.error('❌ Jupiter API错误:', error);
      
      // 提供更友好的错误消息
      if (error instanceof Error) {
        if (error.message.includes('404') || error.message.includes('No routes')) {
          throw new Error('未找到可用的交易路径，请检查代币对是否有效');
        } else if (error.message.includes('400')) {
          throw new Error('请求参数无效，请检查代币地址和金额');
        }
      }
      
      throw error;
    }
  }

  private async createJupiterTransaction(
    quote: any, 
    recipient: string, 
    slippageTolerance: number
  ): Promise<any> {
    // 构建交易创建URL
    const transactionUrl = 'https://quote-api.jup.ag/v6/swap';
    
    // 将滑点容忍度转换为基点
    const slippageBps = Math.floor(slippageTolerance * 10000);
    
    const requestBody = {
      quoteResponse: quote,
      userPublicKey: recipient,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: 'auto',
      slippageBps: slippageBps // 使用用户指定的滑点
    };

    console.log('🔨 创建Jupiter交易:', {
      recipient,
      slippageBps,
      wrapAndUnwrapSol: true
    });

    try {
      const response = await fetch(transactionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Jupiter交易创建错误: ${response.status} ${response.statusText} - ${errorText}`);
      }

      const data = await response.json();
      
      if (data.error) {
        throw new Error(`Jupiter交易创建错误: ${data.error}`);
      }
      
      if (!data.swapTransaction) {
        throw new Error('Jupiter返回的交易数据无效');
      }
      
      console.log('✅ Jupiter交易创建成功');
      
      return data;
    } catch (error) {
      console.error('❌ Jupiter交易创建错误:', error);
      throw error;
    }
  }

  private async signAndSendTransaction(transaction: any, privateKey?: string): Promise<string> {
    try {
      // 动态导入Solana Web3.js
      const { Connection, PublicKey, Keypair, Transaction } = await import('@solana/web3.js');
      
      // 获取私钥
      let privateKeyToUse = privateKey;
      if (!privateKeyToUse) {
        const state = await import('../../store');
        const userState = state.default.getState().user;
        const selectedWallet = userState.selectedWallet;
        
        if (!selectedWallet || !selectedWallet.privateKey) {
          throw new Error('未找到钱包私钥');
        }
        privateKeyToUse = selectedWallet.privateKey;
      }
      
      // 从私钥创建密钥对 - 修复私钥解析逻辑
      const keypair = this.parsePrivateKeyToKeypair(privateKeyToUse);
      
      // 连接到Solana网络 - 使用更快的确认级别
      const connection = new Connection('https://api.mainnet-beta.solana.com', 'processed');
      
      // 反序列化交易
      const transactionBuffer = Buffer.from(transaction.swapTransaction, 'base64');
      const deserializedTransaction = Transaction.from(transactionBuffer);
      
      // 签名交易
      deserializedTransaction.sign(keypair);
      
      // 发送交易，添加重试机制
      const txHash = await this.sendTransactionWithRetry(connection, deserializedTransaction, keypair);
      
      // 等待确认（使用轮询而不是阻塞）
      await this.waitForConfirmation(connection, txHash, 'confirmed');
      
      console.log('✅ Solana交易成功:', txHash);
      return txHash;
      
    } catch (error) {
      console.error('❌ Solana交易签名错误:', error);
      
      // 增强错误处理
      const errorMessage = error instanceof Error ? error.message : '未知错误';
      
      if (errorMessage.includes('insufficient funds') || errorMessage.includes('0x1')) {
        throw new Error('余额不足，请确保账户有足够的SOL支付Gas费用');
      } else if (errorMessage.includes('slippage') || errorMessage.includes('0x1770')) {
        throw new Error('价格滑点过大，请增加滑点容忍度或减少交易金额');
      } else if (errorMessage.includes('invalid') || errorMessage.includes('0x0')) {
        throw new Error('交易参数无效，请检查代币地址和金额');
      }
      
      throw new Error(`交易签名失败: ${errorMessage}`);
    }
  }

  /**
   * 解析私钥为Keypair - 支持多种格式
   */
  private parsePrivateKeyToKeypair(privateKey: string | number[]): Keypair {
    const { Keypair: KeypairCtor } = require('@solana/web3.js');
    
    let privateKeyArray: Uint8Array;
    
    if (Array.isArray(privateKey)) {
      // 已经是数组格式
      privateKeyArray = new Uint8Array(privateKey);
    } else if (typeof privateKey === 'string') {
      // 字符串格式
      if (privateKey.startsWith('[') && privateKey.endsWith(']')) {
        // JSON数组字符串格式: "[1,2,3,...]"
        try {
          privateKeyArray = new Uint8Array(JSON.parse(privateKey));
        } catch {
          throw new Error('私钥格式无效: JSON解析失败');
        }
      } else if (privateKey.includes(',')) {
        // 逗号分隔的字符串: "1,2,3,..."
        privateKeyArray = new Uint8Array(
          privateKey.split(',').map((num: string) => parseInt(num.trim(), 10))
        );
      } else {
        // 尝试Base58解码（Solana标准格式）
        try {
          // 动态导入bs58（如果可用）
          const bs58 = require('bs58');
          privateKeyArray = bs58.decode(privateKey);
        } catch {
          throw new Error('私钥格式无效: 无法解析为Base58或数组格式');
        }
      }
    } else {
      throw new Error('私钥格式无效: 必须是字符串或数组');
    }
    
    // 验证私钥长度（Solana私钥应该是64字节）
    if (privateKeyArray.length !== 64) {
      throw new Error(`私钥长度无效: 期望64字节，实际${privateKeyArray.length}字节`);
    }
    
    return KeypairCtor.fromSecretKey(privateKeyArray);
  }

  /**
   * 带重试机制的交易发送
   */
  private async sendTransactionWithRetry(
    connection: any,
    transaction: any,
    keypair: any,
    maxRetries: number = 3
  ): Promise<string> {
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const txHash = await connection.sendTransaction(transaction, [keypair], {
          skipPreflight: false,
          maxRetries: 0 // 我们自己处理重试
        });
        return txHash;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.warn(`交易发送失败 (尝试 ${attempt}/${maxRetries}):`, lastError.message);
        
        if (attempt < maxRetries) {
          // 等待后重试
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        }
      }
    }
    
    throw lastError || new Error('交易发送失败: 达到最大重试次数');
  }

  /**
   * 等待交易确认（使用轮询）
   */
  private async waitForConfirmation(
    connection: any,
    txHash: string,
    commitment: 'processed' | 'confirmed' | 'finalized' = 'confirmed',
    timeout: number = 60000
  ): Promise<void> {
    const startTime = Date.now();
    const pollInterval = 2000; // 2秒轮询一次
    
    while (Date.now() - startTime < timeout) {
      try {
        const status = await connection.getSignatureStatus(txHash);
        
        if (status?.value) {
          if (status.value.err) {
            throw new Error(`交易失败: ${JSON.stringify(status.value.err)}`);
          }
          
          const confirmationStatus = status.value.confirmationStatus;
          if (commitment === 'processed' || 
              (commitment === 'confirmed' && confirmationStatus === 'confirmed') ||
              (commitment === 'finalized' && confirmationStatus === 'finalized')) {
            console.log(`✅ 交易已确认 (${confirmationStatus}):`, txHash);
            return;
          }
        }
      } catch (error) {
        // 继续轮询
      }
      
      await new Promise(resolve => setTimeout(resolve, pollInterval));
    }
    
    throw new Error(`交易确认超时: ${txHash}`);
  }

  private convertToSmallestUnit(amount: string, decimals: number): string {
    const amountFloat = parseFloat(amount);
    const multiplier = Math.pow(10, decimals);
    return Math.floor(amountFloat * multiplier).toString();
  }

  private isValidSolanaAddress(address: string): boolean {
    // 简化的Solana地址验证
    // 实际应该使用更严格的验证逻辑
    return address.length === 44 && /^[1-9A-HJ-NP-Za-km-z]+$/.test(address);
  }

  async getPool(_tokenA: any, _tokenB: any): Promise<any> {
    // Solana DEX 使用Jupiter聚合器，不需要单独的流动性池概念
    return null;
  }

  async getTransactionHistory(address: string, network?: string): Promise<any[]> {
    // 获取Solana交易历史
    try {
      const { Connection, PublicKey } = await import('@solana/web3.js');
      const connection = new Connection('https://api.mainnet-beta.solana.com', 'confirmed');
      const publicKey = new PublicKey(address);
      
      // 获取签名历史
      const signatures = await connection.getSignaturesForAddress(publicKey, { limit: 10 });
      
      // 获取交易详情
      const transactions = await Promise.all(
        signatures.map(async (sig) => {
          try {
            const tx = await connection.getTransaction(sig.signature, {
              commitment: 'confirmed',
              maxSupportedTransactionVersion: 0
            });
            return {
              signature: sig.signature,
              slot: sig.slot,
              blockTime: sig.blockTime,
              transaction: tx
            };
          } catch (error) {
            console.warn('Failed to get transaction details:', error);
            return {
              signature: sig.signature,
              slot: sig.slot,
              blockTime: sig.blockTime,
              transaction: null
            };
          }
        })
      );
      
      return transactions;
    } catch (error) {
      console.error('Failed to get Solana transaction history:', error);
      return [];
    }
  }
}