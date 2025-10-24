// PancakeSwap DEX服务 - 支持V2和V3
import { IDexService, SwapParams, QuoteParams, SwapQuote, DexPool } from './IDexService';
import { Token } from '../../types/token';
import { createWeb3Instance } from '../../utils/web3';
import { DEX_CONFIGS } from '../../utils/constants';
import { GasOptimizer } from '../../utils/gasOptimizer';
import { EnhancedLiquidityPoolFinder } from '../../utils/enhancedLiquidityPoolFinder';

// PancakeSwap V2 Router ABI
const PANCAKESWAP_V2_ROUTER_ABI = [
  {
    "inputs": [
      {"name": "amountIn", "type": "uint256"},
      {"name": "amountOutMin", "type": "uint256"},
      {"name": "path", "type": "address[]"},
      {"name": "to", "type": "address"}
    ],
    "name": "swapExactTokensForTokens",
    "outputs": [{"name": "amounts", "type": "uint256[]"}],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {"name": "amountOutMin", "type": "uint256"},
      {"name": "path", "type": "address[]"},
      {"name": "to", "type": "address"},
      {"name": "deadline", "type": "uint256"}
    ],
    "name": "swapExactETHForTokens",
    "outputs": [{"name": "amounts", "type": "uint256[]"}],
    "stateMutability": "payable",
    "type": "function"
  },
  {
    "inputs": [
      {"name": "amountIn", "type": "uint256"},
      {"name": "amountOutMin", "type": "uint256"},
      {"name": "path", "type": "address[]"},
      {"name": "to", "type": "address"},
      {"name": "deadline", "type": "uint256"}
    ],
    "name": "swapExactTokensForETH",
    "outputs": [{"name": "amounts", "type": "uint256[]"}],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {"name": "amountOutMin", "type": "uint256"},
      {"name": "path", "type": "address[]"},
      {"name": "to", "type": "address"},
      {"name": "deadline", "type": "uint256"}
    ],
    "name": "swapExactETHForTokensSupportingFeeOnTransferTokens",
    "outputs": [],
    "stateMutability": "payable",
    "type": "function"
  },
  {
    "inputs": [
      {"name": "amountIn", "type": "uint256"},
      {"name": "amountOutMin", "type": "uint256"},
      {"name": "path", "type": "address[]"},
      {"name": "to", "type": "address"},
      {"name": "deadline", "type": "uint256"}
    ],
    "name": "swapExactTokensForTokensSupportingFeeOnTransferTokens",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {"name": "amountOut", "type": "uint256"},
      {"name": "path", "type": "address[]"}
    ],
    "name": "getAmountsIn",
    "outputs": [{"name": "amounts", "type": "uint256[]"}],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {"name": "amountIn", "type": "uint256"},
      {"name": "path", "type": "address[]"}
    ],
    "name": "getAmountsOut",
    "outputs": [{"name": "amounts", "type": "uint256[]"}],
    "stateMutability": "view",
    "type": "function"
  }
];

// PancakeSwap V3 Router ABI (与Uniswap V3兼容)
const PANCAKESWAP_V3_ROUTER_ABI = [
  {
    "inputs": [
      {
        "components": [
          {"name": "tokenIn", "type": "address"},
          {"name": "tokenOut", "type": "address"},
          {"name": "fee", "type": "uint24"},
          {"name": "recipient", "type": "address"},
          {"name": "deadline", "type": "uint256"},
          {"name": "amountIn", "type": "uint256"},
          {"name": "amountOutMinimum", "type": "uint256"},
          {"name": "sqrtPriceLimitX96", "type": "uint160"}
        ],
        "name": "params",
        "type": "tuple"
      }
    ],
    "name": "exactInputSingle",
    "outputs": [{"name": "amountOut", "type": "uint256"}],
    "stateMutability": "payable",
    "type": "function"
  }
];

