import { ethers } from 'ethers';
//import { Token } from '@uniswap/sdk-core';   //'@uniswap/sdk-core';    //'../../types/token';  //
//import { Token as UniswapToken } from '@uniswap/sdk-core';
import { Token } from '../../types/token';
import { IDexService, SwapQuote, SwapParams, QuoteParams, DexPool } from './IDexService';
import { TRADERJOE_V2_CONSTANTS } from '../../utils/constants';

type TraderJoeRouter = {
  getAmountsOut(amountIn: bigint, path: string[]): Promise<bigint[]>;
  swapExactTokensForTokens(
    amountIn: bigint,
    amountOutMin: bigint,
    path: string[],
    to: string,
    deadline: number
  ): Promise<ethers.ContractTransactionResponse>;
  swapExactAVAXForTokens(
    amountOutMin: bigint,
    path: string[],
    to: string,
    deadline: number,
    options: { value: bigint }
  ): Promise<ethers.ContractTransactionResponse>;
  swapExactTokensForAVAX(
    amountIn: bigint,
    amountOutMin: bigint,
    path: string[],
    to: string,
    deadline: number
  ): Promise<ethers.ContractTransactionResponse>;
  getReserves(tokenA: string, tokenB: string): Promise<[bigint, bigint, number]>;
  factory(): Promise<string>;
  WAVAX(): Promise<string>;
} & ethers.BaseContract;

