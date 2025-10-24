import { IDexService, SwapParams, SwapQuote, QuoteParams } from './IDexService';

export class SuiDexService implements IDexService {
  private static instance: SuiDexService;

  static getInstance(): SuiDexService {
    if (!SuiDexService.instance) {
      SuiDexService.instance = new SuiDexService();
    }
    return SuiDexService.instance;
  }

  async getQuote(params: QuoteParams): Promise<SwapQuote> {
    const { tokenIn, tokenOut, amount } = params;
    
    console.log('Sui DEX Quote:', {
      tokenIn: tokenIn.symbol,
      tokenOut: tokenOut.symbol,
      amount
    });

    try {
      // 使用Cetus API获取Sui DEX报价
      const quote = await this.getCetusQuote(tokenIn, tokenOut, amount);
      
      return {
        amountOut: quote.estimated_output,
        estimatedAmount: quote.estimated_output,
        poolFee: quote.fee || '0.25',
        serviceFee: '0.0003',
        gasFee: '0.000001',
        gasFeeToken: 'SUI',
        priceImpact: parseFloat(quote.price_impact || '0.1'),
        exchangeRate: quote.price,
        route: quote.route || [],
        fee: 0.25, // 0.25% fee
        gasEstimate: '0.000001',
        dexInfo: {
          name: 'Sui DEX',
          network: 'SUI',
          router: '0x0000000000000000000000000000000000000000',
          type: 'sui_dex',
          serviceFeeAddress: '0x2::sui::SUI',
          serviceFeePercent: 0.3,
          chainId: 1
        }
      };
    } catch (error) {
      console.error('Sui DEX Quote Error:', error);
      throw new Error(`Sui DEX报价失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  async executeTrade(params: SwapParams): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;
    
    console.log('Sui DEX Trade:', {
      tokenIn: tokenIn.symbol,
      tokenOut: tokenOut.symbol,
      amount,
      recipient,
      slippageTolerance
    });

    try {
      // 1. 获取交易报价
      const quote = await this.getCetusQuote(tokenIn, tokenOut, amount);
      
      // 2. 创建交易
      const transaction = await this.createCetusTransaction(quote, recipient, slippageTolerance);
      
      // 3. 签名并发送交易
      const txHash = await this.signAndSendTransaction(transaction);
      
      console.log('Sui DEX Trade Success:', txHash);
      return txHash;
      
    } catch (error) {
      console.error('Sui DEX Trade Error:', error);
      throw new Error(`Sui DEX交易失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  private async getCetusQuote(tokenIn: any, tokenOut: any, amount: string): Promise<any> {
    // 将代币金额转换为最小单位
    const amountInSmallestUnit = this.convertToSmallestUnit(amount, tokenIn.decimals);
    
    // 构建Cetus API URL
    const cetusUrl = `https://api-sui.cetus.zone/v2/sui/swap/quote?` +
      `coin_in=${tokenIn.address}&` +
      `coin_out=${tokenOut.address}&` +
      `amount_in=${amountInSmallestUnit}&` +
      `slippage=0.5`; // 0.5% slippage

    console.log('Fetching Cetus quote:', cetusUrl);

    try {
      const response = await fetch(cetusUrl);
      if (!response.ok) {
        throw new Error(`Cetus API error: ${response.status} ${response.statusText}`);
      }
      
      const data = await response.json();
      console.log('Cetus quote response:', data);
      
      return data;
    } catch (error) {
      console.error('Cetus API error:', error);
      throw error;
    }
  }

  private async createCetusTransaction(quote: any, recipient: string, slippageTolerance: number): Promise<any> {
    // 构建交易创建URL
    const transactionUrl = 'https://api-sui.cetus.zone/v2/sui/swap/build_tx';
    
    const requestBody = {
      quote: quote,
      user_address: recipient,
      slippage: slippageTolerance / 100, // 转换为小数
      referrer: null // 可选推荐人
    };

    console.log('Creating Cetus transaction:', requestBody);

    try {
      const response = await fetch(transactionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        throw new Error(`Cetus transaction creation error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      console.log('Cetus transaction created:', data);
      
      return data;
    } catch (error) {
      console.error('Cetus transaction creation error:', error);
      throw error;
    }
  }

  private async signAndSendTransaction(transaction: any): Promise<string> {
    // 这里应该使用Sui钱包签名交易
    // 为了演示，返回模拟的交易哈希
    console.log('Signing and sending Sui transaction:', transaction);
    
    // 模拟交易签名和发送
    const txHash = `sui_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    console.log('Sui transaction sent:', txHash);
    
    return txHash;
  }

  private convertToSmallestUnit(amount: string, decimals: number): string {
    const amountFloat = parseFloat(amount);
    const multiplier = Math.pow(10, decimals);
    return Math.floor(amountFloat * multiplier).toString();
  }

  private isValidSuiAddress(_address: string): boolean {
    // 简化的Sui地址验证
    // 实际应该使用更严格的验证逻辑
    return _address.length === 66 && /^[0-9a-fA-F]+$/.test(_address);
  }

  // 获取Sui网络上的代币余额
  async getTokenBalance(address: string, tokenAddress: string): Promise<string> {
    try {
      const balanceUrl = `https://api-sui.cetus.zone/v2/sui/coin/balance?` +
        `address=${address}&` +
        `coin_type=${tokenAddress}`;

      const response = await fetch(balanceUrl);
      if (!response.ok) {
        throw new Error(`Sui balance API error: ${response.status}`);
      }

      const data = await response.json();
      return data.balance || '0';
    } catch (error) {
      console.error('Sui balance fetch error:', error);
      return '0';
    }
  }

  // 获取Sui网络上的代币信息
  async getTokenInfo(tokenAddress: string): Promise<any> {
    try {
      const tokenUrl = `https://api-sui.cetus.zone/v2/sui/coin/info?coin_type=${tokenAddress}`;

      const response = await fetch(tokenUrl);
      if (!response.ok) {
        throw new Error(`Sui token info API error: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Sui token info fetch error:', error);
      return null;
    }
  }

  async getPool(_tokenA: any, _tokenB: any): Promise<any> {
    // Sui DEX 使用Cetus，不需要单独的流动性池概念
    return null;
  }

  async getTransactionHistory(address: string, network?: string): Promise<any[]> {
    console.log('Sui DEX Transaction History:', { address, network });
    
    try {
      // 这里应该调用实际的Sui节点API查询交易历史
      return [
        {
          hash: `sui_tx_${Date.now()}`,
          from: address,
          to: '0x0000000000000000000000000000000000000000',
          amount: '0.001',
          token: 'SUI',
          timestamp: Date.now() - 3600000,
          status: 'confirmed'
        }
      ];
    } catch (error) {
      console.error('Sui DEX Transaction History Error:', error);
      return [];
    }
  }
}