// ERC20 ABI
const ERC20_ABI = [
  {
    "inputs": [
      {"name": "spender", "type": "address"},
      {"name": "amount", "type": "uint256"}
    ],
    "name": "approve",
    "outputs": [{"name": "", "type": "bool"}],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {"name": "owner", "type": "address"},
      {"name": "spender", "type": "address"}
    ],
    "name": "allowance",
    "outputs": [{"name": "", "type": "uint256"}],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{"name": "account", "type": "address"}],
    "name": "balanceOf",
    "outputs": [{"name": "", "type": "uint256"}],
    "stateMutability": "view",
    "type": "function"
  }
];

export class PancakeSwapDexService implements IDexService {
  private static instance: PancakeSwapDexService;
  
  // PancakeSwap支持的费率档位
  private readonly SUPPORTED_FEES = [100, 500, 2500, 10000]; // 0.01%, 0.05%, 0.25%, 1%
  
  private constructor() {}
  
  static getInstance(): PancakeSwapDexService {
    if (!PancakeSwapDexService.instance) {
      PancakeSwapDexService.instance = new PancakeSwapDexService();
    }
    return PancakeSwapDexService.instance;
  }

  /**
   * 获取支持的费率档位
   */
  getSupportedFees(): number[] {
    return this.SUPPORTED_FEES;
  }

  /**
   * 获取费率描述
   */
  getFeeDescription(fee: number): string {
    const feeMap: { [key: number]: string } = {
      100: '0.01% - 稳定币对',
      500: '0.05% - 低风险对',
      2500: '0.25% - 标准对',
      10000: '1% - 高风险对'
    };
    return feeMap[fee] || `${fee / 10000}%`;
  }

