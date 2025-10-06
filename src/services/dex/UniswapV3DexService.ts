import { ethers } from 'ethers';
import { Token } from '../../types/token';    //import { Token } from '@uniswap/sdk-core';
import { IDexService, SwapQuote, QuoteParams, DexPool } from './IDexService';      //SwapParams,
import { DEX_CONFIGS, TOKENS, UNISWAP_V3_CONSTANTS } from '../../utils/constants';
//import { DirectDexService } from './DirectDexService';
//import { JsonRpcProvider } from 'ethers';


const UNISWAP_V3_QUOTER_ABI = [
  {
    inputs: [
      { name: 'tokenIn', type: 'address' },
      { name: 'tokenOut', type: 'address' },
      { name: 'fee', type: 'uint24' },
      { name: 'amountIn', type: 'uint256' },
      { name: 'sqrtPriceLimitX96', type: 'uint160' }
    ],
    name: 'quoteExactInputSingle',
    outputs: [
      { name: 'amountOut', type: 'uint256' }
    ],
    stateMutability: 'nonpayable',
    type: 'function'
  }
];

const UNISWAP_V3_POOL_ABI = [
  {
    inputs: [],
    name: 'slot0',
    outputs: [
      { name: 'sqrtPriceX96', type: 'uint160' },
      { name: 'tick', type: 'int24' },
      { name: 'observationIndex', type: 'uint16' },
      { name: 'observationCardinality', type: 'uint16' },
      { name: 'observationCardinalityNext', type: 'uint16' },
      { name: 'feeProtocol', type: 'uint8' },
      { name: 'unlocked', type: 'bool' }
    ],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'liquidity',
    outputs: [{ name: '', type: 'uint128' }],
    stateMutability: 'view',
    type: 'function'
  }
];

export class UniswapV3DexService implements IDexService {
  private provider: ethers.JsonRpcProvider;                  //JsonRpcProvider
  private quoter: ethers.Contract;
  private chainId: number;
  private networkKey: string;

