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
      { name: 'amountOut', type: 'uint256' },
      { name: 'sqrtPriceX96After', type: 'uint160' },
      { name: 'initializedTicksCrossed', type: 'uint32' },
      { name: 'gasEstimate', type: 'uint256' }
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
    this.networkKey = Object.keys(DEX_CONFIGS).find(
      key => DEX_CONFIGS[key as keyof typeof DEX_CONFIGS].type === 'uniswap_v3'
    ) || 'ETHEREUM';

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

      // 获取池子合约
      const poolAddress = await this.computePoolAddress(tokenAAddress, tokenBAddress);
      const pool = new ethers.Contract(poolAddress, UNISWAP_V3_POOL_ABI, this.provider);

      // 获取池子状态
      const [slot0, liquidity] = await Promise.all([
        pool.slot0(),
        pool.liquidity()
      ]);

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
      console.log(`Getting Uniswap V3 quote for ${amount} ${tokenIn.symbol} to ${tokenOut.symbol}`);

      // 处理原生代币
      const tokenInAddress = tokenIn.address === 'native' ? this.getWrappedNativeAddress() : tokenIn.address;
      const tokenOutAddress = tokenOut.address === 'native' ? this.getWrappedNativeAddress() : tokenOut.address;

      const amountIn = ethers.parseUnits(amount, tokenIn.decimals);
      const fee = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS].defaultFee;

      const quote = await this.quoter.quoteExactInputSingle(
        tokenInAddress,
        tokenOutAddress,
        fee,
        amountIn,
        0
      );

      const estimatedAmount = ethers.formatUnits(quote.amountOut, tokenOut.decimals);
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

    // 添加 gasFeeToken 属性
    const gasFeeToken = this.getWrappedNativeAddress(); // 假设使用 WETH 或其他原生代币作为 gas 费用代币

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
      throw error;
    }
  }

  private estimateGasFee(): string {
    // 这里可以根据实际情况估算 gas 费用，例如通过查询网络状态或使用默认值
    // 这里简单返回一个模拟值
    return '0.001'; // 单位为 ETH 或其他原生代币
  }

  
//params: SwapParams  参数被取消
  async executeTrade(): Promise<string> {
    // TODO: Implement Uniswap V3 swap execution logic using params
    throw new Error('Uniswap V3 swap execution not implemented');
  }

  private getWrappedNativeAddress(): string {
    const networkTokens = Object.values(TOKENS).filter(
      token => token.network === this.networkKey && token.symbol === 'WETH'
    );
    return networkTokens[0]?.address || UNISWAP_V3_CONSTANTS.TOKEN_ADDRESSES.WETH;
  }

  private async computePoolAddress(tokenA: string, tokenB: string): Promise<string> {
    // 简化版的池子地址计算，实际应该使用Uniswap SDK
    const [token0, token1] = tokenA.toLowerCase() < tokenB.toLowerCase()
      ? [tokenA, tokenB]
      : [tokenB, tokenA];

    const fee = DEX_CONFIGS[this.networkKey as keyof typeof DEX_CONFIGS].defaultFee;
    
    // 这里应该使用实际的池子地址计算逻辑
    // 当前返回一个模拟的地址
    return ethers.getCreateAddress({
      from: UNISWAP_V3_CONSTANTS.ROUTER_ADDRESS,
      nonce: ethers.toBigInt(
        ethers.keccak256(
          ethers.concat([
            ethers.toUtf8Bytes('UNISWAP-V3-POOL'),
            ethers.zeroPadValue(token0, 20),
            ethers.zeroPadValue(token1, 20),
            ethers.toUtf8Bytes(fee.toString())
          ])
        )
      )
    });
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