  /**
   * 估算交易输出
   */
  async estimateSwapOutput(
    tokenIn: string,
    tokenOut: string,
    amountIn: string,
    network: string = 'BSC'
  ): Promise<{ amountOut: string; priceImpact: number }> {
    try {
      console.log('🥞 PancakeSwap估算交易输出...');
      
      const web3 = createWeb3Instance(network);
      const config = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
      
      if (!config) {
        throw new Error(`网络 ${network} 不支持PancakeSwap`);
      }

      // 构建交易路径
      const path = [tokenIn, tokenOut];
      
      // 使用V2路由器进行估算
      const router = new web3.eth.Contract(PANCAKESWAP_V2_ROUTER_ABI, config.router);
      
      const amounts = await router.methods.getAmountsOut(amountIn, path).call();
      const amountOut = Array.isArray(amounts) ? amounts[amounts.length - 1] : '0';
      
      // 计算价格影响 (简化计算)
      const priceImpact = 0; // 实际应该根据流动性计算
      
      console.log(`✅ 估算完成: ${web3.utils.fromWei(amountIn, 'ether')} -> ${web3.utils.fromWei(amountOut, 'ether')}`);
      
      return {
        amountOut,
        priceImpact
      };
      
    } catch (error) {
      console.error('❌ PancakeSwap估算失败:', error);
      throw new Error(`估算失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 获取交易报价 (IDexService接口要求)
   */
  async getQuote(params: QuoteParams): Promise<SwapQuote> {
    try {
      console.log('🔍 PancakeSwap: 获取交易报价');
      console.log(`  - 输入代币: ${params.tokenIn.symbol} (${params.tokenIn.address})`);
      console.log(`  - 输出代币: ${params.tokenOut.symbol} (${params.tokenOut.address})`);
      console.log(`  - 输入数量: ${params.amount}`);
      console.log(`  - 网络: BSC`);
      
      const network = 'BSC';
      const config = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
      
      if (!config) {
        throw new Error(`网络 ${network} 不支持PancakeSwap`);
      }

      // 使用估算方法获取报价
      const estimate = await this.estimateSwapOutput(
        params.tokenIn.address,
        params.tokenOut.address,
        params.amount,
        network
      );
      
      console.log(`✅ PancakeSwap报价: ${estimate.amountOut}`);
      
      return {
        amountOut: estimate.amountOut,
        estimatedAmount: estimate.amountOut,
        priceImpact: 0,
        gasEstimate: '200000',
        gasFee: '0.001',
        gasFeeToken: 'BNB',
        poolFee: '0.0025',
        serviceFee: '0.0005',
        exchangeRate: '1.0',
        route: [params.tokenIn.address, params.tokenOut.address],
        fee: config.defaultFee,
        dexInfo: {
          name: 'PancakeSwap',
          router: config.router,
          type: config.type,
          serviceFeeAddress: '0x0000000000000000000000000000000000000000',
          serviceFeePercent: 0.05,
          network: network,
          chainId: 56
        }
      };
      
    } catch (error) {
      console.error('❌ PancakeSwap获取报价失败:', error);
      throw new Error(`获取报价失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 执行交易
   */
  async executeTrade(params: SwapParams, retryCount: number = 0): Promise<string> {
    const { tokenIn, tokenOut, amount } = params;
    const maxRetries = 3;

    try {
      console.log('🥞 开始PancakeSwap交易...');
      console.log('交易参数:', {
        tokenIn: tokenIn.symbol,
        tokenOut: tokenOut.symbol,
        amount: amount,
        network: 'BSC'
      });

      const network = 'BSC';
      const web3 = createWeb3Instance(network);
      const config = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
      
      if (!config) {
        throw new Error(`网络 ${network} 不支持PancakeSwap`);
      }

      // 获取账户
      const accounts = await web3.eth.getAccounts();
      if (!accounts || accounts.length === 0) {
        throw new Error('请连接钱包');
      }
      
      const account = accounts[0];
      console.log('交易账户:', account);

      // Gas优化
      console.log('⛽ 优化Gas设置...');
      const gasOptimization = await GasOptimizer.optimizeGas(network);
      console.log('Gas优化结果:', gasOptimization);

      // 定义代币地址
      const tokenInAddress = tokenIn.address === 'native' ? '0x0000000000000000000000000000000000000000' : tokenIn.address;
      const tokenOutAddress = tokenOut.address === 'native' ? '0x0000000000000000000000000000000000000000' : tokenOut.address;
      
      console.log('代币地址:', {
        tokenIn: tokenInAddress,
        tokenOut: tokenOutAddress
      });

      // 查找流动性池 (V3)
      console.log('🔍 查找PancakeSwap V3流动性池...');
      const poolSearchResult = await EnhancedLiquidityPoolFinder.findLiquidityPools(
        tokenInAddress,
        tokenOutAddress,
        network
      );
      
      if (!poolSearchResult.success || poolSearchResult.pools.length === 0) {
        console.log('⚠️ 未找到V3池子，使用V2模式...');
        return await this.executeV2Trade(params, web3, config, account, gasOptimization);
      }
      
      console.log('✅ 找到V3池子:', poolSearchResult.pools.length, '个');
      const bestPool = poolSearchResult.pools[0];
      console.log(`推荐池子: ${bestPool.address} (费率: ${bestPool.fee / 10000}%)`);

      // 使用V3路由器
      return await this.executeV3Trade(params, web3, config, account, gasOptimization, bestPool);

    } catch (error) {
      console.error('❌ PancakeSwap交易失败:', error);
      
      if (retryCount < maxRetries) {
        console.log(`🔄 重试交易 (${retryCount + 1}/${maxRetries})...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
        return this.executeTrade(params, retryCount + 1);
      }
      
      throw new Error(`PancakeSwap交易失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 执行V2交易
   */
  private async executeV2Trade(
    params: SwapParams,
    web3: any,
    config: any,
    account: string,
    gasOptimization: any
  ): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;
    
    console.log('🥞 执行PancakeSwap V2交易...');
    
    const router = new web3.eth.Contract(PANCAKESWAP_V2_ROUTER_ABI, config.router);
    const deadline = Math.floor(Date.now() / 1000) + 1800; // 30分钟
    
    // 构建交易路径
    const path = [
      tokenIn.address === 'native' ? '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c' : tokenIn.address, // WBNB
      tokenOut.address === 'native' ? '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c' : tokenOut.address
    ];
    
    console.log('交易路径:', path);
    
    let transaction;
    
    if (tokenIn.address === 'native') {
      // ETH -> Token
      const amountOutMin = web3.utils.toBN(amount).mul(web3.utils.toBN(100 - (slippageTolerance || 0.5))).div(web3.utils.toBN(100));
      
      transaction = router.methods.swapExactETHForTokens(
        amountOutMin.toString(),
        path,
        recipient || account,
        deadline
      );
    } else if (tokenOut.address === 'native') {
      // Token -> ETH
      const amountOutMin = web3.utils.toBN(amount).mul(web3.utils.toBN(100 - (slippageTolerance || 0.5))).div(web3.utils.toBN(100));
      
      // 检查授权
      await this.checkAndApproveToken(tokenIn.address, config.router, amount, web3, account);
      
      transaction = router.methods.swapExactTokensForETH(
        amount,
        amountOutMin.toString(),
        path,
        recipient || account,
        deadline
      );
    } else {
      // Token -> Token
      const amountOutMin = web3.utils.toBN(amount).mul(web3.utils.toBN(100 - (slippageTolerance || 0.5))).div(web3.utils.toBN(100));
      
      // 检查授权
      await this.checkAndApproveToken(tokenIn.address, config.router, amount, web3, account);
      
      transaction = router.methods.swapExactTokensForTokens(
        amount,
        amountOutMin.toString(),
        path,
        recipient || account,
        deadline
      );
    }
    
    // 发送交易
    const gasEstimate = await transaction.estimateGas({ from: account });
    const gasPrice = gasOptimization.optimizedGasPrice;
    
    console.log('Gas设置:', {
      gasLimit: gasEstimate,
      gasPrice: gasPrice
    });
    
    const tx = await transaction.send({
      from: account,
      gas: gasEstimate,
      gasPrice: gasPrice,
      value: tokenIn.address === 'native' ? amount : 0
    });
    
    console.log('✅ PancakeSwap V2交易已发送:', tx.transactionHash);
    return tx.transactionHash;
  }

  /**
   * 执行V3交易
   */
  private async executeV3Trade(
    params: SwapParams,
    web3: any,
    config: any,
    account: string,
    gasOptimization: any,
    pool: any
  ): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;
    
    console.log('🥞 执行PancakeSwap V3交易...');
    
    const router = new web3.eth.Contract(PANCAKESWAP_V3_ROUTER_ABI, config.router);
    const deadline = Math.floor(Date.now() / 1000) + 1800; // 30分钟
    
    // 计算最小输出
    const amountOutMin = web3.utils.toBN(amount).mul(web3.utils.toBN(100 - (slippageTolerance || 0.5))).div(web3.utils.toBN(100));
    
    // 检查授权
    if (tokenIn.address !== 'native') {
      await this.checkAndApproveToken(tokenIn.address, config.router, amount, web3, account);
    }
    
    const swapParams = {
      tokenIn: tokenIn.address === 'native' ? '0x0000000000000000000000000000000000000000' : tokenIn.address,
      tokenOut: tokenOut.address === 'native' ? '0x0000000000000000000000000000000000000000' : tokenOut.address,
      fee: pool.fee,
      recipient: recipient || account,
      deadline: deadline,
      amountIn: amount,
      amountOutMinimum: amountOutMin.toString(),
      sqrtPriceLimitX96: 0
    };
    
    console.log('V3交易参数:', swapParams);
    
    const transaction = router.methods.exactInputSingle(swapParams);
    
    // 发送交易
    const gasEstimate = await transaction.estimateGas({ from: account });
    const gasPrice = gasOptimization.optimizedGasPrice;
    
    console.log('Gas设置:', {
      gasLimit: gasEstimate,
      gasPrice: gasPrice
    });
    
    const tx = await transaction.send({
      from: account,
      gas: gasEstimate,
      gasPrice: gasPrice,
      value: tokenIn.address === 'native' ? amount : 0
    });
    
    console.log('✅ PancakeSwap V3交易已发送:', tx.transactionHash);
    return tx.transactionHash;
  }

  /**
   * 检查并授权代币
   */
  private async checkAndApproveToken(
    tokenAddress: string,
    spenderAddress: string,
    amount: string,
    web3: any,
    account: string
  ): Promise<void> {
    try {
      const tokenContract = new web3.eth.Contract(ERC20_ABI, tokenAddress);
      
      // 检查当前授权额度
      const allowance = await tokenContract.methods.allowance(account, spenderAddress).call();
      const requiredAmount = web3.utils.toBN(amount);
      
      if (web3.utils.toBN(allowance).lt(requiredAmount)) {
        console.log('🔐 授权代币...');
        
        // 授权最大额度
        const maxAmount = web3.utils.toBN(2).pow(web3.utils.toBN(256)).sub(web3.utils.toBN(1));
        
        const approveTx = await tokenContract.methods.approve(spenderAddress, maxAmount.toString()).send({
          from: account,
          gas: 100000,
          gasPrice: await web3.eth.getGasPrice()
        });
        
        console.log('✅ 代币授权完成:', approveTx.transactionHash);
      } else {
        console.log('✅ 代币已授权');
      }
    } catch (error) {
      console.error('❌ 代币授权失败:', error);
      throw new Error(`代币授权失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 获取交易历史
   */
  async getTransactionHistory(_address: string, _network: string = 'BSC'): Promise<any[]> {
    // 实现交易历史查询
    console.log('📜 获取PancakeSwap交易历史...');
    return [];
  }

  /**
   * 获取流动性池信息 (IDexService接口要求)
   */
  async getPool(tokenA: Token, tokenB: Token, fee?: number): Promise<DexPool | null> {
    try {
      console.log('🔍 PancakeSwap: 获取流动性池信息');
      console.log(`  - TokenA: ${tokenA.symbol} (${tokenA.address})`);
      console.log(`  - TokenB: ${tokenB.symbol} (${tokenB.address})`);
      console.log(`  - Fee: ${fee || 'default'}`);
      
      const poolSearchResult = await EnhancedLiquidityPoolFinder.findLiquidityPools(
        tokenA.address,
        tokenB.address,
        'BSC'
      );
      
      if (poolSearchResult.success && poolSearchResult.pools.length > 0) {
        const pool = poolSearchResult.pools[0];
        console.log(`✅ 找到PancakeSwap池子: ${pool.address}`);
        return {
          address: pool.address,
          token0: new Token(56, pool.token0, 18, '', ''),
          token1: new Token(56, pool.token1, 18, '', ''),
          fee: pool.fee,
          liquidity: pool.liquidity,
          sqrtPriceX96: pool.sqrtPriceX96
        };
      }
      
      console.log('❌ 未找到PancakeSwap池子');
      return null;
    } catch (error) {
      console.error('获取PancakeSwap池子信息失败:', error);
      return null;
    }
  }

  /**
   * 获取流动性池信息 (内部方法)
   */
  async getPoolInfo(tokenA: string, tokenB: string, network: string = 'BSC'): Promise<any> {
    try {
      const poolSearchResult = await EnhancedLiquidityPoolFinder.findLiquidityPools(
        tokenA,
        tokenB,
        network
      );
      
      if (poolSearchResult.success && poolSearchResult.pools.length > 0) {
        return poolSearchResult.pools[0];
      }
      
      return null;
    } catch (error) {
      console.error('获取池子信息失败:', error);
      return null;
    }
  }
}
