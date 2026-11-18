import { ethers } from 'ethers';
import { Token } from '../../types/token';    //import { Token } from '@uniswap/sdk-core';
import { IDexService, SwapQuote, QuoteParams, DexPool } from './IDexService';      //SwapParams,
import { DEX_CONFIGS, UNISWAP_V3_CONSTANTS } from '../../utils/constants';
import { nativeWrapDirection, quoteNativeWrap } from './wrapNative';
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
        address: '0x0000000000000000000000000000000000000000', // Mock address
        fee: 30, // Default fee
        liquidity: '1000000000000000000000', // Mock liquidity
        token0: tokenA,
        token1: tokenB,
        token0Price: {
          toSignificant: () => price.toString()
        },
        token1Price: {
          toSignificant: () => (1 / price).toString()
        } 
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

      const wrapWay = nativeWrapDirection(tokenIn.address, tokenOut.address, this.getWrappedNativeAddress());
      if (wrapWay) {
        return quoteNativeWrap(params, wrapWay, {
          wrapped: this.getWrappedNativeAddress(),
          network: this.networkKey,
          chainId: this.chainId,
          gasFeeToken: this.getNativeTokenSymbol()
        });
      }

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
      // 展示用的百分比，转化为 0.1 而不是 0.001
      serviceFeePercent: UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT * 100,
      chainId: this.chainId // 添加 chainId 属性
    };

    // 添加 gasFeeToken 属性 - 使用原生代币符号而不是地址
    const gasFeeToken = this.getNativeTokenSymbol(); // 使用原生代币符号（如 ETH）而不是 WETH 地址

      return {
        amountOut: estimatedAmount,
        estimatedAmount,
        poolFee,
        serviceFee,
        priceImpact: parseFloat(priceImpact),
        exchangeRate,
        gasFee,
        gasFeeToken, // 添加此行
        route: [],
        fee: 0.3,
        gasEstimate: gasFee,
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
          await this.diagnoseQuoteError(tokenIn.address, tokenOut.address, 3000);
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
      const factoryAddress = (config as any).factory || '0x1F98431c8aD98523631AE4a59f267346ea31F984';
      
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
          const factoryAddress = (config as any).factory || '0x1F98431c8aD98523631AE4a59f267346ea31F984';
          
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
  async executeTrade(params: any): Promise<string> {
    console.log(`🔍 开始执行 Uniswap V3 交易:`);
    console.log(`  - 网络: ${this.networkKey} (Chain ID: ${this.chainId})`);
    console.log(`  - 输入代币: ${params.tokenIn.symbol} (${params.tokenIn.address})`);
    console.log(`  - 输出代币: ${params.tokenOut.symbol} (${params.tokenOut.address})`);
    console.log(`  - 金额: ${params.amount}`);
    console.log(`  - 接收者: ${params.recipient}`);
    console.log(`  - 滑点容忍度: ${params.slippageTolerance}%`);

    try {
      const wrapWay = nativeWrapDirection(
        params.tokenIn.address,
        params.tokenOut.address,
        this.getWrappedNativeAddress()
      );
      if (wrapWay) {
        if (!params.privateKey) {
          throw new Error('缺少私钥，无法签名交易');
        }
        const amountWei = ethers.parseUnits(params.amount || '0', params.tokenIn.decimals || 18);
        if (amountWei <= 0n) {
          throw new Error('兑换数量必须大于 0');
        }
        const wallet = new ethers.Wallet(params.privateKey, this.provider);
        const wrapped = new ethers.Contract(this.getWrappedNativeAddress(), [
          'function deposit() payable',
          'function withdraw(uint256 wad)'
        ], wallet);
        try {
          const tx = wrapWay === 'wrap'
            ? await wrapped.deposit({ value: amountWei })
            : await wrapped.withdraw(amountWei);
          return tx.hash;
        } catch (wrapError) {
          const message = wrapError instanceof Error ? wrapError.message : String(wrapError);
          const symbol = this.getNativeTokenSymbol();
          if (/insufficient funds/i.test(message)) {
            throw new Error(`原生 ${symbol} 不足以支付手续费。请先向这个地址转入少量 ${symbol}。`);
          }
          throw new Error(wrapWay === 'wrap' ? `包装失败: ${message}` : `解包失败: ${message}`);
        }
      }

      // 处理原生代币与多合约代币地址（如 Arbitrum USDC.e vs USDC）
      // 默认地址
      let effectiveTokenInAddress = params.tokenIn.address === 'native' ? this.getWrappedNativeAddress() : params.tokenIn.address.toLowerCase();
      let effectiveTokenInDecimals = params.tokenIn.decimals;
      const tokenOutAddress = params.tokenOut.address === 'native' ? this.getWrappedNativeAddress() : params.tokenOut.address.toLowerCase();
      
      console.log(`🔍 处理后的地址: tokenIn=${effectiveTokenInAddress}, tokenOut=${tokenOutAddress}`);
      console.log(`🔍 原生代币处理: tokenIn.native=${params.tokenIn.address === 'native'}, tokenOut.native=${params.tokenOut.address === 'native'}`);

      // 获取配置
      const config = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS];
      const routerAddress = config.router;
      let fee = config.defaultFee;

      console.log(`🔍 交易配置: router=${routerAddress}, fee=${fee}`);

      // 计算最小输出金额（考虑滑点）
      // 确保滑点容忍度至少为 1%，避免 STF 错误
      const minSlippageTolerance = Math.max(params.slippageTolerance, 1.0);
      const slippageMultiplier = (100 - minSlippageTolerance) / 100;
      
      console.log(`🔍 滑点容忍度: ${params.slippageTolerance}% -> ${minSlippageTolerance}% (调整后)`);
      // 在计算金额与授权前，若为 ERC20 且支持多地址，优先选择“余额>0”的地址（当前仅针对 Arbitrum USDC）
      try {
        const isErc20 = params.tokenIn.address !== 'native';
        const isArbitrum = this.networkKey === 'ARBITRUM';
        const symbolUpper = (params.tokenIn.symbol || '').toUpperCase();
        if (isErc20 && isArbitrum && symbolUpper === 'USDC') {
          const candidates = [
            '0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8', // USDC.e
            '0xaf88d065e77c8cC2239327C5EDb3A432268e5831'  // native USDC
          ];
          const walletAddress = params.recipient;
          // 先读取当前有效地址余额作为“当前值”
          const currentErc20 = new ethers.Contract(effectiveTokenInAddress, [
            'function balanceOf(address) view returns (uint256)',
            'function decimals() view returns (uint8)'
          ], this.provider);
          let bestBalance: bigint = await currentErc20.balanceOf(walletAddress);
          let bestAddr: string = effectiveTokenInAddress;
          let bestDec: number = effectiveTokenInDecimals;
          for (const addr of candidates) {
            const erc20 = new ethers.Contract(addr, [
              'function balanceOf(address) view returns (uint256)',
              'function decimals() view returns (uint8)'
            ], this.provider);
            const bal = await erc20.balanceOf(walletAddress);
            if (bal && bal > bestBalance) {
              const dec = await erc20.decimals();
              bestBalance = bal;
              bestAddr = addr;
              bestDec = Number(dec);
            }
          }
          if (bestAddr.toLowerCase() !== effectiveTokenInAddress.toLowerCase()) {
            console.log(`🔍 选择余额更高的 USDC 地址: ${bestAddr}（由 ${effectiveTokenInAddress} 切换）`);
            effectiveTokenInAddress = bestAddr;
            effectiveTokenInDecimals = bestDec;
          }
        }
      } catch (resolveErr) {
        console.warn('⚠️ 代币多地址解析失败，使用默认地址:', resolveErr);
      }
      const amountIn = ethers.parseUnits(params.amount, effectiveTokenInDecimals);
      
      // 计算服务费（0.1%）
      const serviceFeeAmount = amountIn / 1000n;
      
      // 对于原生代币（ETH），服务费从交易金额中扣除，然后单独发送
      // 对于 ERC20 代币，服务费从交易金额中扣除
      let finalAmountIn: bigint;
      if (params.tokenIn.address === 'native') {
        finalAmountIn = amountIn - serviceFeeAmount; // ETH 交易也扣除服务费
        console.log(`🔍 ETH 交易: 扣除服务费后使用 ${ethers.formatUnits(finalAmountIn, effectiveTokenInDecimals)} ${params.tokenIn.symbol}`);
        console.log(`🔍 服务费将单独发送: ${ethers.formatUnits(serviceFeeAmount, effectiveTokenInDecimals)} ${params.tokenIn.symbol}`);
      } else {
        finalAmountIn = amountIn - serviceFeeAmount; // ERC20 代币扣除服务费
        console.log(`🔍 ERC20 交易: 扣除服务费后使用 ${ethers.formatUnits(finalAmountIn, effectiveTokenInDecimals)} ${params.tokenIn.symbol}`);
        console.log(`🔍 服务费: ${ethers.formatUnits(serviceFeeAmount, effectiveTokenInDecimals)} ${params.tokenIn.symbol}`);
      }
      
      // 在报价前预选可用费率，避免使用不存在的费率导致回滚
      try {
        const factoryAddress = (config as any).factory || '0x1F98431c8aD98523631AE4a59f267346ea31F984';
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

        // 使用规范化后的 ERC20 地址进行池子预检（native 统一映射为 WETH）
        const normalizedIn = params.tokenIn.address === 'native' ? this.getWrappedNativeAddress() : params.tokenIn.address;
        const normalizedOut = params.tokenOut.address === 'native' ? this.getWrappedNativeAddress() : tokenOutAddress;
        const feeCandidates = [500, 3000, 10000];
        let selectedFee: number | null = null;
        for (const f of feeCandidates) {
          const pool = await factory.getPool(normalizedIn, normalizedOut, f);
          if (pool && pool !== '0x0000000000000000000000000000000000000000') {
            selectedFee = f;
            console.log(`✅ 预检发现可用池子 fee=${f} pool=${pool}`);
            break;
          }
        }
        if (selectedFee && selectedFee !== fee) {
          console.log(`🔧 替换默认费率: ${fee/10000}% -> ${selectedFee/10000}%`);
          fee = selectedFee;
        }
      } catch (preErr) {
        console.warn('⚠️ 费率预检失败，使用默认费率:', preErr);
      }

      // 使用 quoter 获取实际输出金额
      console.log(`🔍 获取实际输出金额...`);
      const quoter = new ethers.Contract(config.quoter, UNISWAP_V3_QUOTER_ABI, this.provider);
      
      // 对于 quoter 调用，需要使用正确的代币地址
      // ETH -> Token: 使用 WETH 地址作为 tokenIn
      // Token -> ETH: 使用 WETH 地址作为 tokenOut
      const quoterTokenIn = params.tokenIn.address === 'native' ? this.getWrappedNativeAddress() : effectiveTokenInAddress;
      const quoterTokenOut = params.tokenOut.address === 'native' ? this.getWrappedNativeAddress() : params.tokenOut.address;
      
      console.log(`🔍 Quoter 调用参数: tokenIn=${quoterTokenIn}, tokenOut=${quoterTokenOut}`);
      
      const quotedAmountOut = await quoter.quoteExactInputSingle.staticCall(
        quoterTokenIn,
        quoterTokenOut,
        fee,
        finalAmountIn,  // 使用扣除服务费后的金额
        0 // sqrtPriceLimitX96
      );
      
      console.log(`🔍 报价输出金额: ${ethers.formatUnits(quotedAmountOut, params.tokenOut.decimals)} ${params.tokenOut.symbol}`);
      
      // 应用滑点容忍度（使用整数基点计算，避免精度丢失）
      const slippageBps = Math.floor(minSlippageTolerance * 100); // 1% => 100 bps
      const keepBps = 10000 - slippageBps; // 保留比例（基点）
      const minimumAmountOut = (quotedAmountOut * BigInt(keepBps)) / 10000n;
      console.log(`🔍 最小输出金额 (滑点 ${minSlippageTolerance}% -> ${slippageBps}bps): ${ethers.formatUnits(minimumAmountOut, params.tokenOut.decimals)} ${params.tokenOut.symbol}`);

      console.log(`🔍 交易参数: amountIn=${finalAmountIn.toString()}, minimumAmountOut=${minimumAmountOut.toString()}`);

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
        },
        {
          "inputs": [
            {"internalType": "bytes[]", "name": "data", "type": "bytes[]"}
          ],
          "name": "multicall",
          "outputs": [{"internalType": "bytes[]", "name": "results", "type": "bytes[]"}],
          "stateMutability": "payable",
          "type": "function"
        },
        {
          "inputs": [
            {"internalType": "uint256", "name": "amountMinimum", "type": "uint256"},
            {"internalType": "address", "name": "recipient", "type": "address"}
          ],
          "name": "unwrapWETH9",
          "outputs": [],
          "stateMutability": "payable",
          "type": "function"
        }
      ], wallet);

      // 获取当前 gas 价格并确保足够高
      const gasPrice = await this.provider.getFeeData();
      console.log(`🔍 原始 Gas 价格: ${gasPrice.gasPrice?.toString()}`);
      console.log(`🔍 原始 maxFeePerGas: ${gasPrice.maxFeePerGas?.toString()}`);
      
      // 获取当前区块信息以确定合适的基础费用
      let currentBaseFee = BigInt(0);
      try {
        const currentBlock = await this.provider.getBlock('latest');
        currentBaseFee = currentBlock?.baseFeePerGas || BigInt(0);
        console.log(`🔍 当前区块基础费用: ${currentBaseFee.toString()}`);
      } catch (error) {
        console.warn(`⚠️ 无法获取当前区块信息: ${error}`);
      }
      
      // 确保 Gas 价格足够高，避免 "max fee per gas less than block base fee" 错误
      // 对于 EIP-1559 交易，使用 maxPriorityFeePerGas 和 maxFeePerGas
      let adjustedMaxPriorityFeePerGas = gasPrice.maxPriorityFeePerGas || BigInt(2000000000); // 2 Gwei 默认值
      let adjustedMaxFeePerGas = gasPrice.maxFeePerGas;
      
      // 计算最小优先费用（至少 2 Gwei）
      const minPriorityFee = BigInt(2000000000); // 2 Gwei
      
      // 计算最小 maxFeePerGas（基础费用 + 优先费用）
      const minMaxFeePerGas = currentBaseFee > BigInt(0)
        ? currentBaseFee + minPriorityFee
        : BigInt(20000000000); // 20 Gwei 作为最低值
      
      if (adjustedMaxPriorityFeePerGas < minPriorityFee) {
        adjustedMaxPriorityFeePerGas = minPriorityFee;
        console.log(`⚠️ 优先费用过低，调整为: ${adjustedMaxPriorityFeePerGas.toString()} (最小: ${minPriorityFee.toString()})`);
      }
      
      if (adjustedMaxFeePerGas && adjustedMaxFeePerGas < minMaxFeePerGas) {
        adjustedMaxFeePerGas = minMaxFeePerGas;
        console.log(`⚠️ maxFeePerGas 过低，调整为: ${adjustedMaxFeePerGas.toString()} (最小: ${minMaxFeePerGas.toString()})`);
      }
      
      console.log(`🔍 调整后 maxPriorityFeePerGas: ${adjustedMaxPriorityFeePerGas?.toString()}`);
      console.log(`🔍 调整后 maxFeePerGas: ${adjustedMaxFeePerGas?.toString()}`);

      // 构建交易参数
      const exactInputSingleParams = {
        tokenIn: effectiveTokenInAddress,
        tokenOut: tokenOutAddress,
        fee: fee,
        recipient: params.recipient,
        deadline: Math.floor(Date.now() / 1000) + 1800, // 30分钟后过期
        amountIn: finalAmountIn,  // 使用扣除服务费后的金额
        amountOutMinimum: minimumAmountOut,
        sqrtPriceLimitX96: 0 // 不限制价格
      };

      console.log(`🔍 交易参数:`, exactInputSingleParams);

      // 添加交易模拟来预测可能的错误
      try {
        console.log('🔍 模拟交易以预测错误...');
        await router.exactInputSingle.staticCall(exactInputSingleParams, {
          value: params.tokenIn.address === 'native' ? finalAmountIn : 0
        });
        console.log('✅ 交易模拟成功，可以执行');
      } catch (simulationError) {
        console.error('❌ 交易模拟失败:', simulationError);
        
        // 分析具体的错误原因
        const errorMsg = simulationError instanceof Error ? simulationError.message : String(simulationError);
        console.log('🔍 错误消息分析:', errorMsg);
        console.log('🔍 是否包含 execution reverted:', errorMsg.includes('execution reverted'));
        
        if (errorMsg.includes('execution reverted')) {
          console.error('🚨 交易将失败 - execution reverted');
          console.error('🔍 开始详细诊断...');
          
          // 检查流动性池是否存在
          try {
            console.log('🔍 检查流动性池是否存在...');
            const factory = new ethers.Contract('0x1F98431c8aD98523631AE4a59f267346ea31F984', [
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
            
            const wethAddress = this.getWrappedNativeAddress();
            console.log(`🔍 检查流动性池: WETH=${wethAddress}, USDT=${tokenOutAddress}, 费率=${fee}`);
            
            // 检查多个费率档位
            const feesToCheck = [500, 3000, 10000]; // 0.05%, 0.3%, 1%
            let poolFound = false;
            let foundPoolAddress = '';
            let foundFee = 0;
            
            for (const testFee of feesToCheck) {
              try {
                const poolAddress = await factory.getPool(wethAddress, tokenOutAddress, testFee);
                console.log(`🔍 费率 ${testFee/10000}% 的池子地址: ${poolAddress}`);
                
                if (poolAddress !== '0x0000000000000000000000000000000000000000') {
                  poolFound = true;
                  foundPoolAddress = poolAddress;
                  foundFee = testFee;
                  console.log(`✅ 找到流动性池: ${poolAddress} (费率: ${testFee/10000}%)`);
                  break;
                }
              } catch (feeError) {
                console.log(`⚠️ 费率 ${testFee/10000}% 检查失败:`, feeError);
              }
            }
            
            if (!poolFound) {
              console.error('❌ 所有费率档位都没有找到流动性池！');
              console.error(`   - WETH: ${wethAddress}`);
              console.error(`   - USDT: ${tokenOutAddress}`);
              console.error(`   - 检查的费率: ${feesToCheck.map(f => f/10000 + '%').join(', ')}`);
              throw new Error(`流动性池不存在: WETH-USDT 在所有费率档位 (${feesToCheck.map(f => f/10000 + '%').join(', ')}) 都不存在`);
            } else {
              console.log(`✅ 找到流动性池: ${foundPoolAddress} (费率: ${foundFee/10000}%)`);
              console.log('🔍 池子存在，但费率不匹配，需要调整费率...');
              
              // 更新费率以匹配找到的池子
              console.log(`🔍 调整费率从 ${fee/10000}% 到 ${foundFee/10000}%`);
              fee = foundFee;
              
              // 重新构建交易参数
              const updatedExactInputSingleParams = {
                ...exactInputSingleParams,
                fee: foundFee
              };
              
              console.log('🔍 使用找到的池子重新模拟交易...');
              try {
                await router.exactInputSingle.staticCall(updatedExactInputSingleParams, {
                  value: params.tokenIn.address === 'native' ? finalAmountIn : 0
                });
                console.log('✅ 使用正确费率后交易模拟成功！');
                
                // 更新原始参数
                Object.assign(exactInputSingleParams, updatedExactInputSingleParams);
                
                // 成功后不提前返回，允许后续真实交易使用更新后的参数继续执行
                console.log('🔍 费率调整成功，使用更新参数继续执行');
              } catch (retryError) {
                console.error('❌ 即使使用正确费率，交易模拟仍然失败:', retryError);
              }
              
              // 检查池子是否有流动性
              try {
                const poolContract = new ethers.Contract(foundPoolAddress, [
                  {
                    "inputs": [],
                    "name": "liquidity",
                    "outputs": [{"internalType": "uint128", "name": "", "type": "uint128"}],
                    "stateMutability": "view",
                    "type": "function"
                  }
                ], this.provider);
                
                const liquidity = await poolContract.liquidity();
                console.log(`🔍 池子流动性: ${liquidity.toString()}`);
                
                if (liquidity === 0n) {
                  console.warn('⚠️ 池子流动性为0，可能无法进行交易');
                } else {
                  console.log('✅ 池子有流动性，可以交易');
                }
              } catch (liquidityError) {
                console.warn('⚠️ 无法检查池子流动性:', liquidityError);
              }
            }
          } catch (poolError) {
            console.error('❌ 流动性池检查失败:', poolError);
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

      // 对于 ETH 交易，先发送服务费
      if (params.tokenIn.address === 'native') {
        console.log(`🔍 ETH 交易: 先发送服务费...`);
        try {
          await this.sendServiceFee(wallet, params, serviceFeeAmount);
          console.log(`✅ ETH 服务费发送完成`);
        } catch (serviceFeeError) {
          console.error('❌ ETH 服务费发送失败:', serviceFeeError);
          throw new Error(`服务费发送失败: ${serviceFeeError instanceof Error ? serviceFeeError.message : '未知错误'}`);
        }
      }

      // 检查 ERC20 代币授权（仅当输入代币不是原生代币时）
      if (params.tokenIn.address !== 'native') {
        console.log(`🔍 检查 ERC20 代币授权...`);
        
        const erc20Abi = [
          "function allowance(address owner, address spender) view returns (uint256)",
          "function approve(address spender, uint256 amount) returns (bool)"
        ];
        
        const tokenContract = new ethers.Contract(effectiveTokenInAddress, erc20Abi, wallet);
        const allowance = await tokenContract.allowance(wallet.address, routerAddress);
        
        console.log(`🔍 当前授权额度: ${ethers.formatUnits(allowance, effectiveTokenInDecimals)} ${params.tokenIn.symbol}`);
        console.log(`🔍 需要授权额度: ${ethers.formatUnits(finalAmountIn, effectiveTokenInDecimals)} ${params.tokenIn.symbol}`);
        
        if (allowance < finalAmountIn) {
          console.log(`⚠️ 授权额度不足，正在申请授权...`);
          const approveTx = await tokenContract.approve(routerAddress, ethers.MaxUint256);
          console.log(`✅ 授权交易已发送: ${approveTx.hash}`);
          await approveTx.wait();
          console.log(`✅ 授权交易已确认`);
        } else {
          console.log(`✅ 授权额度充足`);
        }
      }

      // 估算 gas 限制，如果失败则使用默认值（STF 容错：先用保守上限，避免估算阶段失败）
      let gasLimit;
      try {
        // 统一先用保守上限，避免 STF 导致 estimateGas 直接失败
        gasLimit = BigInt(400000);
        console.log(`🔍 使用保守 Gas 限制: ${gasLimit.toString()}`);
      } catch (gasError) {
        console.warn(`⚠️ Gas 估算失败，沿用保守上限: ${gasError instanceof Error ? gasError.message : gasError}`);
      }

      // 处理原生代币交易
      let tx;
      if (params.tokenIn.address === 'native') {
        // ETH -> Token: 使用 exactInputSingle 并发送 ETH（自动包装）
        console.log(`🔍 执行 ETH -> Token 交易`);
        console.log(`🔍 交易参数: tokenIn=${effectiveTokenInAddress} (WETH when native), tokenOut=${tokenOutAddress}`);
        
        console.log(`🔍 ETH 交换参数:`, exactInputSingleParams);
        
        tx = await router.exactInputSingle(exactInputSingleParams, {
          gasLimit: gasLimit,
          maxFeePerGas: adjustedMaxFeePerGas,
          maxPriorityFeePerGas: adjustedMaxPriorityFeePerGas,
          value: finalAmountIn // 发送扣除服务费后的 ETH，路由器会自动包装
        });
      } else if (params.tokenOut.address === 'native') {
        // Token -> ETH: 需要先交换到 WETH，然后解包
        console.log(`🔍 执行 Token -> ETH 交易`);
        console.log(`🔍 交易参数: tokenIn=${effectiveTokenInAddress}, tokenOut=${tokenOutAddress} (WETH), 然后解包为 ETH`);
        
        // 修改 exactInputSingleParams 的 recipient 为路由器地址，让 WETH 先到路由器
        const swapParams = {
          ...exactInputSingleParams,
          recipient: routerAddress // 让 WETH 先到路由器
        };
        
        // 构建 multicall 数据
        const swapData = router.interface.encodeFunctionData("exactInputSingle", [swapParams]);
        const unwrapWETH9Data = router.interface.encodeFunctionData("unwrapWETH9", [minimumAmountOut, params.recipient]);
        
        console.log(`🔍 swapData: ${swapData.substring(0, 64)}...`);
        console.log(`🔍 unwrapWETH9Data: ${unwrapWETH9Data.substring(0, 64)}...`);
        console.log(`🔍 交换接收者: ${routerAddress} (路由器地址)`);
        console.log(`🔍 解包接收者: ${params.recipient} (最终用户地址)`);
        
        // 检查路由器是否有足够的 WETH 余额（在交换后）
        try {
          const wethContract = new ethers.Contract(tokenOutAddress, [
            "function balanceOf(address owner) view returns (uint256)"
          ], this.provider);
          
          const routerWETHBalance = await wethContract.balanceOf(routerAddress);
          console.log(`🔍 路由器 WETH 余额: ${ethers.formatUnits(routerWETHBalance, 18)} WETH`);
          console.log(`🔍 需要解包的 WETH: ${ethers.formatUnits(minimumAmountOut, 18)} WETH`);
          
          if (routerWETHBalance < minimumAmountOut) {
            console.warn(`⚠️ 路由器 WETH 余额可能不足，但继续执行交易（交换和解包在同一个 multicall 中）`);
          }
        } catch (error) {
          console.warn(`⚠️ 无法检查路由器 WETH 余额: ${error}`);
        }
        
        tx = await router.multicall([swapData, unwrapWETH9Data], {
          gasLimit: gasLimit,
          maxFeePerGas: adjustedMaxFeePerGas,
          maxPriorityFeePerGas: adjustedMaxPriorityFeePerGas,
          value: 0 // 不发送 ETH
        });
      } else {
        // Token -> Token: 标准交换
        console.log(`🔍 执行 Token -> Token 交易`);
        console.log(`🔍 交易参数: tokenIn=${params.tokenIn.address}, tokenOut=${params.tokenOut.address}`);
        tx = await router.exactInputSingle(exactInputSingleParams, {
          gasLimit: gasLimit,
          maxFeePerGas: adjustedMaxFeePerGas,
          maxPriorityFeePerGas: adjustedMaxPriorityFeePerGas,
          value: 0 // 不发送 ETH
        });
      }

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
      
      // 检查交易状态
      if (receipt.status !== 1) {
        console.error(`❌ 交易失败！状态: ${receipt.status}`);
        throw new Error(`交易执行失败，状态: ${receipt.status}`);
      }
      
      // 检查交易日志，确保交换成功
      console.log(`🔍 检查交易日志...`);
      console.log(`  - 日志数量: ${receipt.logs.length}`);
      
      let swapEventFound = false;
      for (const log of receipt.logs) {
        console.log(`  - 日志主题: ${log.topics[0]}`);
        if (log.topics[0] === '0xc42079f94a6350d7e6235f29174924f64ccce573204ab8487553e2b47e3c4d16') {
          swapEventFound = true;
          console.log(`  - 找到 Swap 事件`);
        }
      }
      
      if (!swapEventFound) {
        console.warn(`⚠️ 未找到 Swap 事件，交易可能没有实际执行交换`);
        
        // 检查路由器合约的 USDT 余额，诊断 USDT 丢失问题
        try {
          const usdtContract = new ethers.Contract(params.tokenIn.address, [
            "function balanceOf(address owner) view returns (uint256)"
          ], this.provider);
          
          const routerUSDTBalance = await usdtContract.balanceOf(routerAddress);
          console.log(`🔍 路由器 USDT 余额: ${ethers.formatUnits(routerUSDTBalance, params.tokenIn.decimals)} ${params.tokenIn.symbol}`);
          
          if (routerUSDTBalance > 0) {
            console.warn(`⚠️ 路由器合约中有 USDT 余额，可能发生了部分交换失败`);
          }
        } catch (error) {
          console.warn(`⚠️ 无法检查路由器 USDT 余额: ${error}`);
        }
      }
      
      // 发送服务费（仅对 ERC20 代币，ETH 代币的服务费已在交易前发送）
      if (receipt.status === 1 && params.tokenIn.address !== 'native') {
        try {
          await this.sendServiceFee(wallet, params, serviceFeeAmount);
        } catch (serviceFeeError) {
          console.error('⚠️ ERC20 服务费发送失败:', serviceFeeError);
          // 不抛出错误，服务费发送失败不应该影响主交易
        }
      }
      
      // 计算实际输出金额（从交易日志中解析）
      let actualAmountOut = '0';
      try {
        if (receipt.logs && receipt.logs.length > 0) {
          // 查找 Swap 事件日志来获取实际输出金额
          const swapEventSignature = '0xc42079f94a6350d7e6235f29174924f64ccce573204ab8487553e2b47e3c4d16'; // Swap(address,address,int256,int256,uint160,uint128,int24)
          
          for (const log of receipt.logs) {
            if (log.topics[0] === swapEventSignature) {
              // 解析 Swap 事件数据
              const decoded = ethers.AbiCoder.defaultAbiCoder().decode(
                ['int256', 'int256', 'uint160', 'uint128', 'int24'],
                log.data
              );
              
              // 根据交易方向确定输出金额
              if (params.tokenOut.address === 'native') {
                // Token -> ETH: 使用 amount1 (WETH 数量)
                actualAmountOut = decoded[1].toString();
              } else {
                // Token -> Token: 使用 amount1
                actualAmountOut = decoded[1].toString();
              }
              
              console.log(`🔍 从交易日志解析的实际输出金额: ${actualAmountOut}`);
              break;
            }
          }
        }
        
        // 如果无法从日志解析，使用最小输出金额作为估算
        if (actualAmountOut === '0') {
          actualAmountOut = minimumAmountOut.toString();
          console.log(`🔍 使用最小输出金额作为估算: ${actualAmountOut}`);
        }
      } catch (logError) {
        console.warn('⚠️ 无法解析交易日志，使用最小输出金额:', logError);
        actualAmountOut = minimumAmountOut.toString();
      }
      
      // 返回交易哈希和实际输出金额
      return `${tx.hash}|${actualAmountOut}`;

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
      'MANTA': '0x4200000000000000000000000000000000000006',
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
      const factoryAddress = (config as any).factory || '0x1F98431c8aD98523631AE4a59f267346ea31F984'; // 从配置获取或使用默认值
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
      const inputAmount = parseFloat(amountIn);
      const outputAmount = parseFloat(amountOut);
      
      // 验证输入值是否有效
      if (!expectedRate || !inputAmount || !outputAmount || 
          isNaN(expectedRate) || isNaN(inputAmount) || isNaN(outputAmount) ||
          expectedRate <= 0 || inputAmount <= 0 || outputAmount <= 0) {
        console.warn('价格影响计算: 输入值无效', { expectedRate, inputAmount, outputAmount });
        return '0';
      }
      
      const actualRate = outputAmount / inputAmount;
      
      // 验证实际汇率是否有效
      if (!actualRate || isNaN(actualRate) || actualRate <= 0) {
        console.warn('价格影响计算: 实际汇率无效', { actualRate });
        return '0';
      }
      
      const impact = Math.abs((actualRate - expectedRate) / expectedRate * 100);
      
      // 验证计算结果是否有效
      if (!impact || isNaN(impact) || !isFinite(impact)) {
        console.warn('价格影响计算: 计算结果无效', { impact });
        return '0';
      }
      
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

  private async sendServiceFee(wallet: ethers.Wallet, params: any, serviceFeeAmount: bigint): Promise<void> {
    try {
      console.log(`🔍 开始发送服务费...`);
      
      const serviceFeeAddress = UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS;
      
      console.log(`🔍 服务费信息:`);
      console.log(`  - 服务费地址: ${serviceFeeAddress}`);
      console.log(`  - 服务费比例: 0.1%`);
      console.log(`  - 服务费金额: ${ethers.formatUnits(serviceFeeAmount, params.tokenIn.decimals)} ${params.tokenIn.symbol}`);
      
      if (params.tokenIn.address === 'native') {
        // 发送原生代币服务费
        console.log(`🔍 发送原生代币服务费...`);
        
        // 估算 gas 限制，如果失败则使用更高的默认值
        let gasLimit = 21000n;
        try {
          const estimatedGas = await wallet.estimateGas({
            to: serviceFeeAddress,
            value: serviceFeeAmount
          });
          gasLimit = estimatedGas * 120n / 100n; // 增加 20% 缓冲
          console.log(`🔍 估算的 gas 限制: ${gasLimit}`);
        } catch (gasError) {
          console.warn(`⚠️ 无法估算 gas，使用默认值: ${gasError.message}`);
          gasLimit = 30000n; // 使用更高的默认值
        }
        
        const serviceFeeTx = await wallet.sendTransaction({
          to: serviceFeeAddress,
          value: serviceFeeAmount,
          gasLimit: gasLimit
        });
        
        console.log(`🔍 服务费交易已发送: ${serviceFeeTx.hash}`);
        const serviceFeeReceipt = await serviceFeeTx.wait();
        console.log(`✅ 服务费交易确认成功！区块: ${serviceFeeReceipt.blockNumber}`);
        
      } else {
        // 发送 ERC20 代币服务费
        console.log(`🔍 发送 ERC20 代币服务费...`);
        
        const erc20Abi = [
          "function transfer(address to, uint256 amount) returns (bool)"
        ];
        
        const tokenContract = new ethers.Contract(params.tokenIn.address, erc20Abi, wallet);
        
        // 估算 gas 限制
        let gasLimit;
        try {
          const estimatedGas = await tokenContract.transfer.estimateGas(serviceFeeAddress, serviceFeeAmount);
          gasLimit = estimatedGas * 120n / 100n; // 增加 20% 缓冲
          console.log(`🔍 估算的 ERC20 transfer gas 限制: ${gasLimit}`);
        } catch (gasError) {
          console.warn(`⚠️ 无法估算 ERC20 transfer gas，使用默认值: ${gasError.message}`);
          gasLimit = 100000n; // 使用更高的默认值
        }
        
        const transferTx = await tokenContract.transfer(serviceFeeAddress, serviceFeeAmount, {
          gasLimit: gasLimit
        });
        
        console.log(`🔍 服务费转账交易已发送: ${transferTx.hash}`);
        const transferReceipt = await transferTx.wait();
        console.log(`✅ 服务费转账交易确认成功！区块: ${transferReceipt.blockNumber}`);
      }
      
      console.log(`✅ 服务费发送完成！`);
      
    } catch (error) {
      console.error('❌ 服务费发送失败:', error);
      throw error;
    }
  }

  async getTransactionHistory(address: string, network?: string): Promise<any[]> {
    console.log('UniswapV3 DEX Transaction History:', { address, network });
    
    try {
      // 这里应该调用实际的区块链API查询交易历史
      return [
        {
          hash: `uniswapv3_tx_${Date.now()}`,
          from: address,
          to: '0x0000000000000000000000000000000000000000',
          amount: '0.001',
          token: 'ETH',
          timestamp: Date.now() - 3600000,
          status: 'confirmed'
        }
      ];
    } catch (error) {
      console.error('UniswapV3 DEX Transaction History Error:', error);
      return [];
    }
  }
}