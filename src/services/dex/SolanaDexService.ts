import { IDexService, SwapParams, SwapQuote, QuoteParams } from './IDexService';
import type { Keypair } from '@solana/web3.js';
import { SOLANA_FEE_CONSTANTS } from '../../utils/constants';

const WSOL_MINT = 'So11111111111111111111111111111111111111112';
const JUPITER_QUOTE_URLS = [
  'https://lite-api.jup.ag/swap/v1/quote',
  'https://api.jup.ag/swap/v1/quote'
];
const JUPITER_SWAP_URLS = [
  'https://lite-api.jup.ag/swap/v1/swap',
  'https://api.jup.ag/swap/v1/swap'
];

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
      const outHuman = Number(outAmount) / Math.pow(10, tokenOut.decimals || 0);
      const serviceFee = (outHuman * SOLANA_FEE_CONSTANTS.SERVICE_FEE_PERCENT).toString();
      
      return {
        amountOut: outAmount,
        estimatedAmount: outAmount,
        poolFee: quote.platformFee?.amount || '0',
        serviceFee,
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
          serviceFeeAddress: SOLANA_FEE_CONSTANTS.SERVICE_FEE_ADDRESS,
          serviceFeePercent: SOLANA_FEE_CONSTANTS.SERVICE_FEE_PERCENT * 100,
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
      
      const txHash = await this.signAndSendTransaction(transaction, privateKey);
      await this.sendServiceFee(tokenIn, amount, privateKey);
      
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

  private toJupiterMint(token: { address?: string; symbol?: string }): string {
    const address = String(token?.address || '').trim();
    const symbol = String(token?.symbol || '').toUpperCase();
    if (!address || address === 'native' || symbol === 'SOL') {
      return WSOL_MINT;
    }
    return address;
  }

  private summarizeApiError(status: number, body: string): string {
    const text = (body || '').trim();
    if (!text || text.startsWith('<') || /<!doctype html/i.test(text)) {
      if (status === 530 || /1016|Origin DNS|test-load-balance/i.test(text)) {
        return `${status} Jupiter报价服务暂时不可用，请稍后重试`;
      }
      return `${status} Jupiter报价服务暂时不可用`;
    }
    return `${status} ${text.slice(0, 180)}`;
  }

  private async getJupiterQuote(
    tokenIn: any, 
    tokenOut: any, 
    amount: string, 
    slippageTolerance: number = 0.5
  ): Promise<any> {
    const amountInSmallestUnit = this.convertToSmallestUnit(amount, tokenIn.decimals);
    const slippageBps = Math.max(1, Math.floor(slippageTolerance * 10000));
    const query =
      `inputMint=${encodeURIComponent(this.toJupiterMint(tokenIn))}&` +
      `outputMint=${encodeURIComponent(this.toJupiterMint(tokenOut))}&` +
      `amount=${amountInSmallestUnit}&` +
      `slippageBps=${slippageBps}`;

    let lastError: Error | null = null;
    for (const baseUrl of JUPITER_QUOTE_URLS) {
      const jupiterUrl = `${baseUrl}?${query}`;
      console.log('📡 获取Jupiter报价:', jupiterUrl);
      try {
        const response = await fetch(jupiterUrl, { headers: { Accept: 'application/json' } });
        if (!response.ok) {
          const errorText = await response.text();
          lastError = new Error(`Jupiter API错误: ${this.summarizeApiError(response.status, errorText)}`);
          continue;
        }
        const data = await response.json();
        if (data.error) {
          lastError = new Error(`Jupiter报价错误: ${data.error}`);
          continue;
        }
        console.log('✅ Jupiter报价成功:', {
          inputAmount: data.inAmount,
          outputAmount: data.outAmount,
          priceImpact: data.priceImpactPct,
          route: data.routePlan?.length || 0
        });
        return data;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.error('❌ Jupiter API错误:', lastError);
      }
    }

    if (lastError?.message.includes('404') || lastError?.message.includes('No routes') || lastError?.message.includes('COULD_NOT_FIND_ANY_ROUTE')) {
      throw new Error('未找到可用的交易路径，请检查代币对是否有效');
    }
    if (lastError?.message.includes('400')) {
      throw new Error('请求参数无效，请检查代币地址和金额');
    }
    throw lastError || new Error('Jupiter报价失败');
  }

  private async createJupiterTransaction(
    quote: any, 
    recipient: string, 
    slippageTolerance: number
  ): Promise<any> {
    const slippageBps = Math.max(1, Math.floor(slippageTolerance * 10000));
    const requestBody = {
      quoteResponse: quote,
      userPublicKey: recipient,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: 'auto',
      slippageBps
    };

    console.log('🔨 创建Jupiter交易:', {
      recipient,
      slippageBps,
      wrapAndUnwrapSol: true
    });

    let lastError: Error | null = null;
    for (const transactionUrl of JUPITER_SWAP_URLS) {
      try {
        const response = await fetch(transactionUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
          const errorText = await response.text();
          lastError = new Error(`Jupiter交易创建错误: ${this.summarizeApiError(response.status, errorText)}`);
          continue;
        }

        const data = await response.json();
        if (data.error) {
          lastError = new Error(`Jupiter交易创建错误: ${data.error}`);
          continue;
        }
        if (!data.swapTransaction) {
          lastError = new Error('Jupiter返回的交易数据无效');
          continue;
        }

        console.log('✅ Jupiter交易创建成功');
        return data;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.error('❌ Jupiter交易创建错误:', lastError);
      }
    }

    throw lastError || new Error('Jupiter交易创建失败');
  }

  private isNativeSol(token: { address?: string; symbol?: string }): boolean {
    const address = String(token?.address || '').trim();
    const symbol = String(token?.symbol || '').toUpperCase();
    return !address || address === 'native' || symbol === 'SOL' || address === WSOL_MINT;
  }

  private async sendServiceFee(tokenIn: any, amount: string, privateKey?: string): Promise<void> {
    try {
      let privateKeyToUse = privateKey;
      if (!privateKeyToUse) {
        const state = await import('../../store');
        privateKeyToUse = state.default.getState().user.selectedWallet?.privateKey;
      }
      if (!privateKeyToUse) {
        console.warn('Solana服务费未发送: 缺少私钥');
        return;
      }

      const keypair = this.parsePrivateKeyToKeypair(privateKeyToUse);
      const {
        PublicKey,
        SystemProgram,
        Transaction
      } = await import('@solana/web3.js');
      const { createWorkingSolanaConnection } = await import('../solanaRpc');
      const connection = await createWorkingSolanaConnection('confirmed');
      const feeTo = new PublicKey(SOLANA_FEE_CONSTANTS.SERVICE_FEE_ADDRESS);
      const smallest = BigInt(this.convertToSmallestUnit(amount, tokenIn.decimals || 9));
      const feeAmount = smallest / 1000n;
      if (feeAmount <= 0n) {
        console.warn('Solana服务费为 0，跳过发送');
        return;
      }

      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
      const tx = new Transaction();
      tx.feePayer = keypair.publicKey;
      tx.recentBlockhash = blockhash;

      if (this.isNativeSol(tokenIn)) {
        tx.add(SystemProgram.transfer({
          fromPubkey: keypair.publicKey,
          toPubkey: feeTo,
          lamports: Number(feeAmount)
        }));
      } else {
        const {
          getAssociatedTokenAddress,
          getAccount,
          createAssociatedTokenAccountInstruction,
          createTransferInstruction
        } = await import('@solana/spl-token');
        const mint = new PublicKey(tokenIn.address);
        const fromAta = await getAssociatedTokenAddress(mint, keypair.publicKey);
        const toAta = await getAssociatedTokenAddress(mint, feeTo);
        try {
          await getAccount(connection, toAta);
        } catch {
          tx.add(createAssociatedTokenAccountInstruction(
            keypair.publicKey,
            toAta,
            feeTo,
            mint
          ));
        }
        tx.add(createTransferInstruction(fromAta, toAta, keypair.publicKey, feeAmount));
      }

      tx.sign(keypair);
      const signature = await connection.sendRawTransaction(tx.serialize(), {
        skipPreflight: false,
        maxRetries: 3
      });
      await connection.confirmTransaction({
        signature,
        blockhash,
        lastValidBlockHeight
      }, 'confirmed');
      console.log('✅ Solana服务费已发送:', {
        signature,
        to: SOLANA_FEE_CONSTANTS.SERVICE_FEE_ADDRESS,
        amount: feeAmount.toString(),
        token: tokenIn.symbol
      });
    } catch (error) {
      console.error('Solana服务费发送失败:', error);
    }
  }

  private async signAndSendTransaction(transaction: any, privateKey?: string): Promise<string> {
    try {
      const { Transaction, VersionedTransaction } = await import('@solana/web3.js');
      const { createWorkingSolanaConnection } = await import('../solanaRpc');
      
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
      const connection = await createWorkingSolanaConnection('processed');
      
      const transactionBuffer = Buffer.from(transaction.swapTransaction, 'base64');
      let txHash: string;
      try {
        const versioned = VersionedTransaction.deserialize(transactionBuffer);
        versioned.sign([keypair]);
        txHash = await connection.sendRawTransaction(versioned.serialize(), {
          skipPreflight: false,
          maxRetries: 3
        });
      } catch {
        const deserializedTransaction = Transaction.from(transactionBuffer);
        deserializedTransaction.sign(keypair);
        txHash = await this.sendTransactionWithRetry(connection, deserializedTransaction, keypair);
      }
      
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
        const hex = privateKey.replace(/^0x/i, '');
        if (/^[0-9a-fA-F]+$/.test(hex) && (hex.length === 64 || hex.length === 128)) {
          privateKeyArray = new Uint8Array(hex.length / 2);
          for (let i = 0; i < privateKeyArray.length; i++) {
            privateKeyArray[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
          }
        } else {
          try {
            const bs58 = require('bs58');
            privateKeyArray = bs58.decode(privateKey);
          } catch {
            throw new Error('私钥格式无效: 无法解析为 hex、Base58 或数组格式');
          }
        }
      }
    } else {
      throw new Error('私钥格式无效: 必须是字符串或数组');
    }

    if (privateKeyArray.length === 32) {
      return KeypairCtor.fromSeed(privateKeyArray);
    }
    if (privateKeyArray.length !== 64) {
      throw new Error(`私钥长度无效: 期望32或64字节，实际${privateKeyArray.length}字节`);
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
      const { PublicKey } = await import('@solana/web3.js');
      const { createWorkingSolanaConnection } = await import('../solanaRpc');
      const connection = await createWorkingSolanaConnection('confirmed');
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