  constructor(provider: ethers.JsonRpcProvider, chainId: number) {      //JsonRpcProvider
    this.provider = provider;
    this.chainId = chainId;
    
    // 根据 chainId 确定网络
    const networkMap: { [key: number]: string } = {
      1: 'ETHEREUM',
      10: 'OPTIMISM', 
      42161: 'ARBITRUM',
      137: 'POLYGON',
      56: 'BSC',
      43114: 'AVALANCHE',
      81457: 'BLAST',
      169: 'MANTA'
    };
    
    this.networkKey = networkMap[chainId] || 'ETHEREUM';
    console.log(`🔍 UniswapV3DexService 构造函数: chainId=${chainId}, networkKey=${this.networkKey}`);

    const config = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS];
    this.quoter = new ethers.Contract(
      config.quoter,
      UNISWAP_V3_QUOTER_ABI,
      provider
    );
  }

  async getPool(tokenA: Token, tokenB: Token): Promise<DexPool | null> {
    try {
      console.log(`Getting Uniswap V3 pool for ${tokenA.symbol}/${tokenB.symbol}...`);

      // 处理原生代币
      const tokenAAddress = tokenA.address === 'native' ? this.getWrappedNativeAddress() : tokenA.address;
      const tokenBAddress = tokenB.address === 'native' ? this.getWrappedNativeAddress() : tokenB.address;

      console.log(`代币地址: ${tokenA.symbol}=${tokenAAddress}, ${tokenB.symbol}=${tokenBAddress}`);

      // 获取池子合约
      const poolAddress = await this.computePoolAddress(tokenAAddress, tokenBAddress);
      
      if (!poolAddress || poolAddress === ethers.ZeroAddress) {
        console.warn(`池子不存在: ${tokenA.symbol}/${tokenB.symbol}`);
        return null;
      }

      console.log(`池子地址: ${poolAddress}`);
      const pool = new ethers.Contract(poolAddress, UNISWAP_V3_POOL_ABI, this.provider);

      // 获取池子状态
      const [slot0, liquidity] = await Promise.all([
        pool.slot0(),
        pool.liquidity()
      ]);

      console.log(`池子状态: liquidity=${liquidity.toString()}, sqrtPriceX96=${slot0.sqrtPriceX96.toString()}`);

      if (liquidity.toString() === '0') {
        console.log('Pool has no liquidity');
        return null;
      }

      const sqrtPriceX96 = slot0.sqrtPriceX96;
      const price = this.calculatePrice(sqrtPriceX96, tokenA.decimals, tokenB.decimals);

      const dexInfo = {
        name: 'Uniswap V3',
        version: 'v3',
        network: this.networkKey,
        router: DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS].router,
        type: 'uniswap_v3',
        serviceFeeAddress: UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
        serviceFeePercent: UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT,
        chainId: this.chainId
      };

      return {
        token0: tokenA,
        token1: tokenB,
        token0Price: {
          toSignificant: () => price.toString()
        },
        token1Price: {
          toSignificant: () => (1 / price).toString()
        },
        dexInfo 
      };
    } catch (error) {
      console.error('Error getting Uniswap V3 pool:', error);
      return null;
    }
  }

  async getQuote(params: QuoteParams): Promise<SwapQuote> {
    const { tokenIn, tokenOut, amount } = params;

    try {
      console.log(`🔍 UniswapV3DexService.getQuote 开始:`);
      console.log(`  - 网络: ${this.networkKey} (Chain ID: ${this.chainId})`);
      console.log(`  - 输入代币: ${tokenIn.symbol} (${tokenIn.address}) [${tokenIn.network}]`);
      console.log(`  - 输出代币: ${tokenOut.symbol} (${tokenOut.address}) [${tokenOut.network}]`);
      console.log(`  - 金额: ${amount}`);
      console.log(`Getting Uniswap V3 quote for ${amount} ${tokenIn.symbol} to ${tokenOut.symbol}`);
      console.log(`🔍 网络信息: ${this.networkKey} (Chain ID: ${this.chainId})`);

      // 处理原生代币
      console.log(`🔍 处理原生代币: tokenIn.address = ${tokenIn.address}, tokenOut.address = ${tokenOut.address}`);
      const tokenInAddress = tokenIn.address === 'native' ? this.getWrappedNativeAddress() : tokenIn.address;
      const tokenOutAddress = tokenOut.address === 'native' ? this.getWrappedNativeAddress() : tokenOut.address;
      console.log(`🔍 处理后的地址: tokenInAddress = ${tokenInAddress}, tokenOutAddress = ${tokenOutAddress}`);

      // 特殊处理 Arbitrum 网络
      if (this.networkKey === 'ARBITRUM') {
        console.log('🔍 Arbitrum 网络特殊处理:');
        console.log(`  - 输入代币: ${tokenIn.symbol} (${tokenInAddress})`);
        console.log(`  - 输出代币: ${tokenOut.symbol} (${tokenOutAddress})`);
        console.log(`  - 金额: ${amount}`);
        
        // 验证 Arbitrum 代币地址
        const arbitrumTokens = {
          WETH: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
          USDC: '0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8',
          USDT: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
          DAI: '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1',
          ARB: '0x912CE59144191C1204E64559FE8253a0e49E6548'
        };
        
        const isArbitrumToken = (address: string) => {
          return Object.values(arbitrumTokens).some(arbToken => 
            arbToken.toLowerCase() === address.toLowerCase()
          );
        };
        
        if (!isArbitrumToken(tokenOutAddress)) {
          console.warn(`⚠️ 输出代币地址可能不是 Arbitrum 网络地址: ${tokenOutAddress}`);
          console.log(`🔍 已知的 Arbitrum 代币地址:`, arbitrumTokens);
        } else {
          console.log(`✅ 输出代币地址是有效的 Arbitrum 地址`);
        }
      }

      console.log(`🔍 代币地址信息:`, {
        tokenIn: { symbol: tokenIn.symbol, address: tokenInAddress },
        tokenOut: { symbol: tokenOut.symbol, address: tokenOutAddress },
        amount: amount
      });

      const amountIn = ethers.parseUnits(amount, tokenIn.decimals);
      const fee = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS].defaultFee;

      console.log(`🔍 交易参数:`, {
        tokenInAddress,
        tokenOutAddress,
        fee,
        amountIn: amountIn.toString(),
        network: this.networkKey
      });

      // 添加流动性池检查
      await this.validateLiquidityPool(tokenInAddress, tokenOutAddress, fee);

      const quote = await this.quoter.quoteExactInputSingle.staticCall(
        tokenInAddress,
        tokenOutAddress,
        fee,
        amountIn,
        0
      );

      const estimatedAmount = ethers.formatUnits(quote, tokenOut.decimals);
      const exchangeRate = (parseFloat(estimatedAmount) / parseFloat(amount)).toString();

      // 获取池子信息计算价格影响
      const pool = await this.getPool(tokenIn, tokenOut);
      const priceImpact = pool ? this.calculatePriceImpact(pool, amount, estimatedAmount) : '0';

      // 计算费用
      const poolFee = this.calculatePoolFee(estimatedAmount);
      const serviceFee = this.calculateServiceFee(estimatedAmount);

      // 估算 gas 费用
    const gasFee = this.estimateGasFee();

    // 提供 DEX 信息
    const config = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS];
    const dexInfo = {
      name: 'Uniswap V3',
      version: 'v3',
      network: this.networkKey,
      router: config.router,
      type: 'uniswap_v3',
      serviceFeeAddress: UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
      serviceFeePercent: UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT,
      chainId: this.chainId // 添加 chainId 属性
    };

    // 添加 gasFeeToken 属性 - 使用原生代币符号而不是地址
    const gasFeeToken = this.getNativeTokenSymbol(); // 使用原生代币符号（如 ETH）而不是 WETH 地址

      return {
        estimatedAmount,
        poolFee,
        serviceFee,
        priceImpact,
        exchangeRate,
        gasFee,
        gasFeeToken, // 添加此行
        dexInfo
      };
    } catch (error) {
      console.error('Error getting Uniswap V3 quote:', error);
      
      // 分析具体的错误原因
      const errorMsg = error instanceof Error ? error.message : String(error);
      
      if (errorMsg.includes('execution reverted')) {
        console.error('🚨 Uniswap V3 报价失败 - execution reverted');
        console.error('可能的原因:');
        console.error('  1. 流动性池不存在');
        console.error('  2. 代币地址错误');
        console.error('  3. 费率档位不匹配');
        console.error('  4. 代币对不支持');
        
        // 提供诊断信息
        try {
          await this.diagnoseQuoteError(tokenInAddress, tokenOutAddress, fee);
        } catch (diagError) {
          console.error('诊断过程失败:', diagError);
        }
        
        throw new Error(`Uniswap V3 报价失败: ${errorMsg}。请检查代币地址和流动性池是否存在。`);
      } else if (errorMsg.includes('insufficient')) {
        throw new Error(`余额不足: ${errorMsg}`);
      } else if (errorMsg.includes('timeout')) {
        throw new Error(`请求超时: ${errorMsg}`);
      } else {
        throw new Error(`获取报价失败: ${errorMsg}`);
      }
    }
  }

  /**
   * 验证流动性池是否存在
   */
  private async validateLiquidityPool(tokenA: string, tokenB: string, fee: number): Promise<void> {
    try {
      console.log(`🔍 验证流动性池: ${tokenA} <-> ${tokenB} (费率: ${fee})`);
      
      const config = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS];
      const factoryAddress = config.factory || '0x1F98431c8aD98523631AE4a59f267346ea31F984';
      
      const factory = new ethers.Contract(factoryAddress, [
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
      ], this.provider);
      
      const poolAddress = await factory.getPool(tokenA, tokenB, fee);
      
      if (!poolAddress || poolAddress === '0x0000000000000000000000000000000000000000') {
        throw new Error(`流动性池不存在: ${tokenA} <-> ${tokenB} (费率: ${fee})`);
      }
      
      console.log(`✅ 流动性池存在: ${poolAddress}`);
    } catch (error) {
      console.error('❌ 流动性池验证失败:', error);
      throw error;
    }
  }

  /**
   * 诊断报价错误
   */
  private async diagnoseQuoteError(tokenA: string, tokenB: string, fee: number): Promise<void> {
    console.log('🔍 开始诊断报价错误...');
    
    const diagnostics: string[] = [];
    
    try {
      // 1. 检查代币地址
      diagnostics.push(`代币A: ${tokenA}`);
      diagnostics.push(`代币B: ${tokenB}`);
      diagnostics.push(`费率: ${fee}`);
      
      // 2. 检查流动性池（多个费率）
      const poolFees = [500, 3000, 10000];
      let poolFound = false;
      
      for (const testFee of poolFees) {
        try {
          const config = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS];
          const factoryAddress = config.factory || '0x1F98431c8aD98523631AE4a59f267346ea31F984';
          
          const factory = new ethers.Contract(factoryAddress, [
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
          ], this.provider);
          
          const poolAddress = await factory.getPool(tokenA, tokenB, testFee);
          
          if (poolAddress && poolAddress !== '0x0000000000000000000000000000000000000000') {
            diagnostics.push(`✅ 找到流动性池 (费率 ${testFee}): ${poolAddress}`);
            poolFound = true;
          } else {
            diagnostics.push(`❌ 费率 ${testFee} 的池子不存在`);
          }
        } catch (error) {
          diagnostics.push(`❌ 费率 ${testFee} 检查失败`);
        }
      }
      
      if (!poolFound) {
        diagnostics.push(`❌ 未找到任何流动性池`);
        diagnostics.push(`建议: 检查代币地址是否正确，或尝试其他费率档位`);
      }
      
      // 3. 检查代币合约
      try {
        const codeA = await this.provider.getCode(tokenA);
        const codeB = await this.provider.getCode(tokenB);
        
        if (codeA === '0x') {
          diagnostics.push(`❌ 代币A合约不存在: ${tokenA}`);
        } else {
          diagnostics.push(`✅ 代币A合约存在: ${tokenA}`);
        }
        
        if (codeB === '0x') {
          diagnostics.push(`❌ 代币B合约不存在: ${tokenB}`);
        } else {
          diagnostics.push(`✅ 代币B合约存在: ${tokenB}`);
        }
      } catch (error) {
        diagnostics.push(`❌ 无法检查代币合约`);
      }
      
    } catch (error) {
      diagnostics.push(`❌ 诊断过程失败: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
    
    const diagnosis = diagnostics.join('\n');
    console.log('📊 诊断结果:\n' + diagnosis);
  }

  private estimateGasFee(): string {
    // 根据网络类型返回合理的 gas 费用估算
    const gasFeeMap: { [key: string]: string } = {
      'ETHEREUM': '0.005',      // 以太坊主网 gas 费用较高
      'ARBITRUM': '0.0001',     // Arbitrum gas 费用很低
      'OPTIMISM': '0.0001',     // Optimism gas 费用很低
      'POLYGON': '0.001',       // Polygon gas 费用中等
      'BSC': '0.0005',          // BSC gas 费用较低
      'AVALANCHE': '0.001',     // Avalanche gas 费用中等
      'BLAST': '0.0001',        // Blast gas 费用很低
      'MANTA': '0.0001'         // Manta gas 费用很低
    };
    
    const gasFee = gasFeeMap[this.networkKey] || '0.001';
    console.log(`🔍 估算 gas 费用: ${gasFee} ETH (网络: ${this.networkKey})`);
    return gasFee;
  }

  
//params: SwapParams  参数被取消
  async executeTrade(params: SwapParams): Promise<string> {
    console.log(`🔍 开始执行 Uniswap V3 交易:`);
    console.log(`  - 网络: ${this.networkKey} (Chain ID: ${this.chainId})`);
    console.log(`  - 输入代币: ${params.tokenIn.symbol} (${params.tokenIn.address})`);
    console.log(`  - 输出代币: ${params.tokenOut.symbol} (${params.tokenOut.address})`);
    console.log(`  - 金额: ${params.amount}`);
    console.log(`  - 接收者: ${params.recipient}`);
    console.log(`  - 滑点容忍度: ${params.slippageTolerance}%`);

    try {
      // 处理原生代币地址
      const tokenInAddress = params.tokenIn.address === 'native' ? this.getWrappedNativeAddress() : params.tokenIn.address;
      const tokenOutAddress = params.tokenOut.address === 'native' ? this.getWrappedNativeAddress() : params.tokenOut.address;
      
      console.log(`🔍 处理后的地址: tokenIn=${tokenInAddress}, tokenOut=${tokenOutAddress}`);

      // 获取配置
      const config = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS];
      const routerAddress = config.router;
      const fee = config.defaultFee;

      console.log(`🔍 交易配置: router=${routerAddress}, fee=${fee}`);

      // 计算最小输出金额（考虑滑点）
      // 确保滑点容忍度至少为 1%，避免 STF 错误
      const minSlippageTolerance = Math.max(params.slippageTolerance, 1.0);
      const slippageMultiplier = (100 - minSlippageTolerance) / 100;
      
      console.log(`🔍 滑点容忍度: ${params.slippageTolerance}% -> ${minSlippageTolerance}% (调整后)`);
      const amountIn = ethers.parseUnits(params.amount, params.tokenIn.decimals);
      
      // 使用 quoter 获取实际输出金额
      console.log(`🔍 获取实际输出金额...`);
      const quoter = new ethers.Contract(config.quoter, UNISWAP_V3_QUOTER_ABI, this.provider);
      const quotedAmountOut = await quoter.quoteExactInputSingle.staticCall(
        tokenInAddress,
        tokenOutAddress,
        fee,
        amountIn,
        0 // sqrtPriceLimitX96
      );
      
      console.log(`🔍 报价输出金额: ${ethers.formatUnits(quotedAmountOut, params.tokenOut.decimals)} ${params.tokenOut.symbol}`);
      
      // 应用滑点容忍度
      const minimumAmountOut = BigInt(Math.floor(Number(quotedAmountOut) * slippageMultiplier));
      console.log(`🔍 最小输出金额 (滑点 ${params.slippageTolerance}%): ${ethers.formatUnits(minimumAmountOut, params.tokenOut.decimals)} ${params.tokenOut.symbol}`);

      console.log(`🔍 交易参数: amountIn=${amountIn.toString()}, minimumAmountOut=${minimumAmountOut.toString()}`);

      // 构建交易数据
      const swapParams = {
        tokenIn: tokenInAddress,
        tokenOut: tokenOutAddress,
        fee: fee,
        recipient: params.recipient,
        deadline: Math.floor(Date.now() / 1000) + 1800, // 30分钟后过期
        amountIn: amountIn,
        amountOutMinimum: minimumAmountOut,
        sqrtPriceLimitX96: 0 // 不限制价格
      };

      console.log(`🔍 交换参数:`, swapParams);

      // 实现真实的 Uniswap V3 交易
      console.log(`🔍 开始执行真实区块链交易...`);
      
      // 使用项目内部的私钥签名
      const { privateKey } = params;
      if (!privateKey) {
        throw new Error('缺少私钥，无法签名交易');
      }

      // 创建 Web3 实例和账户
      const { createWeb3Instance } = await import('../../utils/web3');
      const web3 = createWeb3Instance(this.networkKey.toLowerCase());
      const account = web3.eth.accounts.privateKeyToAccount(privateKey);
      web3.eth.accounts.wallet.add(account);

      // 创建 ethers 钱包
      const wallet = new ethers.Wallet(privateKey, this.provider);
      
      // 获取路由器合约（使用签名器）
      const router = new ethers.Contract(routerAddress, [
        {
          "inputs": [
            {
              "components": [
                {"internalType": "address", "name": "tokenIn", "type": "address"},
                {"internalType": "address", "name": "tokenOut", "type": "address"},
                {"internalType": "uint24", "name": "fee", "type": "uint24"},
                {"internalType": "address", "name": "recipient", "type": "address"},
                {"internalType": "uint256", "name": "deadline", "type": "uint256"},
                {"internalType": "uint256", "name": "amountIn", "type": "uint256"},
                {"internalType": "uint256", "name": "amountOutMinimum", "type": "uint256"},
                {"internalType": "uint160", "name": "sqrtPriceLimitX96", "type": "uint160"}
              ],
              "internalType": "struct ISwapRouter.ExactInputSingleParams",
              "name": "params",
              "type": "tuple"
            }
          ],
          "name": "exactInputSingle",
          "outputs": [{"internalType": "uint256", "name": "amountOut", "type": "uint256"}],
          "stateMutability": "payable",
          "type": "function"
        }
      ], wallet);

      // 获取当前 gas 价格
      const gasPrice = await this.provider.getFeeData();
      console.log(`🔍 Gas 价格: ${gasPrice.gasPrice?.toString()}`);

      // 构建交易参数
      const exactInputSingleParams = {
        tokenIn: tokenInAddress,
        tokenOut: tokenOutAddress,
        fee: fee,
        recipient: params.recipient,
        deadline: Math.floor(Date.now() / 1000) + 1800, // 30分钟后过期
        amountIn: amountIn,
        amountOutMinimum: minimumAmountOut,
        sqrtPriceLimitX96: 0 // 不限制价格
      };

      console.log(`🔍 交易参数:`, exactInputSingleParams);

      // 估算 gas 限制，如果失败则使用默认值
      let gasLimit;
      try {
        gasLimit = await router.exactInputSingle.estimateGas(exactInputSingleParams);
        console.log(`🔍 估算 Gas 限制: ${gasLimit.toString()}`);
      } catch (gasError) {
        console.warn(`⚠️ Gas 估算失败，使用默认值: ${gasError.message}`);
        gasLimit = BigInt(300000); // 默认 gas 限制
      }

      // 发送交易
      const tx = await router.exactInputSingle(exactInputSingleParams, {
        gasLimit: gasLimit,
        gasPrice: gasPrice.gasPrice,
        value: params.tokenIn.address === 'native' ? amountIn : 0 // 如果是原生代币，需要发送 ETH
      });

      console.log(`🔍 交易已发送，等待确认...`);
      console.log(`🔍 交易哈希: ${tx.hash}`);

      // 等待交易确认
      const receipt = await tx.wait();
      
      console.log(`✅ 交易确认成功！`);
      console.log(`🔍 交易详情:`);
      console.log(`  - 交易哈希: ${tx.hash}`);
      console.log(`  - Gas 使用: ${receipt.gasUsed.toString()}`);
      console.log(`  - 区块号: ${receipt.blockNumber}`);
      console.log(`  - 状态: ${receipt.status === 1 ? '成功' : '失败'}`);
      
      return tx.hash;

    } catch (error) {
      console.error('❌ 交易执行失败:', error);
      throw new Error(`交易执行失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  private getWrappedNativeAddress(): string {
    console.log(`🔍 获取 ${this.networkKey} 网络的 WETH 地址`);
    
    // 根据网络返回正确的 WETH 地址
    const wethAddresses: { [key: string]: string } = {
      'ETHEREUM': '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      'ARBITRUM': '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
      'OPTIMISM': '0x4200000000000000000000000000000000000006',
      'POLYGON': '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
      'BASE': '0x4200000000000000000000000000000000000006',
      'BSC': '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', // WBNB
      'AVALANCHE': '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7' // WAVAX
    };
    
    const wethAddress = wethAddresses[this.networkKey];
    if (!wethAddress) {
      console.error(`❌ 未找到 ${this.networkKey} 网络的 WETH 地址配置`);
      throw new Error(`不支持的网络: ${this.networkKey}`);
    }
    console.log(`✅ ${this.networkKey} 网络 WETH 地址: ${wethAddress}`);
    
    return wethAddress;
  }

  private getNativeTokenSymbol(): string {
    // 根据网络返回原生代币符号
    const nativeTokenSymbols: { [key: string]: string } = {
      'ETHEREUM': 'ETH',
      'ARBITRUM': 'ETH',
      'OPTIMISM': 'ETH',
      'POLYGON': 'MATIC',
      'BSC': 'BNB',
      'AVALANCHE': 'AVAX',
      'BLAST': 'ETH',
      'MANTA': 'ETH'
    };
    
    const symbol = nativeTokenSymbols[this.networkKey] || 'ETH';
    console.log(`🔍 获取 ${this.networkKey} 网络的原生代币符号: ${symbol}`);
    return symbol;
  }

  private async computePoolAddress(tokenA: string, tokenB: string): Promise<string> {
    try {
      // 使用Uniswap V3工厂合约获取池子地址
      const config = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS];
      const factoryAddress = config.factory || '0x1F98431c8aD98523631AE4a59f267346ea31F984'; // 从配置获取或使用默认值
      const factoryABI = [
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

      const factory = new ethers.Contract(factoryAddress, factoryABI, this.provider);
      const fee = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS].defaultFee;
      
      const poolAddress = await factory.getPool(tokenA, tokenB, fee);
      
      if (!poolAddress || poolAddress === ethers.ZeroAddress) {
        console.warn(`池子不存在: ${tokenA}/${tokenB} (费率: ${fee})`);
        return ethers.ZeroAddress;
      }
      
      console.log(`找到池子地址: ${poolAddress} (${tokenA}/${tokenB}, 费率: ${fee})`);
      return poolAddress;
    } catch (error) {
      console.error('计算池子地址失败:', error);
      return ethers.ZeroAddress;
    }
  }

  private calculatePrice(sqrtPriceX96: bigint, decimalsA: number, decimalsB: number): number {
    const price = (sqrtPriceX96 * sqrtPriceX96 * BigInt(10 ** decimalsA)) / BigInt(2 ** 192) / BigInt(10 ** decimalsB);
    return Number(price);
  }

  private calculatePriceImpact(pool: DexPool, amountIn: string, amountOut: string): string {
    try {
      const expectedRate = parseFloat(pool.token0Price.toSignificant(18));
      const actualRate = parseFloat(amountOut) / parseFloat(amountIn);
      const impact = Math.abs((actualRate - expectedRate) / expectedRate * 100);
      return impact.toFixed(2);
    } catch (error) {
      console.error('Error calculating price impact:', error);
      return '0';
    }
  }

  private calculatePoolFee(amount: string): string {
    const fee = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS].defaultFee;
    return (parseFloat(amount) * fee / 1000000).toString();
  }

  private calculateServiceFee(amount: string): string {
    return (parseFloat(amount) * UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT).toString();
  }
}