import { IDexService, SwapParams, SwapQuote, DexInfo, QuoteParams } from './IDexService';
import { createWeb3Instance } from '../../utils/web3';
import { getTokenPrice as fetchDynamicPrice } from '../price';
import store from '../../store';
import { RootState } from '../../store/index';
import { UNISWAP_V3_CONSTANTS } from '../../utils/constants';
// import Web3 from 'web3'; // 不再需要，因为使用 web3 实例

// ERC20 ABI
const ERC20_ABI = [
  {
    "constant": true,
    "inputs": [{"name": "_owner", "type": "address"}],
    "name": "balanceOf",
    "outputs": [{"name": "balance", "type": "uint256"}],
    "type": "function"
  },
  {
    "constant": false,
    "inputs": [
      {"name": "_spender", "type": "address"},
      {"name": "_value", "type": "uint256"}
    ],
    "name": "approve",
    "outputs": [{"name": "", "type": "bool"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [
      {"name": "_owner", "type": "address"},
      {"name": "_spender", "type": "address"}
    ],
    "name": "allowance",
    "outputs": [{"name": "", "type": "uint256"}],
    "type": "function"
  },
  {
    "constant": false,
    "inputs": [
      {"name": "_to", "type": "address"},
      {"name": "_value", "type": "uint256"}
    ],
    "name": "transfer",
    "outputs": [{"name": "", "type": "bool"}],
    "type": "function"
  }
];

// Uniswap V3 Router ABI
const DEX_ROUTER_ABI = [
  // exactInputSingle - 单跳交换
  {
    "inputs": [
      {
        "components": [
          { "internalType": "address", "name": "tokenIn", "type": "address" },
          { "internalType": "address", "name": "tokenOut", "type": "address" },
          { "internalType": "uint24", "name": "fee", "type": "uint24" },
          { "internalType": "address", "name": "recipient", "type": "address" },
          { "internalType": "uint256", "name": "deadline", "type": "uint256" },
      { "internalType": "uint256", "name": "amountIn", "type": "uint256" },
          { "internalType": "uint256", "name": "amountOutMinimum", "type": "uint256" },
          { "internalType": "uint160", "name": "sqrtPriceLimitX96", "type": "uint160" }
        ],
        "internalType": "struct ISwapRouter.ExactInputSingleParams",
        "name": "params",
        "type": "tuple"
      }
    ],
    "name": "exactInputSingle",
    "outputs": [{ "internalType": "uint256", "name": "amountOut", "type": "uint256" }],
    "stateMutability": "payable",
    "type": "function"
  },
  // exactInput - 多跳交换
  {
    "inputs": [
      {
        "components": [
          { "internalType": "bytes", "name": "path", "type": "bytes" },
          { "internalType": "address", "name": "recipient", "type": "address" },
          { "internalType": "uint256", "name": "deadline", "type": "uint256" },
      { "internalType": "uint256", "name": "amountIn", "type": "uint256" },
          { "internalType": "uint256", "name": "amountOutMinimum", "type": "uint256" }
        ],
        "internalType": "struct ISwapRouter.ExactInputParams",
        "name": "params",
        "type": "tuple"
      }
    ],
    "name": "exactInput",
    "outputs": [{ "internalType": "uint256", "name": "amountOut", "type": "uint256" }],
    "stateMutability": "payable",
    "type": "function"
  },
  // getPool - 获取池地址
  {
    "inputs": [
      { "internalType": "address", "name": "tokenA", "type": "address" },
      { "internalType": "address", "name": "tokenB", "type": "address" },
      { "internalType": "uint24", "name": "fee", "type": "uint24" }
    ],
    "name": "getPool",
    "outputs": [{ "internalType": "address", "name": "pool", "type": "address" }],
    "stateMutability": "view",
    "type": "function"
  }
];

// Uniswap V3 Quoter ABI
const QUOTER_ABI = [
  {
    "inputs": [
      { "internalType": "address", "name": "tokenIn", "type": "address" },
      { "internalType": "address", "name": "tokenOut", "type": "address" },
      { "internalType": "uint24", "name": "fee", "type": "uint24" },
      { "internalType": "uint256", "name": "amountIn", "type": "uint256" },
      { "internalType": "uint160", "name": "sqrtPriceLimitX96", "type": "uint160" }
    ],
    "name": "quoteExactInputSingle",
    "outputs": [{ "internalType": "uint256", "name": "amountOut", "type": "uint256" }],
    "stateMutability": "nonpayable",
    "type": "function"
  }
];

export class DirectDexService implements IDexService {
  private static instance: DirectDexService;
  
  // V3 费率档位
  private readonly V3_FEES = [500, 3000, 10000];

  private constructor() {}

  // 编码 V3 路径 (token0 + fee + token1 + fee + token2)
  private encodeV3Path(tokens: string[], fees: number[]): string {
    if (tokens.length !== fees.length + 1) {
      throw new Error('路径和费率数量不匹配');
    }
    
    let path = tokens[0].slice(2).toLowerCase().padStart(40, '0'); // 移除0x并填充到40字符
    
    for (let i = 0; i < fees.length; i++) {
      // 添加费率 (3字节)
      const feeHex = fees[i].toString(16).padStart(6, '0');
      path += feeHex;
      // 添加下一个代币地址
      path += tokens[i + 1].slice(2).toLowerCase().padStart(40, '0');
    }
    
    return '0x' + path;
  }

  // 检测最佳费率档位
  private async findBestFee(web3: any, quoterAddress: string, tokenIn: string, tokenOut: string, amountIn: string): Promise<number> {
    console.log(`开始查找最佳费率档位: ${tokenIn} -> ${tokenOut}, 金额: ${amountIn}`);
    
    // 检查Quoter地址是否有效
    if (!quoterAddress || quoterAddress === '') {
      console.log('Quoter地址未配置，使用默认费率 3000');
      return 3000;
    }
    
    // 检查代币地址是否有效
    if (!web3.utils.isAddress(tokenIn)) {
      console.warn(`无效的输入代币地址: ${tokenIn}，使用默认费率 3000`);
      return 3000;
    }
    if (!web3.utils.isAddress(tokenOut)) {
      console.warn(`无效的输出代币地址: ${tokenOut}，使用默认费率 3000`);
      return 3000;
    }
    
    try {
      const quoter = new web3.eth.Contract(QUOTER_ABI, quoterAddress);
      
      // 首先尝试使用默认的 3000 费率（最常用）
      const defaultFees = [3000, 500, 10000];
      
      for (const fee of defaultFees) {
        try {
          console.log(`尝试费率档位: ${fee}`);
          const amountOut = await quoter.methods.quoteExactInputSingle(
            tokenIn,
            tokenOut,
            fee,
            amountIn,
            0 // sqrtPriceLimitX96 = 0 表示无限制
          ).call();
          
          if (BigInt(amountOut?.toString() || '0') > 0) {
            console.log(`找到可用费率: ${fee}, 输出: ${amountOut}`);
            return fee;
          }
        } catch (error) {
          console.log(`费率 ${fee} 不可用:`, error instanceof Error ? error.message : '未知错误');
        }
      }
      
      // 如果默认费率都不可用，尝试所有费率
      console.log('默认费率不可用，尝试所有费率档位...');
      for (const fee of this.V3_FEES) {
        if (defaultFees.includes(fee)) continue; // 跳过已经尝试过的
        
        try {
          console.log(`尝试费率档位: ${fee}`);
          const amountOut = await quoter.methods.quoteExactInputSingle(
            tokenIn,
            tokenOut,
            fee,
            amountIn,
            0
          ).call();
          
          if (BigInt(amountOut?.toString() || '0') > 0) {
            console.log(`找到可用费率: ${fee}, 输出: ${amountOut}`);
            return fee;
          }
        } catch (error) {
          console.log(`费率 ${fee} 不可用:`, error instanceof Error ? error.message : '未知错误');
        }
      }
      
      // 如果仍然找不到，返回默认费率让交易尝试
      console.log('所有费率档位都不可用，使用默认费率 3000 继续尝试');
      return 3000;
    } catch (error) {
      console.error('查找费率档位时发生错误:', error);
      console.log('使用默认费率 3000 继续尝试');
      return 3000;
    }
  }

  // 改进的代币授权方法
  private async ensureTokenApproval(web3: any, account: any, tokenIn: any, amountIn: string, routerAddress: string): Promise<void> {
    console.log(`检查代币授权: ${tokenIn.symbol} (${tokenIn.address})`);
    
    const tokenContract = new web3.eth.Contract(ERC20_ABI, tokenIn.address);
    const allowance = await tokenContract.methods.allowance(account.address, routerAddress).call();
    
    console.log(`当前授权额度: ${allowance}, 需要额度: ${amountIn}`);
    
    if (BigInt(allowance?.toString() || '0') < BigInt(amountIn)) {
      console.log('授权额度不足，正在申请授权...');
      
      try {
        // 使用更大的授权额度，避免频繁授权
        const approveAmount = BigInt(amountIn) * BigInt(2); // 授权2倍金额
        
        const approveTx = await tokenContract.methods.approve(routerAddress, approveAmount.toString())
          .send({ 
            from: account.address, 
            gas: '200000' // 增加gas限制
          });
        
        console.log('授权交易已提交:', approveTx.transactionHash);
        
        // 等待授权交易确认
        console.log('等待授权交易确认...');
        await new Promise(resolve => setTimeout(resolve, 5000));
        
        // 验证授权是否成功
        const newAllowance = await tokenContract.methods.allowance(account.address, routerAddress).call();
        console.log(`授权后额度: ${newAllowance}`);
        
        if (BigInt(newAllowance?.toString() || '0') < BigInt(amountIn)) {
          throw new Error('授权失败，额度仍然不足');
        }
        
        console.log('代币授权成功');
      } catch (error) {
        console.error('授权失败:', error);
        throw new Error(`代币授权失败: ${error instanceof Error ? error.message : '未知错误'}`);
      }
    } else {
      console.log('代币授权充足，无需重新授权');
    }
  }

  // 处理跨链报价
  private async handleCrossChainQuote(params: QuoteParams, network: string): Promise<SwapQuote> {
    console.log(`处理跨链报价: ${network} 网络`);
    
    // 根据网络类型选择相应的服务
    switch (network) {
      case 'BITCOIN':
        return await this.handleBitcoinQuote(params);
      case 'SOLANA':
        return await this.handleSolanaQuote(params);
      case 'SUI':
        return await this.handleSuiQuote(params);
      default:
        throw new Error(`不支持的跨链网络: ${network}`);
    }
  }

  // 处理跨链交易
  private async handleCrossChainTrade(params: SwapParams, network: string): Promise<string> {
    console.log(`处理跨链交易: ${network} 网络`);
    
    // 根据网络类型选择相应的服务
    switch (network) {
      case 'BITCOIN':
        return await this.handleBitcoinTrade(params);
      case 'SOLANA':
        return await this.handleSolanaTrade(params);
      case 'SUI':
        return await this.handleSuiTrade(params);
      default:
        throw new Error(`不支持的跨链网络: ${network}`);
    }
  }

  // 处理 Bitcoin 报价
  private async handleBitcoinQuote(params: QuoteParams): Promise<SwapQuote> {
    const { tokenIn, tokenOut, amount } = params;
    console.log(`Bitcoin 跨链报价: ${tokenIn.symbol} -> ${tokenOut.symbol}, 数量: ${amount}`);
    
    try {
      // 获取真实的 BTC 和 USDC 价格
      const btcPrice = await this.getTokenPrice('BTC', 'BITCOIN');
      const usdcPrice = await this.getTokenPrice('USDC', 'ETHEREUM');
      
      console.log(`BTC价格: ${btcPrice}, USDC价格: ${usdcPrice}`);
      
      // 计算汇率：1 BTC = ? USDC
      const btcPriceNum = parseFloat(btcPrice) || 0;
      const usdcPriceNum = parseFloat(usdcPrice) || 1; // USDC 通常为 1 USD
      
      if (btcPriceNum <= 0) {
        throw new Error('无法获取 BTC 价格');
      }
      
      // 计算汇率：BTC价格 / USDC价格
      const exchangeRate = (btcPriceNum / usdcPriceNum).toString();
      const estimatedAmount = (parseFloat(amount) * parseFloat(exchangeRate)).toString();
      
      console.log(`计算汇率: 1 BTC = ${exchangeRate} USDC`);
      console.log(`预计兑换金额: ${amount} BTC = ${estimatedAmount} USDC`);
      
      return {
        estimatedAmount,
        poolFee: '0.001', // 0.1%
        serviceFee: '0.0005', // 0.05%
        gasFee: '0.0001', // BTC交易费用
        gasFeeToken: 'BTC',
        priceImpact: '0.005', // 0.5%
        exchangeRate: exchangeRate,
        dexInfo: {
          name: 'Bitcoin Cross-Chain',
          router: '',
          type: 'bitcoin_dex',
          serviceFeeAddress: '0xa104fBbAB4A97Cf15Bd9BF4E2D0937Afa9E95BE4',
          serviceFeePercent: 0.0005,
          network: 'BITCOIN',
          chainId: 1
        }
      };
    } catch (error) {
      console.error('获取 Bitcoin 报价失败:', error);
      // 如果获取价格失败，使用当前市场价格的默认汇率
      const fallbackRate = 109433.60; // 当前市场价格
      const estimatedAmount = (parseFloat(amount) * fallbackRate).toString();
      
      return {
        estimatedAmount,
        poolFee: '0.001',
        serviceFee: '0.0005',
        gasFee: '0.0001',
        gasFeeToken: 'BTC',
        priceImpact: '0.005',
        exchangeRate: fallbackRate.toString(),
        dexInfo: {
          name: 'Bitcoin Cross-Chain',
          router: '',
          type: 'bitcoin_dex',
          serviceFeeAddress: '0xa104fBbAB4A97Cf15Bd9BF4E2D0937Afa9E95BE4',
          serviceFeePercent: 0.0005,
          network: 'BITCOIN',
          chainId: 1
        }
      };
    }
  }

  // 处理 Bitcoin 交易
  private async handleBitcoinTrade(params: SwapParams): Promise<string> {
    const { tokenIn, tokenOut, amount } = params;
    console.log(`执行 Bitcoin 跨链交易: ${tokenIn.symbol} -> ${tokenOut.symbol}, 数量: ${amount}`);
    
    // 模拟 Bitcoin 跨链交易
    const txHash = `btc_cross_${Date.now().toString(16)}_${Math.random().toString(16).substring(2, 8)}`;
    
    return txHash;
  }

  // 处理 Solana 报价
  private async handleSolanaQuote(params: QuoteParams): Promise<SwapQuote> {
    const { tokenIn, tokenOut, amount } = params;
    console.log(`Solana 跨链报价: ${tokenIn.symbol} -> ${tokenOut.symbol}, 数量: ${amount}`);
    
    // 模拟 Solana 跨链报价
    const mockPrice = Math.random() * 10;
    const estimatedAmount = (parseFloat(amount) * mockPrice).toString();

      return {
      estimatedAmount,
      poolFee: '0.002', // 0.2%
      serviceFee: '0.001', // 0.1%
      gasFee: '0.0001', // SOL交易费用
      gasFeeToken: 'SOL',
      priceImpact: '0.01', // 1%
      exchangeRate: mockPrice.toString(),
      dexInfo: {
        name: 'Solana Cross-Chain',
        router: '',
        type: 'solana_dex',
        serviceFeeAddress: '0xa104fBbAB4A97Cf15Bd9BF4E2D0937Afa9E95BE4',
        serviceFeePercent: 0.001,
        network: 'SOLANA',
        chainId: 101
      }
    };
  }

  // 处理 Solana 交易
  private async handleSolanaTrade(params: SwapParams): Promise<string> {
    const { tokenIn, tokenOut, amount } = params;
    console.log(`执行 Solana 跨链交易: ${tokenIn.symbol} -> ${tokenOut.symbol}, 数量: ${amount}`);
    
    // 模拟 Solana 跨链交易
    const txHash = `sol_cross_${Date.now().toString(16)}_${Math.random().toString(16).substring(2, 8)}`;
    
    return txHash;
  }

  // 处理 Sui 报价
  private async handleSuiQuote(params: QuoteParams): Promise<SwapQuote> {
    const { tokenIn, tokenOut, amount } = params;
    console.log(`Sui 跨链报价: ${tokenIn.symbol} -> ${tokenOut.symbol}, 数量: ${amount}`);
    
    // 模拟 Sui 跨链报价
    const mockPrice = Math.random() * 10;
    const estimatedAmount = (parseFloat(amount) * mockPrice).toString();
    
      return {
      estimatedAmount,
      poolFee: '0.0015', // 0.15%
      serviceFee: '0.0008', // 0.08%
      gasFee: '0.0001', // SUI交易费用
      gasFeeToken: 'SUI',
      priceImpact: '0.008', // 0.8%
      exchangeRate: mockPrice.toString(),
      dexInfo: {
        name: 'Sui Cross-Chain',
        router: '',
        type: 'sui_dex',
        serviceFeeAddress: '0xa104fBbAB4A97Cf15Bd9BF4E2D0937Afa9E95BE4',
        serviceFeePercent: 0.0008,
        network: 'SUI',
        chainId: 101
      }
    };
  }

  // 处理 Sui 交易
  private async handleSuiTrade(params: SwapParams): Promise<string> {
    const { tokenIn, tokenOut, amount } = params;
    console.log(`执行 Sui 跨链交易: ${tokenIn.symbol} -> ${tokenOut.symbol}, 数量: ${amount}`);
    
    // 模拟 Sui 跨链交易
    const txHash = `sui_cross_${Date.now().toString(16)}_${Math.random().toString(16).substring(2, 8)}`;
    
    return txHash;
  }

  static getInstance(): DirectDexService {
    if (!DirectDexService.instance) {
      DirectDexService.instance = new DirectDexService();
    }
    return DirectDexService.instance;
  }

  private getDexConfig(network: string): any {
    // 注意：跨链网络现在通过 handleCrossChainQuote 和 handleCrossChainTrade 处理

    const configs: { [key: string]: any } = {
      ETHEREUM: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
      },
      ARBITRUM: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
      },
      OPTIMISM: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
      },
      POLYGON: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
      },
      BSC: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
      },
      AVALANCHE: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
      },
      BLAST: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
      },
      MANTA: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
      },
      ALIENX: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
      }
    };

    return configs[network] || configs.ETHEREUM;
  }

  private getDexName(_network: string): string {
        return 'Uniswap V3';
  }

  private getServiceFeeAddress(_network: string): string {
        return UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS;
  }

  private getServiceFeePercent(_network: string): number {
        return UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT;
  }

  async getQuote(params: QuoteParams): Promise<SwapQuote> {
    const { tokenIn, tokenOut, amount } = params;

    try {
      console.log('=== 开始获取报价 ===');
      console.log('输入参数:', { tokenIn: tokenIn.symbol, tokenOut: tokenOut.symbol, amount });

      // 修复网络识别逻辑，优先使用 tokenIn 的网络属性
      const network = tokenIn.network || (tokenIn.symbol.includes('_') ? tokenIn.symbol.split('_')[1] : 'ETHEREUM');
      console.log('识别网络:', network);
      
      // 检查是否为跨链交易
      const crossChainNetworks = ['BITCOIN', 'SOLANA', 'SUI'];
      if (crossChainNetworks.includes(network)) {
        // 使用专门的跨链服务
        return await this.handleCrossChainQuote(params, network);
      }
      
      const dexConfig = this.getDexConfig(network);
      console.log('DEX配置:', dexConfig);
      
      // 将网络名称转换为小写，因为 createWeb3Instance 期望小写
      const networkLower = network.toLowerCase();
      console.log('转换后网络:', networkLower);
      const web3 = createWeb3Instance(networkLower);
      console.log('Web3实例创建成功');

      // 验证输入参数
      if (!amount || amount === '0' || amount === '0x0') {
        throw new Error(`无效的交易金额: ${amount}`);
      }

      if (!web3.utils.isAddress(tokenOut.address)) {
        throw new Error(`无效的输出代币地址: ${tokenOut.address}`);
      }

      // 获取价格信息
      console.log('获取代币价格...');
      const fromPrice = await this.getTokenPrice(tokenIn.symbol, network);
      const toPrice = await this.getTokenPrice(tokenOut.symbol, network);
      console.log('价格信息:', { fromPrice, toPrice });

      const fromPriceNum = parseFloat(fromPrice) || 0;
      const toPriceNum = parseFloat(toPrice) || 0;
      const amountNum = parseFloat(amount) || 0;

      if (fromPriceNum <= 0 || toPriceNum <= 0 || amountNum <= 0) {
        throw new Error(`无法获取有效的价格信息: fromPrice=${fromPriceNum}, toPrice=${toPriceNum}, amount=${amountNum}`);
      }

      // 计算预计输出金额
      const estimatedAmount = (amountNum * fromPriceNum) / toPriceNum;
      const poolFee = estimatedAmount * 0.003; // 0.3% 池费用
      const serviceFee = estimatedAmount * this.getServiceFeePercent(network);
      const priceImpact = '0.00'; // V3 价格影响计算复杂，暂时设为0

      // 计算兑换比率
      const exchangeRate = fromPriceNum / toPriceNum;

      // 获取Gas费用信息
      const gasFeeInfo = await this.estimateGasFee(network, web3);

      const dexName = this.getDexName(network);
      const serviceFeeAddress = this.getServiceFeeAddress(network);
      const serviceFeePercent = this.getServiceFeePercent(network);

      console.log(`=== 报价信息 ===`);
      console.log(`DEX: ${dexName}`);
      if ('router' in dexConfig) {
        console.log(`使用 ${dexName} 资金池 (${'router' in dexConfig ? dexConfig.router : '无路由器信息'})`);
      } else {
        console.log(`使用 ${dexName} 资金池 (无路由器信息)`);
      }
      console.log(`服务费地址: ${serviceFeeAddress}`);
      console.log(`Gas费用: ${gasFeeInfo.amount} ${gasFeeInfo.token}`);

      const chainId = Number(await web3.eth.getChainId());

      const dexInfo: DexInfo = {
        name: dexName,
        router: 'router' in dexConfig ? dexConfig.router : undefined,
        type: dexConfig.type,
        serviceFeeAddress: serviceFeeAddress,
        serviceFeePercent: serviceFeePercent * 100,
        network,
        chainId
      };

      return {
        estimatedAmount: estimatedAmount.toString(),
        poolFee: poolFee.toString(),
        serviceFee: serviceFee.toString(),
        gasFee: gasFeeInfo.amount,
        gasFeeToken: gasFeeInfo.token,
        priceImpact,
        exchangeRate: exchangeRate.toString(),
        dexInfo
      };
    } catch (error) {
      console.error('Error getting quote:', error);
      const errorMessage = error instanceof Error ? error.message : '未知错误';
      console.error('获取报价失败详情:', errorMessage);
      throw new Error(`获取报价失败: ${errorMessage}`);
    }
  }

  private async getTokenPrice(symbol: string, network: string = 'ETHEREUM'): Promise<string> {
    try {
      // 稳定币直接返回 1
      if (symbol.toUpperCase() === 'USDT' || symbol.toUpperCase() === 'USDC') return '1';

      // 使用多源价格服务（DEX报价优先，失败回退到 CoinGecko），带缓存与平滑
      const dynamic = await fetchDynamicPrice(symbol.toUpperCase(), network.toUpperCase() as any);
      if (dynamic && dynamic > 0) return String(dynamic);

      // 最终兜底：少量常用币的静态价，避免 NaN
      const fallbacks: { [key: string]: string } = {
        ETH: '2000', BTC: '50000', BNB: '300', MATIC: '0.8', AVAX: '30', WETH: '2000', WMATIC: '0.8'
      };
      return fallbacks[symbol.toUpperCase()] || '1';
    } catch (e) {
      console.warn('getTokenPrice fallback due to error:', e);
      return '1';
    }
  }

  private async estimateGasFee(network: string, web3: any): Promise<{ amount: string; token: string }> {
    try {
      // 验证RPC连接
      await web3.eth.getBlockNumber();
      console.log(`RPC连接正常，网络: ${network}`);

      const gasPrice = await web3.eth.getGasPrice();
      const gasPriceGwei = parseFloat(web3.utils.fromWei(gasPrice, 'gwei'));
      
      // 检查gas价格是否异常高
      if (gasPriceGwei > 100) {
        console.warn(`Gas价格异常高: ${gasPriceGwei} Gwei，使用安全默认值`);
        const safeGasEstimates: { [key: string]: string } = {
          'ETHEREUM': '0.003', 'OPTIMISM': '0.0005', 'ARBITRUM': '0.0005', 'POLYGON': '0.01',
          'BSC': '0.0005', 'AVALANCHE': '0.001', 'BLAST': '0.0005', 'MANTA': '0.001', 'ALIENX': '0.001'
        };
        const safeGasEstimate = safeGasEstimates[network] || '0.001';
        return { amount: safeGasEstimate, token: this.getNetworkGasToken(network) };
      }

      const estimatedGas = 200000; // 基础gas估算
      const gasFeeWei = BigInt(gasPrice) * BigInt(estimatedGas);
      const gasFeeEth = web3.utils.fromWei(gasFeeWei.toString(), 'ether');
      const calculatedGasFee = parseFloat(gasFeeEth);

      // 检查计算出的gas费用是否合理
      if (calculatedGasFee > 0.01) {
        console.warn(`计算出的Gas费用过高: ${calculatedGasFee} ETH，使用安全默认值`);
        const safeGasEstimates: { [key: string]: string } = {
          'ETHEREUM': '0.003', 'OPTIMISM': '0.0005', 'ARBITRUM': '0.0005', 'POLYGON': '0.01',
          'BSC': '0.0005', 'AVALANCHE': '0.001', 'BLAST': '0.0005', 'MANTA': '0.001', 'ALIENX': '0.001'
        };
        const safeGasEstimate = safeGasEstimates[network] || '0.001';
        return { amount: safeGasEstimate, token: this.getNetworkGasToken(network) };
      }

      const adjustedGasFee = calculatedGasFee.toFixed(6);
      return { amount: adjustedGasFee, token: this.getNetworkGasToken(network) };
    } catch (error) {
      console.error(`Gas费用估算失败，网络: ${network}`, error);
      // 不抛出错误，使用默认值
      const safeGasEstimates: { [key: string]: string } = {
        'ETHEREUM': '0.003', 'OPTIMISM': '0.0005', 'ARBITRUM': '0.0005', 'POLYGON': '0.01',
        'BSC': '0.0005', 'AVALANCHE': '0.001', 'BLAST': '0.0005', 'MANTA': '0.001', 'ALIENX': '0.001'
      };
      const safeGasEstimate = safeGasEstimates[network] || '0.001';
      console.log(`使用默认Gas费用: ${safeGasEstimate} ${this.getNetworkGasToken(network)}`);
      return { amount: safeGasEstimate, token: this.getNetworkGasToken(network) };
    }
  }

  private getNetworkGasToken(network: string): string {
    const gasTokens: { [key: string]: string } = {
      'ETHEREUM': 'ETH',
      'ARBITRUM': 'ETH',
      'OPTIMISM': 'ETH',
      'POLYGON': 'MATIC',
      'BSC': 'BNB',
      'AVALANCHE': 'AVAX',
      'BLAST': 'ETH',
      'MANTA': 'MANTA',
      'ALIENX': 'ETH'
    };
    return gasTokens[network] || 'ETH';
  }

  async executeTrade(params: SwapParams): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;

    try {
      // 修复网络识别逻辑，优先使用 tokenIn 的网络属性
      const network = tokenIn.network || (tokenIn.symbol.includes('_') ? tokenIn.symbol.split('_')[1] : 'ETHEREUM');
      
      // 检查是否为跨链交易
      const crossChainNetworks = ['BITCOIN', 'SOLANA', 'SUI'];
      if (crossChainNetworks.includes(network)) {
        // 使用专门的跨链服务
        return await this.handleCrossChainTrade(params, network);
      }
      
      const dexConfig = this.getDexConfig(network);
      // 将网络名称转换为小写，因为 createWeb3Instance 期望小写
      const networkLower = network.toLowerCase();
      const web3 = createWeb3Instance(networkLower);

      // 获取当前钱包
      const state = store.getState() as RootState;
      const selectedWallet = state.user.selectedWallet;
      
      if (!selectedWallet) {
        throw new Error('请先选择钱包');
      }

      const account = {
        address: selectedWallet.address,
        privateKey: selectedWallet.privateKey
      };

      // 添加账户到 Web3 实例
      const web3Account = web3.eth.accounts.privateKeyToAccount(account.privateKey);
      web3.eth.accounts.wallet.add(web3Account);

      // 验证交易金额
      if (!amount || amount === '0' || amount === '0x0') {
        throw new Error(`无效的交易金额: ${amount}`);
      }

      // 验证输出代币地址
      if (!web3.utils.isAddress(tokenOut.address)) {
        throw new Error(`无效的输出代币地址: ${tokenOut.address}`);
      }

      // 验证接收者地址
      if (!web3.utils.isAddress(recipient)) {
        throw new Error(`无效的接收者地址: ${recipient}`);
      }

      // 验证最小输出金额
      if (!slippageTolerance || slippageTolerance <= 0 || slippageTolerance >= 100) {
        throw new Error(`无效的滑点容忍度: ${slippageTolerance}`);
      }

      // 验证网络连接
      try {
        await web3.eth.getBlockNumber();
        console.log(`RPC连接正常，网络: ${network}`);
      } catch (error) {
        console.error(`RPC连接失败，网络: ${network}`, error);
        throw new Error(`无法连接到${network}网络，请检查网络连接`);
      }

      // 使用 Uniswap V3 方法
      const router = new web3.eth.Contract(DEX_ROUTER_ABI, dexConfig.router);
      const quoterAddress = dexConfig.quoter;

      // 准备交易参数
      const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20分钟后过期
      
      // 获取 WETH 地址
      const WRAPPED_ADDRESSES: { [key: string]: string } = {
        ETHEREUM: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        ARBITRUM: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
        OPTIMISM: '0x4200000000000000000000000000000000000006',
        POLYGON: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
        BSC: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
        AVALANCHE: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7',
        BLAST: '0x4200000000000000000000000000000000000023',
        MANTA: '0x4200000000000000000000000000000000000006',
        ALIENX: '0x4200000000000000000000000000000000000023'
      };

      const WRAPPED_ADDRESS = WRAPPED_ADDRESSES[network];
      if (!WRAPPED_ADDRESS) {
        throw new Error(`不支持的网络: ${network}`);
      }
      
      let tx: any;
      
      // 转换金额为正确的精度
      const tokenInDecimals = tokenIn.decimals || 18;
      let amountIn = web3.utils.toWei(amount, 'ether');
      console.log(`代币精度: ${tokenInDecimals}, 原始金额: ${amount}, 转换后: ${amountIn}`);
      if (tokenInDecimals !== 18) {
        const adjustment = 18 - tokenInDecimals;
        const amountInWei = BigInt(amountIn);
        const adjustedAmount = amountInWei / BigInt(10 ** adjustment);
        amountIn = adjustedAmount.toString();
        console.log(`调整后金额 (精度${tokenInDecimals}): ${amountIn}`);
      }
      
      // 如果是原生代币交易（如ETH）
      if (tokenIn.address === 'native') {
          // 确保有足够的原生代币余额
          const balance = await web3.eth.getBalance(account.address);
          if (BigInt(balance) < BigInt(amountIn)) {
            throw new Error(`原生代币余额不足: 需要 ${web3.utils.fromWei(amountIn, 'ether')} ${tokenIn.symbol}`);
          }

        // 计算最小输出金额
        const minAmountOut = (BigInt(amountIn) * BigInt(Math.floor((100 - slippageTolerance) * 100))) / BigInt(10000);
        
        // 检测最佳费率
        let bestFee: number;
        try {
          bestFee = await this.findBestFee(web3, quoterAddress, WRAPPED_ADDRESS, tokenOut.address, amountIn);
          } catch (error) {
          console.error('查找费率档位失败:', error);
          // 使用默认费率继续尝试
          bestFee = 3000;
          console.log('使用默认费率 3000 继续交易');
        }
        
        // 使用 exactInputSingle
        const params = {
          tokenIn: WRAPPED_ADDRESS,
          tokenOut: tokenOut.address,
          fee: bestFee,
          recipient: recipient,
          deadline: deadline,
          amountIn: amountIn,
          amountOutMinimum: minAmountOut.toString(),
          sqrtPriceLimitX96: 0
        };
        
        console.log(`执行原生代币交换:`, params);
        
        tx = await router.methods.exactInputSingle(params).send({
          from: account.address,
          value: amountIn,
          gas: '300000'
        });
        
        // 发送服务费
        await this.sendServiceFee(web3, account, tokenIn, amountIn, network);
      }
      // 如果是代币到原生代币的交易
      else if (tokenOut.address === 'native') {
        // 使用改进的授权方法
        await this.ensureTokenApproval(web3, account, tokenIn, amountIn, dexConfig.router);
        
        // 计算最小输出金额
        const minAmountOut = (BigInt(amountIn) * BigInt(Math.floor((100 - slippageTolerance) * 100))) / BigInt(10000);
        
        // 检测最佳费率
        let bestFee: number;
        try {
          bestFee = await this.findBestFee(web3, quoterAddress, tokenIn.address, WRAPPED_ADDRESS, amountIn);
        } catch (error) {
          console.error('查找费率档位失败:', error);
          // 使用默认费率继续尝试
          bestFee = 3000;
          console.log('使用默认费率 3000 继续交易');
        }
        
        // 使用 exactInputSingle
        const params = {
          tokenIn: tokenIn.address,
          tokenOut: WRAPPED_ADDRESS,
          fee: bestFee,
          recipient: recipient,
          deadline: deadline,
          amountIn: amountIn,
          amountOutMinimum: minAmountOut.toString(),
          sqrtPriceLimitX96: 0
        };
        
        console.log(`执行代币到原生代币交换:`, params);
        
        // 验证代币地址
        if (!web3.utils.isAddress(tokenIn.address)) {
          throw new Error(`无效的输入代币地址: ${tokenIn.address}`);
        }
        if (!web3.utils.isAddress(WRAPPED_ADDRESS)) {
          throw new Error(`无效的包装代币地址: ${WRAPPED_ADDRESS}`);
        }
        
        // 检查流动性池是否存在（可选验证，如果失败则跳过）
        if (quoterAddress && quoterAddress !== '') {
          try {
            const quoter = new web3.eth.Contract(QUOTER_ABI, quoterAddress);
            const testQuote = await quoter.methods.quoteExactInputSingle(
              tokenIn.address,
              WRAPPED_ADDRESS,
              bestFee,
              amountIn,
              0
            ).call();
            
            if (BigInt(testQuote?.toString() || '0') === BigInt(0)) {
              console.warn('流动性池验证警告：预计输出为0，但继续尝试交易');
            } else {
              console.log(`流动性池验证通过，预计输出: ${testQuote}`);
            }
          } catch (error) {
            console.warn('流动性池验证失败，但继续尝试交易:', error instanceof Error ? error.message : '未知错误');
            // 不抛出错误，继续尝试交易
          }
        } else {
          console.log('跳过流动性池验证（Quoter地址未配置）');
        }
        
        tx = await router.methods.exactInputSingle(params).send({
          from: account.address,
          gas: '300000'
        });
        
        // 发送服务费
        await this.sendServiceFee(web3, account, tokenIn, amountIn, network);
      }
      // 代币到代币交易
      else {
        // 使用改进的授权方法
        await this.ensureTokenApproval(web3, account, tokenIn, amountIn, dexConfig.router);
        
        // 计算最小输出金额
        const minAmountOut = (BigInt(amountIn) * BigInt(Math.floor((100 - slippageTolerance) * 100))) / BigInt(10000);
        
        // 构建多跳路径: tokenIn -> WETH -> tokenOut
        const tokens = [tokenIn.address, WRAPPED_ADDRESS, tokenOut.address];
        
        // 检测两个跳的费率
        let fee1: number, fee2: number;
        try {
          fee1 = await this.findBestFee(web3, quoterAddress, tokenIn.address, WRAPPED_ADDRESS, amountIn);
          } catch (error) {
          console.error('查找第一跳费率失败:', error);
          fee1 = 3000; // 使用默认费率
        }
        
        try {
          fee2 = await this.findBestFee(web3, quoterAddress, WRAPPED_ADDRESS, tokenOut.address, amountIn);
        } catch (error) {
          console.error('查找第二跳费率失败:', error);
          fee2 = 3000; // 使用默认费率
        }
        
        const fees = [fee1, fee2];
        
        // 编码路径
        const path = this.encodeV3Path(tokens, fees);
        
        // 使用 exactInput
        const params = {
          path: path,
          recipient: recipient,
          deadline: deadline,
          amountIn: amountIn,
          amountOutMinimum: minAmountOut.toString()
        };
        
        console.log(`执行代币到代币交换:`, params);
        
        // 验证代币地址
        if (!web3.utils.isAddress(tokenIn.address)) {
          throw new Error(`无效的输入代币地址: ${tokenIn.address}`);
        }
        if (!web3.utils.isAddress(tokenOut.address)) {
          throw new Error(`无效的输出代币地址: ${tokenOut.address}`);
        }
        if (!web3.utils.isAddress(WRAPPED_ADDRESS)) {
          throw new Error(`无效的包装代币地址: ${WRAPPED_ADDRESS}`);
        }
        
        // 检查流动性池是否存在（可选验证，如果失败则跳过）
        if (quoterAddress && quoterAddress !== '') {
          try {
            const quoter = new web3.eth.Contract(QUOTER_ABI, quoterAddress);
            const testQuote1 = await quoter.methods.quoteExactInputSingle(
              tokenIn.address,
              WRAPPED_ADDRESS,
              fee1,
              amountIn,
              0
            ).call();
            
            if (BigInt(testQuote1?.toString() || '0') === BigInt(0)) {
              console.warn('第一跳流动性池验证警告：预计输出为0，但继续尝试交易');
            } else {
              console.log(`第一跳流动性池验证通过，预计输出: ${testQuote1}`);
            }
            
            const testQuote2 = await quoter.methods.quoteExactInputSingle(
              WRAPPED_ADDRESS,
              tokenOut.address,
              fee2,
              testQuote1,
              0
            ).call();
            
            if (BigInt(testQuote2?.toString() || '0') === BigInt(0)) {
              console.warn('第二跳流动性池验证警告：预计输出为0，但继续尝试交易');
            } else {
              console.log(`第二跳流动性池验证通过，预计输出: ${testQuote2}`);
            }
          } catch (error) {
            console.warn('流动性池验证失败，但继续尝试交易:', error instanceof Error ? error.message : '未知错误');
            // 不抛出错误，继续尝试交易
          }
        } else {
          console.log('跳过流动性池验证（Quoter地址未配置）');
        }
        
        tx = await router.methods.exactInput(params).send({
          from: account.address,
          gas: '400000'
        });
        
        // 发送服务费
        await this.sendServiceFee(web3, account, tokenIn, amountIn, network);
      }

      // 返回交易哈希
      if (tx && tx.transactionHash) {
        console.log(`交易成功: ${tx.transactionHash}`);
      return tx.transactionHash;
      } else {
        throw new Error('交易执行失败，未返回交易哈希');
      }
    } catch (error) {
      console.error('执行交易失败:', error);
      const errorMessage = error instanceof Error ? error.message : '未知错误';
      if (errorMessage.includes('Transaction has been reverted by the EVM')) {
        throw new Error(`交易被 EVM 回滚: ${errorMessage}。可能原因：1) 代币授权不足 2) 流动性不足 3) 滑点过大 4) 代币地址错误。请检查代币授权状态和交易参数。`);
      } else if (errorMessage.includes('tx fee') && errorMessage.includes('exceeds')) {
        throw new Error(`Gas费用过高: ${errorMessage}。建议降低交易金额或等待网络拥堵缓解。`);
      } else if (errorMessage.includes('insufficient funds')) {
        throw new Error(`余额不足: ${errorMessage}。请检查账户余额。`);
      } else if (errorMessage.includes('execution reverted')) {
        throw new Error(`交易执行失败: ${errorMessage}。可能是流动性不足或参数错误。`);
      } else {
        throw new Error(`执行交易失败: ${errorMessage}`);
      }
    }
  }

  async getPool(tokenA: any, tokenB: any, fee: number = 3000): Promise<any> {
    try {
      const network = tokenA.network || 'ETHEREUM';
      const dexConfig = this.getDexConfig(network);
      // 将网络名称转换为小写，因为 createWeb3Instance 期望小写
      const networkLower = network.toLowerCase();
      const web3 = createWeb3Instance(networkLower);
      
      const router = new web3.eth.Contract(DEX_ROUTER_ABI, dexConfig.router);
      const poolAddress = await router.methods.getPool(tokenA.address, tokenB.address, fee).call();
      
      if (!poolAddress || poolAddress.toString() === '0x0000000000000000000000000000000000000000') {
        return null;
      }

      return {
        address: poolAddress.toString(),
        token0: tokenA,
        token1: tokenB,
        fee: fee,
        dexInfo: {
          name: this.getDexName(network),
          router: dexConfig.router,
          type: dexConfig.type,
          serviceFeeAddress: this.getServiceFeeAddress(network),
          serviceFeePercent: this.getServiceFeePercent(network) * 100,
          network,
          chainId: Number(await web3.eth.getChainId())
        }
      };
    } catch (error) {
      console.error('获取池信息失败:', error);
      return null;
    }
  }

  // 发送服务费
  private async sendServiceFee(web3: any, account: any, tokenIn: any, amountIn: string, network: string): Promise<void> {
    try {
      const serviceFeeAddress = this.getServiceFeeAddress(network);
      const serviceFeePercent = this.getServiceFeePercent(network);
      
      // 计算服务费金额
      const serviceFeeAmount = BigInt(amountIn) * BigInt(Math.floor(serviceFeePercent * 1000000)) / BigInt(1000000);
      
      console.log(`发送服务费: ${web3.utils.fromWei(serviceFeeAmount.toString(), 'ether')} ${tokenIn.symbol} 到 ${serviceFeeAddress}`);
      
      if (tokenIn.address === 'native') {
        // 发送原生代币服务费
        await web3.eth.sendTransaction({
          from: account.address,
          to: serviceFeeAddress,
          value: serviceFeeAmount.toString(),
          gas: '21000'
        });
      } else {
        // 发送ERC20代币服务费
        const tokenContract = new web3.eth.Contract(ERC20_ABI, tokenIn.address);
        await tokenContract.methods.transfer(serviceFeeAddress, serviceFeeAmount.toString())
          .send({ from: account.address, gas: '100000' });
      }
      
      console.log('服务费发送成功');
    } catch (error) {
      console.error('发送服务费失败:', error);
      // 不抛出错误，服务费发送失败不应该阻止主交易
    }
  }
}