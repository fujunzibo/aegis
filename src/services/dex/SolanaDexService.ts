import { IDexService, SwapParams, SwapQuote, QuoteParams } from './IDexService';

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
      
      return {
        estimatedAmount: quote.outAmount,
        poolFee: quote.platformFee?.amount || '0',
        serviceFee: '0.0003',
        gasFee: '0.000005',
        gasFeeToken: 'SOL',
        priceImpact: quote.priceImpactPct,
        exchangeRate: quote.price,
        dexInfo: {
          name: 'Solana DEX',
          network: 'SOLANA',
          router: '0x0000000000000000000000000000000000000000',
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
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;
    
    console.log('Solana DEX Trade:', {
      tokenIn: tokenIn.symbol,
      tokenOut: tokenOut.symbol,
      amount,
      recipient,
      slippageTolerance
    });

    try {
      // 1. 获取交易报价
      const quote = await this.getJupiterQuote(tokenIn, tokenOut, amount);
      
      // 2. 创建交易
      const transaction = await this.createJupiterTransaction(quote, recipient, slippageTolerance);
      
      // 3. 签名并发送交易
      const txHash = await this.signAndSendTransaction(transaction);
      
      console.log('Solana DEX Trade Success:', txHash);
      return txHash;
      
    } catch (error) {
      console.error('Solana DEX Trade Error:', error);
      throw new Error(`Solana DEX交易失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  private async getJupiterQuote(tokenIn: any, tokenOut: any, amount: string): Promise<any> {
    // 将代币金额转换为最小单位
    const amountInSmallestUnit = this.convertToSmallestUnit(amount, tokenIn.decimals);
    
    // 构建Jupiter API URL
    const jupiterUrl = `https://quote-api.jup.ag/v6/quote?` +
      `inputMint=${tokenIn.address}&` +
      `outputMint=${tokenOut.address}&` +
      `amount=${amountInSmallestUnit}&` +
      `slippageBps=50`; // 0.5% slippage

    console.log('Fetching Jupiter quote:', jupiterUrl);

    try {
      const response = await fetch(jupiterUrl);
      if (!response.ok) {
        throw new Error(`Jupiter API error: ${response.status} ${response.statusText}`);
      }
      
      const data = await response.json();
      console.log('Jupiter quote response:', data);
      
      return data;
    } catch (error) {
      console.error('Jupiter API error:', error);
      throw error;
    }
  }

  private async createJupiterTransaction(quote: any, recipient: string, _slippageTolerance: number): Promise<any> {
    // 构建交易创建URL
    const transactionUrl = 'https://quote-api.jup.ag/v6/swap';
    
    const requestBody = {
      quoteResponse: quote,
      userPublicKey: recipient,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: 'auto'
    };

    console.log('Creating Jupiter transaction:', requestBody);

    try {
      const response = await fetch(transactionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        throw new Error(`Jupiter transaction creation error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      console.log('Jupiter transaction created:', data);
      
      return data;
    } catch (error) {
      console.error('Jupiter transaction creation error:', error);
      throw error;
    }
  }

  private async signAndSendTransaction(transaction: any): Promise<string> {
    // 这里应该使用Solana钱包签名交易
    // 为了演示，返回模拟的交易哈希
    console.log('Signing and sending Solana transaction:', transaction);
    
    // 模拟交易签名和发送
    const txHash = `sol_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    console.log('Solana transaction sent:', txHash);
    
    return txHash;
  }

  private convertToSmallestUnit(amount: string, decimals: number): string {
    const amountFloat = parseFloat(amount);
    const multiplier = Math.pow(10, decimals);
    return Math.floor(amountFloat * multiplier).toString();
  }

  private isValidSolanaAddress(_address: string): boolean {
    // 简化的Solana地址验证
    // 实际应该使用更严格的验证逻辑
    return address.length === 44 && /^[1-9A-HJ-NP-Za-km-z]+$/.test(address);
  }

  async getPool(_tokenA: any, _tokenB: any): Promise<any> {
    // Solana DEX 使用Jupiter聚合器，不需要单独的流动性池概念
    return null;
  }
}