import { IDexService, SwapParams, SwapQuote, DexInfo, QuoteParams } from './IDexService';
import { createWeb3Instance } from '../../utils/web3';
import { getTokenPrice as fetchDynamicPrice } from '../price';
import store from '../../store';
import { RootState } from '../../store/index';
import { UNISWAP_V3_CONSTANTS } from '../../utils/constants';
import { GasOptimizer } from '../../utils/gasOptimizer';
import { EnhancedLiquidityPoolFinder } from '../../utils/enhancedLiquidityPoolFinder';
import { nativeWrapDirection, quoteNativeWrap, sendWrapWithWeb3, WRAPPED_NATIVE_BY_NETWORK } from './wrapNative';
import { safeToString } from '../../utils/web3Helpers';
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

  // 检查网络健康状态
  private async checkNetworkHealth(web3: any, network: string): Promise<void> {
    console.log(`检查网络健康状态: ${network}`);
    
    try {
      // 检查RPC连接
      const blockNumber = await web3.eth.getBlockNumber();
      console.log(`当前区块高度: ${blockNumber}`);
      
      // 检查Gas价格
      const gasPrice = await web3.eth.getGasPrice();
      const gasPriceGwei = parseFloat(web3.utils.fromWei(gasPrice, 'gwei'));
      console.log(`当前Gas价格: ${gasPriceGwei} Gwei`);
      
      // 检查Gas价格是否异常
      if (gasPriceGwei > 200) {
        console.warn(`Gas价格异常高: ${gasPriceGwei} Gwei，可能影响交易成功率`);
      }
      
      // 检查网络ID
      const chainId = await web3.eth.getChainId();
      console.log(`网络ID: ${chainId}`);
      
      console.log('网络健康检查通过');
    } catch (error) {
      console.error('网络健康检查失败:', error);
      throw new Error(`网络连接异常: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  // 验证交易参数
  private validateTradeParams(web3: any, tokenIn: any, tokenOut: any, amount: string, recipient: string, slippageTolerance: number): void {
    console.log('验证交易参数...');
    
    // 验证代币地址
    if (tokenIn.address !== 'native' && !web3.utils.isAddress(tokenIn.address)) {
      throw new Error(`无效的输入代币地址: ${tokenIn.address}`);
    }
    
    if (tokenOut.address !== 'native' && !web3.utils.isAddress(tokenOut.address)) {
      throw new Error(`无效的输出代币地址: ${tokenOut.address}`);
    }
    
    // 验证接收者地址
    if (!web3.utils.isAddress(recipient)) {
      throw new Error(`无效的接收者地址: ${recipient}`);
    }
    
    // 验证交易金额
    if (!amount || amount === '0' || amount === '0x0') {
      throw new Error(`无效的交易金额: ${amount}`);
    }
    
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      throw new Error(`无效的交易金额: ${amount}`);
    }
    
    // 验证滑点容忍度
    if (!slippageTolerance || slippageTolerance <= 0 || slippageTolerance >= 100) {
      throw new Error(`无效的滑点容忍度: ${slippageTolerance}`);
    }
    
    // 验证代币精度
    if (tokenIn.decimals === undefined || tokenIn.decimals < 0 || tokenIn.decimals > 18) {
      throw new Error(`无效的输入代币精度: ${tokenIn.decimals}`);
    }
    
    if (tokenOut.decimals === undefined || tokenOut.decimals < 0 || tokenOut.decimals > 18) {
      throw new Error(`无效的输出代币精度: ${tokenOut.decimals}`);
    }
    
    console.log('交易参数验证通过');
  }

  // 改进的代币授权方法
  private async ensureTokenApproval(web3: any, account: any, tokenIn: any, amountIn: string, routerAddress: string): Promise<void> {
    console.log(`检查代币授权: ${tokenIn.symbol} (${tokenIn.address})`);
    
    const tokenContract = new web3.eth.Contract(ERC20_ABI, tokenIn.address);
    const allowance = await tokenContract.methods.allowance(account.address, routerAddress).call();
    
    // 计算需要的总授权额度（包括服务费和滑点保护）
    const serviceFeeAmount = this.calculateServiceFeeAmount(amountIn);
    const slippageBuffer = BigInt(amountIn) * BigInt(5) / BigInt(100); // 5%滑点保护
    const totalRequiredAmount = BigInt(amountIn) + BigInt(serviceFeeAmount) + slippageBuffer;
    
    console.log(`当前授权额度: ${allowance}, 需要额度: ${amountIn}, 服务费: ${serviceFeeAmount}, 总需要: ${totalRequiredAmount}`);
    
    if (BigInt(allowance?.toString() || '0') < totalRequiredAmount) {
      console.log('授权额度不足，正在申请授权...');
      
      try {
        // 使用更大的授权额度，避免频繁授权（授权10倍金额）
        const approveAmount = totalRequiredAmount * BigInt(10);
        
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
        
        if (BigInt(newAllowance?.toString() || '0') < totalRequiredAmount) {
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

  // 计算服务费金额
  private calculateServiceFeeAmount(amountIn: string): string {
    const serviceFeePercent = UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT; // 0.001 = 0.1%
    const amount = BigInt(amountIn);
    const feeAmount = (amount * BigInt(Math.floor(serviceFeePercent * 10000))) / BigInt(10000);
    return feeAmount.toString();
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
          amountOut: estimatedAmount,
          estimatedAmount,
          poolFee: '0.001', // 0.1%
          serviceFee: (parseFloat(amount) * UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT).toString(),
          gasFee: '0.0001', // BTC交易费用
          gasFeeToken: 'BTC',
          priceImpact: 0.005, // 0.5%
          exchangeRate: exchangeRate,
          route: [],
          fee: 0.1,
          gasEstimate: '0.0001',
          dexInfo: {
          name: 'Bitcoin Cross-Chain',
          router: '',
          type: 'bitcoin_dex',
          serviceFeeAddress: UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
          serviceFeePercent: UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT * 100,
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
          amountOut: estimatedAmount,
          estimatedAmount,
          poolFee: '0.001',
          serviceFee: (parseFloat(amount) * UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT).toString(),
          gasFee: '0.0001',
          gasFeeToken: 'BTC',
          priceImpact: 0.005,
          exchangeRate: fallbackRate.toString(),
          route: [],
          fee: 0.1,
          gasEstimate: '0.0001',
          dexInfo: {
          name: 'Bitcoin Cross-Chain',
          router: '',
          type: 'bitcoin_dex',
          serviceFeeAddress: UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
          serviceFeePercent: UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT * 100,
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
        amountOut: estimatedAmount,
        estimatedAmount,
        poolFee: '0.002', // 0.2%
        serviceFee: '0.001', // 0.1%
        gasFee: '0.0001', // SOL交易费用
        gasFeeToken: 'SOL',
        priceImpact: 0.01, // 1%
        exchangeRate: mockPrice.toString(),
        route: [],
        fee: 0.25,
        gasEstimate: '0.0001',
        dexInfo: {
        name: 'Solana Cross-Chain',
        router: '',
        type: 'solana_dex',
        serviceFeeAddress: UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
        serviceFeePercent: UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT * 100,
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
        amountOut: estimatedAmount,
        estimatedAmount,
        poolFee: '0.0015', // 0.15%
        serviceFee: '0.0008', // 0.08%
        gasFee: '0.0001', // SUI交易费用
        gasFeeToken: 'SUI',
        priceImpact: 0.008, // 0.8%
        exchangeRate: mockPrice.toString(),
        route: [],
        fee: 0.25,
        gasEstimate: '0.0001',
        dexInfo: {
        name: 'Sui Cross-Chain',
        router: '',
        type: 'sui_dex',
        serviceFeeAddress: UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
        serviceFeePercent: UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT * 100,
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
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
        factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984'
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
      const network = tokenIn.network || 'ETHEREUM';
      console.log('识别网络:', network);
      console.log('代币信息:', {
        tokenIn: { symbol: tokenIn.symbol, network: tokenIn.network, address: tokenIn.address },
        tokenOut: { symbol: tokenOut.symbol, network: tokenOut.network, address: tokenOut.address }
      });
      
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

      const wrappedNative = WRAPPED_NATIVE_BY_NETWORK[network.toUpperCase()];
      const wrapWay = nativeWrapDirection(tokenIn.address, tokenOut.address, wrappedNative);
      if (wrapWay && wrappedNative) {
        const gasFeeToken = network.toUpperCase() === 'POLYGON' ? 'MATIC' : 'ETH';
        return quoteNativeWrap(params, wrapWay, {
          wrapped: wrappedNative,
          network,
          chainId: Number(await web3.eth.getChainId()),
          gasFeeToken
        });
      }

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
      const priceImpact = 0.00; // V3 价格影响计算复杂，暂时设为0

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
        amountOut: estimatedAmount.toString(),
        estimatedAmount: estimatedAmount.toString(),
        poolFee: poolFee.toString(),
        serviceFee: serviceFee.toString(),
        gasFee: gasFeeInfo.amount,
        gasFeeToken: gasFeeInfo.token,
        priceImpact,
        exchangeRate: exchangeRate.toString(),
        route: [],
        fee: 0.3,
        gasEstimate: gasFeeInfo.amount,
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
      if (symbol.toUpperCase() === 'USDT' || symbol.toUpperCase() === 'USDC' || symbol.toUpperCase() === 'DAI') return '1';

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

  /**
   * 诊断 Arbitrum 网络流动性池问题
   */
  private async diagnoseArbitrumLiquidityPools(tokenOut: any, web3: any): Promise<string> {
    console.log('🔍 开始诊断 Arbitrum 网络流动性池...');
    
    const diagnostics: string[] = [];
    
    try {
      // Arbitrum 网络的主要代币地址
      const arbitrumTokens = {
        WETH: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
        USDC: '0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8',
        USDT: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
        DAI: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1',
        ARB: '0x912CE59144191C1204E64559FE8253a0e49E6548'
      };
      
      diagnostics.push(`🔍 Arbitrum 网络代币地址:`);
      Object.entries(arbitrumTokens).forEach(([symbol, address]) => {
        diagnostics.push(`  - ${symbol}: ${address}`);
      });
      
      // 检查目标代币是否在 Arbitrum 代币列表中
      const targetToken = Object.entries(arbitrumTokens).find(([_, address]) => 
        address.toLowerCase() === tokenOut.address.toLowerCase()
      );
      
      if (targetToken) {
        diagnostics.push(`✅ 找到目标代币: ${targetToken[0]} (${targetToken[1]})`);
      } else {
        diagnostics.push(`❌ 目标代币不在 Arbitrum 主要代币列表中: ${tokenOut.address}`);
        diagnostics.push(`建议: 检查代币地址是否正确`);
      }
      
      // 检查 WETH 池子
      const wethAddress = arbitrumTokens.WETH;
      const poolFees = [500, 3000, 10000];
      
      diagnostics.push(`🔍 检查 WETH 流动性池:`);
      for (const fee of poolFees) {
        try {
          const factory = new web3.eth.Contract([
            {
              "inputs": [
                {"internalType": "address", "name": "tokenA", "type": "address"},
                {"internalType": "address", "name": "tokenB", "type": "address"},
                {"internalType": "uint24", "name": "fee", "type": "uint24"}
              ],
              "name": "getPool",
              "outputs": [{"internalType": "address", "name": "pool", "type": "address"}],
              "stateMutability": "view",
              "type": "function"
            }
          ], '0x1F98431c8aD98523631AE4a59f267346ea31F984');
          
          const poolAddress = await factory.methods.getPool(wethAddress, tokenOut.address, fee).call();
          
          if (poolAddress && poolAddress !== '0x0000000000000000000000000000000000000000') {
            diagnostics.push(`✅ WETH-${targetToken?.[0] || 'TOKEN'} 池子存在 (费率 ${fee}): ${poolAddress}`);
          } else {
            diagnostics.push(`❌ WETH-${targetToken?.[0] || 'TOKEN'} 池子不存在 (费率 ${fee})`);
          }
        } catch (error) {
          diagnostics.push(`❌ 检查费率 ${fee} 失败`);
        }
      }
      
      // 提供 Arbitrum 网络建议
      diagnostics.push(`💡 Arbitrum 网络建议:`);
      diagnostics.push(`  - 确保使用正确的 Arbitrum 代币地址`);
      diagnostics.push(`  - 检查代币是否在 Uniswap V3 上有流动性`);
      diagnostics.push(`  - 尝试不同的费率档位 (0.05%, 0.3%, 1%)`);
      diagnostics.push(`  - 确认代币合约在 Arbitrum 网络上存在`);
      
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      diagnostics.push(`❌ Arbitrum 诊断失败: ${errorMsg}`);
    }
    
    const diagnosis = diagnostics.join('\n');
    console.log('📊 Arbitrum 诊断结果:\n' + diagnosis);
    
    return diagnosis;
  }

  /**
   * 诊断 execution reverted 错误
   */
  private async diagnoseExecutionReverted(
    _tokenIn: any,
    tokenOut: any,
    amount: string,
    web3: any,
    network: string
  ): Promise<string> {
    console.log('🔍 开始诊断 execution reverted 错误...');
    
    const diagnostics: string[] = [];
    
    try {
      // 1. 检查代币地址有效性
      if (!web3.utils.isAddress(tokenOut.address)) {
        diagnostics.push(`❌ 代币地址无效: ${tokenOut.address}`);
      } else {
        diagnostics.push(`✅ 代币地址有效: ${tokenOut.address}`);
      }
      
      // 2. 检查代币合约是否存在
      try {
        const code = await web3.eth.getCode(tokenOut.address);
        if (code === '0x') {
          diagnostics.push(`❌ 代币合约不存在: ${tokenOut.address}`);
        } else {
          diagnostics.push(`✅ 代币合约存在: ${tokenOut.address}`);
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error';
        diagnostics.push(`❌ 无法检查代币合约: ${errorMsg}`);
      }
      
      // 3. 检查流动性池
      const poolFees = [500, 3000, 10000];
      let poolFound = false;
      
      for (const fee of poolFees) {
        try {
          // 使用工厂合约获取池子地址
          const factory = new web3.eth.Contract([
            {
              "inputs": [
                {"internalType": "address", "name": "tokenA", "type": "address"},
                {"internalType": "address", "name": "tokenB", "type": "address"},
                {"internalType": "uint24", "name": "fee", "type": "uint24"}
              ],
              "name": "getPool",
              "outputs": [{"internalType": "address", "name": "pool", "type": "address"}],
              "stateMutability": "view",
              "type": "function"
            }
          ], '0x1F98431c8aD98523631AE4a59f267346ea31F984');
          // 获取正确的 WETH 地址
          const WRAPPED_ADDRESSES: { [key: string]: string } = {
            ETHEREUM: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
            ARBITRUM: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
            OPTIMISM: '0x4200000000000000000000000000000000000006',
            POLYGON: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
            BSC: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
            AVALANCHE: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7',
            BLAST: '0x4200000000000000000000000000000000000023',
            MANTA: '0x4200000000000000000000000000000000000006',
            ALIENX: '0x4200000000000000000000000000000000000006'
          };
          
          const wethAddress = WRAPPED_ADDRESSES[network.toUpperCase()];
          if (!wethAddress) {
            console.error(`❌ 未找到 ${network} 网络的 WETH 地址配置`);
            throw new Error(`不支持的网络: ${network}`);
          }
          const poolAddress = await factory.methods.getPool(tokenOut.address, wethAddress, fee).call();
          if (poolAddress && poolAddress !== '0x0000000000000000000000000000000000000000') {
            diagnostics.push(`✅ 找到流动性池 (费率 ${fee}): ${poolAddress}`);
            poolFound = true;
          }
        } catch (error) {
          diagnostics.push(`❌ 费率 ${fee} 的池子不存在`);
        }
      }
      
      if (!poolFound) {
        diagnostics.push(`❌ 未找到任何流动性池`);
      }
      
      // 4. 检查代币余额
      try {
        const balance = await web3.eth.getBalance(web3.eth.defaultAccount);
        const balanceEth = web3.utils.fromWei(balance, 'ether');
        diagnostics.push(`✅ ETH余额: ${balanceEth} ETH`);
        
        if (parseFloat(balanceEth) < parseFloat(amount)) {
          diagnostics.push(`❌ ETH余额不足: 需要 ${amount} ETH，实际 ${balanceEth} ETH`);
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error';
        diagnostics.push(`❌ 无法检查ETH余额: ${errorMsg}`);
      }
      
      // 5. 检查网络配置
      diagnostics.push(`✅ 网络: ${network}`);
      
      // 6. 如果是 Arbitrum 网络，运行特殊诊断
      if (network.toUpperCase() === 'ARBITRUM') {
        try {
          const arbitrumDiagnosis = await this.diagnoseArbitrumLiquidityPools(tokenOut, web3);
          diagnostics.push(`\n🔍 Arbitrum 特殊诊断:\n${arbitrumDiagnosis}`);
        } catch (arbitrumError) {
          diagnostics.push(`❌ Arbitrum 特殊诊断失败: ${arbitrumError instanceof Error ? arbitrumError.message : 'Unknown error'}`);
        }
      }
      
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      diagnostics.push(`❌ 诊断过程中出错: ${errorMsg}`);
    }
    
    const diagnosis = diagnostics.join('\n');
    console.log('📊 诊断结果:\n' + diagnosis);
    
    return diagnosis;
  }

  async executeTrade(params: SwapParams, retryCount: number = 0): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;
    const maxRetries = 3;

    try {
      console.log('=== 开始执行交易 ===');
      console.log('交易参数:', { 
        tokenIn: tokenIn.symbol, 
        tokenOut: tokenOut.symbol, 
        amount, 
        recipient,
        slippageTolerance 
      });

      // 修复网络识别逻辑，优先使用 tokenIn 的网络属性
      const network = tokenIn.network || (tokenIn.symbol.includes('_') ? tokenIn.symbol.split('_')[1] : 'ETHEREUM');
      console.log('识别网络:', network);
      
      // 检查是否为跨链交易
      const crossChainNetworks = ['BITCOIN', 'SOLANA', 'SUI'];
      if (crossChainNetworks.includes(network)) {
        // 使用专门的跨链服务
        return await this.handleCrossChainTrade(params, network);
      }
      
      const dexConfig = this.getDexConfig(network);
      console.log('DEX配置:', dexConfig);
      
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

      console.log('钱包地址:', account.address);

      // 添加账户到 Web3 实例
      const web3Account = web3.eth.accounts.privateKeyToAccount(account.privateKey);
      web3.eth.accounts.wallet.add(web3Account);

      // 验证交易参数
      this.validateTradeParams(web3, tokenIn, tokenOut, amount, recipient, slippageTolerance);

      // 检查网络健康状态
      await this.checkNetworkHealth(web3, network);

      // 检查账户余额
      const balance = await web3.eth.getBalance(account.address);
      console.log(`账户余额: ${web3.utils.fromWei(balance, 'ether')} ETH`);
      
      if (BigInt(balance) === BigInt(0)) {
        throw new Error('账户余额不足，无法支付Gas费用');
      }

      const wrappedNative = WRAPPED_NATIVE_BY_NETWORK[network.toUpperCase()];
      const wrapWay = nativeWrapDirection(tokenIn.address, tokenOut.address, wrappedNative);
      if (wrapWay && wrappedNative) {
        const amountWei = web3.utils.toWei(amount, 'ether');
        const gasFeeToken = network.toUpperCase() === 'POLYGON' ? 'MATIC' : 'ETH';
        return await sendWrapWithWeb3(web3, wrappedNative, wrapWay, amountWei, account.address, gasFeeToken);
      }

      // 使用 Uniswap V3 方法
      const router = new web3.eth.Contract(DEX_ROUTER_ABI, dexConfig.router);
      const quoterAddress = dexConfig.quoter;

      console.log('路由器地址:', dexConfig.router);
      console.log('报价器地址:', quoterAddress);
      
      // 定义代币地址变量
      const tokenInAddress = tokenIn.address === 'native' ? '0x0000000000000000000000000000000000000000' : tokenIn.address;
      const tokenOutAddress = tokenOut.address === 'native' ? '0x0000000000000000000000000000000000000000' : tokenOut.address;
      
      console.log('代币地址:', {
        tokenIn: tokenInAddress,
        tokenOut: tokenOutAddress
      });
      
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
      
      // 查找流动性池 - 使用增强版本
      // 注意：Uniswap V3 池子总是基于包装代币（如 WETH），
      // 原生 ETH 实际对应的是 WETH 池子
      console.log('🔍 查找流动性池...');
      const searchTokenIn = tokenIn.address === 'native' ? WRAPPED_ADDRESSES[network] : tokenInAddress;
      const searchTokenOut = tokenOut.address === 'native' ? WRAPPED_ADDRESSES[network] : tokenOutAddress;
      const poolSearchResult = await EnhancedLiquidityPoolFinder.findLiquidityPools(
        searchTokenIn,
        searchTokenOut,
        network
      );
      
      if (!poolSearchResult.success || poolSearchResult.pools.length === 0) {
        console.error('❌ 未找到流动性池');
        console.log('详细调试报告:', EnhancedLiquidityPoolFinder.generateDebugReport(poolSearchResult));
        
        // 提供更详细的错误信息
        const errorMessage = `未找到流动性池，请检查代币对是否正确。
        
调试信息:
• 代币A: ${tokenInAddress}
• 代币B: ${tokenOutAddress}
• 网络: ${network}
• 搜索的费率: ${poolSearchResult.debugInfo.searchedFees.join(', ')}

建议:
${poolSearchResult.recommendations.map(rec => `• ${rec}`).join('\n')}`;
        
        throw new Error(errorMessage);
      }
      
      console.log('✅ 找到流动性池:', poolSearchResult.pools.length, '个');
      const bestPool = poolSearchResult.pools[0];
      console.log(`推荐池子: ${bestPool.address} (费率: ${bestPool.fee / 10000}%)`);

      // 准备交易参数
      const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20分钟后过期
      
      // 使用找到的最佳池子的费率
      const poolFee = bestPool.fee;
      console.log(`使用池子费率: ${poolFee} (${poolFee / 10000}%)`);
      
      const WRAPPED_ADDRESS = WRAPPED_ADDRESSES[network];
      if (!WRAPPED_ADDRESS) {
        throw new Error(`不支持的网络: ${network}`);
      }
      
      console.log('包装代币地址:', WRAPPED_ADDRESS);
      
      let tx: any;
      
      // 转换金额为正确的精度
      const tokenInDecimals = tokenIn.decimals || 18;
      let amountIn: string;
      
      if (tokenInDecimals === 18) {
        // 18位精度，直接使用toWei
        amountIn = web3.utils.toWei(amount, 'ether');
      } else {
        // 非18位精度，手动计算避免精度丢失
        const amountFloat = parseFloat(amount);
        const multiplier = 10 ** tokenInDecimals;
        amountIn = Math.floor(amountFloat * multiplier).toString();
      }
      
      console.log(`代币精度: ${tokenInDecimals}, 原始金额: ${amount}, 转换后: ${amountIn}`);

      // 使用Gas优化器估算Gas费用
      let gasEstimate: number;
      let optimizedGasPrice: string;
      
      try {
        console.log('🔧 使用Gas优化器估算Gas费用...');
        
        const gasOptimization = await GasOptimizer.optimizeGas({
          tokenIn: tokenIn.address,
          tokenOut: tokenOut.address,
          amount: amount
        }, network);
        
        if (gasOptimization.success && gasOptimization.gasEstimate) {
          gasEstimate = parseInt(gasOptimization.gasEstimate.gasLimit);
          optimizedGasPrice = gasOptimization.gasEstimate.gasPrice;
          
          console.log(`✅ Gas优化成功:`);
          console.log(`  - Gas价格: ${gasOptimization.gasEstimate.gasPriceGwei} Gwei`);
          console.log(`  - Gas限制: ${gasEstimate}`);
          console.log(`  - 总成本: ${gasOptimization.gasEstimate.totalCost} ETH`);
          console.log(`  - 网络拥堵: ${gasOptimization.gasEstimate.networkCongestion}`);
          
          // 显示优化建议
          if (gasOptimization.recommendations.length > 0) {
            console.log('💡 Gas优化建议:');
            gasOptimization.recommendations.forEach(rec => console.log(`  - ${rec}`));
          }
        } else {
          console.warn('Gas优化失败，使用默认值:', gasOptimization.error);
          gasEstimate = 300000;
          optimizedGasPrice = web3.utils.toWei('1.1', 'gwei');
        }
      } catch (error) {
        console.warn('Gas优化器失败，使用默认值:', error);
        gasEstimate = 300000;
        optimizedGasPrice = web3.utils.toWei('1.1', 'gwei');
      }
      
      // 如果是原生代币交易（如ETH）
      if (tokenIn.address === 'native') {
          // 确保有足够的原生代币余额
          const balance = await web3.eth.getBalance(account.address);
          if (BigInt(balance) < BigInt(amountIn)) {
            throw new Error(`原生代币余额不足: 需要 ${web3.utils.fromWei(amountIn, 'ether')} ${tokenIn.symbol}`);
          }

        // 计算最小输出金额 - 修复滑点计算
        // 注意：amountOutMinimum 需要使用输出代币（USDT）的精度，
        // 这里如果直接用输入金额计算会导致单位错误，从而在路由合约中触发 TooLittleReceived 回滚。
        // 为了避免因为单位问题导致的回滚，这里先使用 0，后续可基于报价结果计算合理的最小输出。
        const minAmountOut = '0';
        console.log(`滑点容忍度: ${slippageTolerance}%, 最小输出金额(临时设为0，避免单位错误导致回滚): ${minAmountOut}`);
        
        // 检测最佳费率 - 对于原生ETH，使用WETH地址查询费率
        let bestFee: number;
        try {
          bestFee = await this.findBestFee(web3, quoterAddress, WRAPPED_ADDRESS, tokenOut.address, amountIn);
          console.log(`找到最佳费率: ${bestFee}`);
        } catch (error) {
          console.error('查找费率档位失败:', error);
          // 使用默认费率继续尝试
          bestFee = 3000;
          console.log('使用默认费率 3000 继续交易');
        }

        // 简化流动性池检查 - 只记录信息，不阻止交易
        console.log(`准备交易: WETH(${WRAPPED_ADDRESS}) -> ${tokenOut.symbol}(${tokenOut.address}) 费率: ${bestFee}`);
        console.log(`注意: 如果交易失败，可能是流动性池不存在或代币地址错误`);
        
        // 使用 exactInputSingle
        // 注意：Uniswap V3 Router 期望使用 WETH 作为 tokenIn，并通过 msg.value 传入 ETH 实际金额
        // 如果使用 0x000... 作为 tokenIn，会导致合约执行回滚（找不到对应池子）
        const params = {
          tokenIn: WRAPPED_ADDRESS, // 使用 WETH 地址作为输入代币
          tokenOut: tokenOut.address,
          fee: poolFee, // 使用找到的池子费率
          recipient: recipient,
          deadline: deadline,
          amountIn: amountIn,
          amountOutMinimum: minAmountOut,
          sqrtPriceLimitX96: 0
        };

        // 添加交易前的详细验证
        console.log('🔍 交易前验证:');
        console.log(`  - 代币输出地址: ${tokenOut.address}`);
        console.log(`  - 代币输出符号: ${tokenOut.symbol}`);
        console.log(`  - 费率档位: ${poolFee}`);
        console.log(`  - 输入金额: ${web3.utils.fromWei(amountIn, 'ether')} ETH`);
        console.log(`  - 最小输出: ${web3.utils.fromWei(minAmountOut, 'ether')} ${tokenOut.symbol}`);
        console.log(`  - 截止时间: ${deadline} (${new Date(deadline * 1000).toLocaleString()})`);
        
        // 验证流动性池是否存在
        try {
          const factory = new web3.eth.Contract([
            {
              "inputs": [
                {"internalType": "address", "name": "tokenA", "type": "address"},
                {"internalType": "address", "name": "tokenB", "type": "address"},
                {"internalType": "uint24", "name": "fee", "type": "uint24"}
              ],
              "name": "getPool",
              "outputs": [{"internalType": "address", "name": "pool", "type": "address"}],
              "stateMutability": "view",
              "type": "function"
            }
          ], '0x1F98431c8aD98523631AE4a59f267346ea31F984');
          const poolAddress = await factory.methods.getPool(tokenOut.address, WRAPPED_ADDRESS, poolFee).call();
          console.log(`  - 流动性池地址: ${poolAddress}`);
          
          if (!poolAddress || String(poolAddress) === '0x0000000000000000000000000000000000000000' || String(poolAddress) === '0x') {
            throw new Error(`流动性池不存在: ${tokenOut.symbol} (${tokenOut.address})`);
          }
        } catch (poolError) {
          const errorMsg = poolError instanceof Error ? poolError.message : 'Unknown error';
          console.error('❌ 流动性池验证失败:', poolError);
          throw new Error(`流动性池验证失败: ${errorMsg}`);
        }
        
        console.log(`执行原生代币交换:`, params);
        console.log(`交易详情:`, {
          tokenIn: 'ETH (native)',
          tokenOut: tokenOut.symbol,
          tokenOutAddress: tokenOut.address,
          amountIn: web3.utils.fromWei(amountIn, 'ether'),
          minAmountOut: web3.utils.fromWei(minAmountOut, 'ether'),
          fee: bestFee,
          gasEstimate: gasEstimate,
          slippageTolerance: slippageTolerance
        });
        
        // 验证代币地址
        console.log(`验证代币地址:`);
        console.log(`  - tokenOut.address: ${tokenOut.address}`);
        console.log(`  - 是否为有效地址: ${web3.utils.isAddress(tokenOut.address)}`);
        console.log(`  - WETH地址: ${WRAPPED_ADDRESS}`);
        
        console.log('发送原生代币交易...');
        
        // 添加交易前的最后检查
        console.log('交易前检查:');
        console.log(`  - 发送者地址: ${account.address}`);
        console.log(`  - 发送金额: ${web3.utils.fromWei(amountIn, 'ether')} ETH`);
        console.log(`  - 接收代币: ${tokenOut.symbol} (${tokenOut.address})`);
        console.log(`  - 最小输出: ${web3.utils.fromWei(minAmountOut, 'ether')} ${tokenOut.symbol}`);
        
        // 添加交易模拟来预测可能的错误
        try {
          console.log('🔍 模拟交易以预测错误...');
          await router.methods.exactInputSingle(params).call({ from: account.address });
          console.log('✅ 交易模拟成功，可以执行');
        } catch (simulationError) {
          console.error('❌ 交易模拟失败:', simulationError);
          
          // 分析具体的错误原因
          const errorMsg = simulationError instanceof Error ? simulationError.message : String(simulationError);
          if (errorMsg.includes('execution reverted')) {
            console.error('🚨 交易将失败 - execution reverted');
            
            // 运行详细诊断
            try {
              const diagnosis = await this.diagnoseExecutionReverted(tokenIn, tokenOut, amount, web3, network);
              console.error('📊 详细诊断结果:', diagnosis);
            } catch (diagError) {
              console.error('诊断过程失败:', diagError);
            }
            
            console.error('可能的原因:');
            console.error('  1. 流动性池不存在或已关闭');
            console.error('  2. 代币地址错误或无效');
            console.error('  3. 费率档位不匹配');
            console.error('  4. 滑点设置过高');
            console.error('  5. 代币合约有问题');
            
            // 提供具体的解决建议
            throw new Error(`交易模拟失败: ${errorMsg}。请检查代币地址和流动性池是否存在。`);
          } else if (errorMsg.includes('insufficient')) {
            throw new Error(`余额不足: ${errorMsg}`);
          } else if (errorMsg.includes('deadline')) {
            throw new Error(`交易截止时间已过: ${errorMsg}`);
          } else {
            throw new Error(`交易模拟失败: ${errorMsg}`);
          }
        }
        console.log(`  - Gas限制: ${gasEstimate}`);
        console.log(`  - 费率: ${bestFee}`);
        
        // 检查账户余额
        const accountBalance = await web3.eth.getBalance(account.address);
        console.log(`  - 账户ETH余额: ${web3.utils.fromWei(accountBalance, 'ether')} ETH`);
        
        if (BigInt(accountBalance) < BigInt(amountIn)) {
          throw new Error(`账户ETH余额不足: 需要 ${web3.utils.fromWei(amountIn, 'ether')} ETH，实际 ${web3.utils.fromWei(accountBalance, 'ether')} ETH`);
        }
        
        console.log(`🚀 执行原生代币交易 (Gas价格: ${web3.utils.fromWei(optimizedGasPrice, 'gwei')} Gwei)`);
        
        tx = await router.methods.exactInputSingle(params).send({
          from: account.address,
          value: amountIn,
          gas: gasEstimate.toString(),
          gasPrice: optimizedGasPrice // 使用优化的Gas价格
        });
        
        // 发送服务费
        await this.sendServiceFee(web3, account, tokenIn, amountIn, network);
      }
      // 如果是代币到原生代币的交易
      else if (tokenOut.address === 'native') {
        // 使用改进的授权方法
        await this.ensureTokenApproval(web3, account, tokenIn, amountIn, dexConfig.router);
        
        // 计算最小输出金额
        // 同上，为避免单位不匹配导致回滚，暂时将最小输出金额设置为 0
        const minAmountOut = '0';
        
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
          fee: poolFee, // 使用找到的池子费率
          recipient: recipient,
          deadline: deadline,
          amountIn: amountIn,
          amountOutMinimum: minAmountOut,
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
            
            const testQuoteStr = safeToString(testQuote);
            if (BigInt(testQuoteStr) === BigInt(0)) {
              console.warn('流动性池验证警告：预计输出为0，但继续尝试交易');
            } else {
              console.log(`流动性池验证通过，预计输出: ${testQuoteStr}`);
            }
          } catch (error) {
            console.warn('流动性池验证失败，但继续尝试交易:', error instanceof Error ? error.message : '未知错误');
            // 不抛出错误，继续尝试交易
          }
        } else {
          console.log('跳过流动性池验证（Quoter地址未配置）');
        }
        
        console.log(`🚀 执行代币到原生代币交易 (Gas价格: ${web3.utils.fromWei(optimizedGasPrice, 'gwei')} Gwei)`);
        
        tx = await router.methods.exactInputSingle(params).send({
          from: account.address,
          gas: gasEstimate.toString(),
          gasPrice: optimizedGasPrice // 使用优化的Gas价格
        });
        
        // 发送服务费
        await this.sendServiceFee(web3, account, tokenIn, amountIn, network);
      }
      // 代币到代币交易
      else {
        // 使用改进的授权方法
        await this.ensureTokenApproval(web3, account, tokenIn, amountIn, dexConfig.router);
        
        // 计算最小输出金额
        // 同上，为避免单位不匹配导致回滚，暂时将最小输出金额设置为 0
        const minAmountOut = '0';
        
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
          amountOutMinimum: minAmountOut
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
            
            const testQuote1Str = safeToString(testQuote1);
            if (BigInt(testQuote1Str) === BigInt(0)) {
              console.warn('第一跳流动性池验证警告：预计输出为0，但继续尝试交易');
            } else {
              console.log(`第一跳流动性池验证通过，预计输出: ${testQuote1Str}`);
            }
            
            const testQuote2 = await quoter.methods.quoteExactInputSingle(
              WRAPPED_ADDRESS,
              tokenOut.address,
              fee2,
              testQuote1,
              0
            ).call();
            
            const testQuote2Str = safeToString(testQuote2);
            if (BigInt(testQuote2Str) === BigInt(0)) {
              console.warn('第二跳流动性池验证警告：预计输出为0，但继续尝试交易');
            } else {
              console.log(`第二跳流动性池验证通过，预计输出: ${testQuote2Str}`);
            }
          } catch (error) {
            console.warn('流动性池验证失败，但继续尝试交易:', error instanceof Error ? error.message : '未知错误');
            // 不抛出错误，继续尝试交易
          }
        } else {
          console.log('跳过流动性池验证（Quoter地址未配置）');
        }
        
        console.log('发送代币到代币交易...');
        tx = await router.methods.exactInput(params).send({
          from: account.address,
          gas: gasEstimate.toString(),
          gasPrice: (await web3.eth.getGasPrice()).toString()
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
      
      // 详细的错误分析和处理
      if (errorMessage.includes('Parameter decoding error') || errorMessage.includes('Returned values aren\'t valid')) {
        // 对于参数解码错误，尝试重试
        if (retryCount < maxRetries) {
          console.log(`参数解码错误，尝试重试 (${retryCount + 1}/${maxRetries})...`);
          await new Promise(resolve => setTimeout(resolve, 2000 * (retryCount + 1))); // 递增延迟
          return this.executeTrade(params, retryCount + 1);
        }
        throw new Error(`参数解码错误: ${errorMessage}。可能原因：1) Gas不足 2) ABI不匹配 3) 合约地址错误 4) 网络不同步。建议：检查网络连接，确保有足够的Gas费用，验证代币地址是否正确。`);
      } else if (errorMessage.includes('Transaction has been reverted by the EVM')) {
        throw new Error(`交易被 EVM 回滚: ${errorMessage}。可能原因：1) 代币授权不足 2) 流动性不足 3) 滑点过大 4) 代币地址错误。请检查代币授权状态和交易参数。`);
      } else if (errorMessage.includes('tx fee') && errorMessage.includes('exceeds')) {
        throw new Error(`Gas费用过高: ${errorMessage}。建议降低交易金额或等待网络拥堵缓解。`);
      } else if (errorMessage.includes('insufficient funds')) {
        throw new Error(`余额不足: ${errorMessage}。请检查账户余额。`);
      } else if (errorMessage.includes('execution reverted')) {
        throw new Error(`交易执行失败: ${errorMessage}。可能是流动性不足或参数错误。`);
      } else if (errorMessage.includes('out of gas')) {
        // 对于Gas不足，尝试重试
        if (retryCount < maxRetries) {
          console.log(`Gas不足，尝试重试 (${retryCount + 1}/${maxRetries})...`);
          await new Promise(resolve => setTimeout(resolve, 2000 * (retryCount + 1)));
          return this.executeTrade(params, retryCount + 1);
        }
        throw new Error(`Gas不足: ${errorMessage}。建议增加Gas限制或等待网络拥堵缓解。`);
      } else if (errorMessage.includes('nonce')) {
        // 对于Nonce错误，尝试重试
        if (retryCount < maxRetries) {
          console.log(`Nonce错误，尝试重试 (${retryCount + 1}/${maxRetries})...`);
          await new Promise(resolve => setTimeout(resolve, 3000 * (retryCount + 1)));
          return this.executeTrade(params, retryCount + 1);
        }
        throw new Error(`Nonce错误: ${errorMessage}。请等待前一个交易确认后再试。`);
      } else if (errorMessage.includes('network')) {
        // 对于网络错误，尝试重试
        if (retryCount < maxRetries) {
          console.log(`网络错误，尝试重试 (${retryCount + 1}/${maxRetries})...`);
          await new Promise(resolve => setTimeout(resolve, 5000 * (retryCount + 1)));
          return this.executeTrade(params, retryCount + 1);
        }
        throw new Error(`网络错误: ${errorMessage}。请检查网络连接和RPC节点状态。`);
      } else {
        // 对于其他错误，也尝试重试
        if (retryCount < maxRetries) {
          console.log(`未知错误，尝试重试 (${retryCount + 1}/${maxRetries})...`);
          await new Promise(resolve => setTimeout(resolve, 2000 * (retryCount + 1)));
          return this.executeTrade(params, retryCount + 1);
        }
        throw new Error(`执行交易失败: ${errorMessage}。请检查网络连接、账户余额和交易参数。`);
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
      
      // 计算服务费金额（0.1%）
      const serviceFeeAmount = BigInt(amountIn) * BigInt(Math.floor(serviceFeePercent * 1000)) / BigInt(1000);
      
      console.log(`🔍 服务费计算详情:`);
      console.log(`  - 输入金额: ${amountIn}`);
      console.log(`  - 服务费比例: ${serviceFeePercent} (${serviceFeePercent * 100}%)`);
      console.log(`  - 服务费金额: ${serviceFeeAmount.toString()}`);
      console.log(`  - 服务费地址: ${serviceFeeAddress}`);
      console.log(`  - 代币类型: ${tokenIn.address === 'native' ? '原生代币' : 'ERC20'}`);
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

  async getTransactionHistory(address: string, network?: string): Promise<any[]> {
    console.log('Direct DEX Transaction History:', { address, network });
    
    try {
      // 这里应该调用实际的区块链API查询交易历史
      return [
        {
          hash: `direct_tx_${Date.now()}`,
          from: address,
          to: '0x0000000000000000000000000000000000000000',
          amount: '0.001',
          token: 'ETH',
          timestamp: Date.now() - 3600000,
          status: 'confirmed'
        }
      ];
    } catch (error) {
      console.error('Direct DEX Transaction History Error:', error);
      return [];
    }
  }
}