const TRADERJOE_ROUTER_ABI = [
  {
    inputs: [
      { name: 'amountIn', type: 'uint256' },
      { name: 'path', type: 'address[]' }
    ],
    name: 'getAmountsOut',
    outputs: [{ name: 'amounts', type: 'uint256[]' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [
      { name: 'amountIn', type: 'uint256' },
      { name: 'amountOutMin', type: 'uint256' },
      { name: 'path', type: 'address[]' },
      { name: 'to', type: 'address' },
      { name: 'deadline', type: 'uint256' }
    ],
    name: 'swapExactTokensForTokens',
    outputs: [{ name: 'amounts', type: 'uint256[]' }],
    stateMutability: 'nonpayable',
    type: 'function'
  },
  {
    inputs: [
      { name: 'amountOutMin', type: 'uint256' },
      { name: 'path', type: 'address[]' },
      { name: 'to', type: 'address' },
      { name: 'deadline', type: 'uint256' }
    ],
    name: 'swapExactAVAXForTokens',
    outputs: [{ name: 'amounts', type: 'uint256[]' }],
    stateMutability: 'payable',
    type: 'function'
  },
  {
    inputs: [
      { name: 'amountIn', type: 'uint256' },
      { name: 'amountOutMin', type: 'uint256' },
      { name: 'path', type: 'address[]' },
      { name: 'to', type: 'address' },
      { name: 'deadline', type: 'uint256' }
    ],
    name: 'swapExactTokensForAVAX',
    outputs: [{ name: 'amounts', type: 'uint256[]' }],
    stateMutability: 'nonpayable',
    type: 'function'
  },
  {
    inputs: [
      { name: 'tokenA', type: 'address' },
      { name: 'tokenB', type: 'address' }
    ],
    name: 'getReserves',
    outputs: [
      { name: 'reserveA', type: 'uint256' },
      { name: 'reserveB', type: 'uint256' },
      { name: 'blockTimestampLast', type: 'uint32' }
    ],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'factory',
    outputs: [{ name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'WAVAX',
    outputs: [{ name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function'
  }
] as const;

export class TraderJoeDexService implements IDexService {
  private provider: ethers.JsonRpcProvider;        //使用 BrowserProvider 替代 JsonRpcProvider
  private router: TraderJoeRouter;
  private chainId: number;

  constructor(provider: ethers.JsonRpcProvider, chainId: number) {
    this.provider = provider;
    this.chainId = chainId;
    this.router = new ethers.Contract(
      TRADERJOE_V2_CONSTANTS.ROUTER_ADDRESS,
      TRADERJOE_ROUTER_ABI,
      provider
    ) as unknown as TraderJoeRouter;
  }

  async getPool(tokenA: Token, tokenB: Token): Promise<DexPool | null> {
    try {
      const [reserveA, reserveB] = await this.router.getReserves(
        tokenA.address,
        tokenB.address
      );

      // 计算价格
      const token0IsTokenA = tokenA.address.toLowerCase() < tokenB.address.toLowerCase();
      const [reserve0, reserve1] = token0IsTokenA ? [reserveA, reserveB] : [reserveB, reserveA];
      const [token0, token1] = token0IsTokenA ? [tokenA, tokenB] : [tokenB, tokenA];

      const price0 = Number(reserve1) / Number(reserve0);
      const price1 = Number(reserve0) / Number(reserve1);

      return {
        address: '0x0000000000000000000000000000000000000000', // Mock address
        fee: 30, // Default fee
        liquidity: '1000000000000000000000', // Mock liquidity
        token0,
        token1,
        token0Price: {
          toSignificant: () => price0.toString()
        },
        token1Price: {
          toSignificant: () => price1.toString()
        }
      };
    } catch (error) {
      console.error('Error getting pool:', error);
      return null;
    }
  }

  async getQuote(params: QuoteParams): Promise<SwapQuote> {
    const { tokenIn, tokenOut, amount } = params;

    try {
      // 构建路径
      const path = [tokenIn.address, tokenOut.address];
      
      // 获取预计输出金额
      const amountIn = ethers.parseUnits(amount, tokenIn.decimals);
      const amounts = await this.router.getAmountsOut(amountIn, path);
      const estimatedAmount = ethers.formatUnits(amounts[1], tokenOut.decimals);

      // 获取池子信息计算价格影响
      const pool = await this.getPool(tokenIn, tokenOut);
      const priceImpact = pool ? this.calculatePriceImpact(pool, amount, estimatedAmount) : '0';

      // 计算费用
      const poolFee = this.calculatePoolFee(estimatedAmount);
      const serviceFee = this.calculateServiceFee(estimatedAmount);

      // 计算兑换率
      const exchangeRate = (parseFloat(estimatedAmount) / parseFloat(amount)).toString();

      return {
        amountOut: estimatedAmount,
        estimatedAmount,
        poolFee,
        serviceFee,
        priceImpact: parseFloat(priceImpact),
        exchangeRate,
        gasFee: '0', // or calculate the gas fee
        gasFeeToken: 'ETH',
        route: [],
        fee: 0.3,
        gasEstimate: '0',
        dexInfo: {
          name: 'TraderJoe',
          router: TRADERJOE_V2_CONSTANTS.ROUTER_ADDRESS,
          type: 'V2',
          serviceFeeAddress: TRADERJOE_V2_CONSTANTS.SERVICE_FEE_ADDRESS,
          serviceFeePercent: TRADERJOE_V2_CONSTANTS.SERVICE_FEE_PERCENT,  
          network: this.chainId.toString(),    
          chainId: this.chainId   
        }
      };
    } catch (error) {
      console.error('Error getting quote:', error);
      throw new Error('Failed to get quote');
    }
  }

  async executeTrade(params: SwapParams): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;

    try {
      const signer = await this.provider.getSigner();
      const routerWithSigner = this.router.connect(signer) as TraderJoeRouter;

      const amountIn = ethers.parseUnits(amount, tokenIn.decimals);
      const path = [tokenIn.address, tokenOut.address];

      // 获取预期输出金额
      const amounts = await this.router.getAmountsOut(amountIn, path);
      const minAmountOut = amounts[1] * BigInt(100 - Math.floor(slippageTolerance * 100)) / BigInt(100);

      // 设置截止时间（30分钟后）
      const deadline = Math.floor(Date.now() / 1000) + 1800;

      let tx;
      if (tokenIn.address === 'native') {
        // AVAX -> Token
        tx = await routerWithSigner.swapExactAVAXForTokens(
          minAmountOut,
          path,
          recipient,
          deadline,
          { value: amountIn }
        );
      } else if (tokenOut.address === 'native') {
        // Token -> AVAX
        tx = await routerWithSigner.swapExactTokensForAVAX(
          amountIn,
          minAmountOut,
          path,
          recipient,
          deadline
        );
      } else {
        // Token -> Token
        tx = await routerWithSigner.swapExactTokensForTokens(
          amountIn,
          minAmountOut,
          path,
          recipient,
          deadline
        );
      }

      // 等待交易确认
      const receipt = await tx.wait();
      return receipt?.hash || '';
    } catch (error) {
      console.error('Error executing trade:', error);
      throw error;
    }
  }

  private calculatePriceImpact(pool: DexPool, amountIn: string, amountOut: string): string {
    try {
      const inputAmount = parseFloat(amountIn);
      const outputAmount = parseFloat(amountOut);
      const expectedRate = parseFloat(pool.token0Price.toSignificant(6));
      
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
    const value = parseFloat(amount);
    return (value * (TRADERJOE_V2_CONSTANTS.POOL_FEES.MEDIUM / 10000)).toString();
  }

  private calculateServiceFee(amount: string): string {
    const value = parseFloat(amount);
    return (value * TRADERJOE_V2_CONSTANTS.SERVICE_FEE_PERCENT).toString();
  }

  async getTransactionHistory(address: string, network?: string): Promise<any[]> {
    console.log('TraderJoe DEX Transaction History:', { address, network });
    
    try {
      // 这里应该调用实际的区块链API查询交易历史
      return [
        {
          hash: `traderjoe_tx_${Date.now()}`,
          from: address,
          to: '0x0000000000000000000000000000000000000000',
          amount: '0.001',
          token: 'AVAX',
          timestamp: Date.now() - 3600000,
          status: 'confirmed'
        }
      ];
    } catch (error) {
      console.error('TraderJoe DEX Transaction History Error:', error);
      return [];
    }
  }
}