import { ethers } from 'ethers';
import { Token } from '@uniswap/sdk-core';
import { Pool } from '@uniswap/v3-sdk';
import { UNISWAP_V3_CONSTANTS } from './constants';

const ROUTER_ABI = [
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)',
  'function exactInput((bytes path, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum)) external payable returns (uint256 amountOut)'
];

const QUOTER_ABI = [
  'function quoteExactInputSingle(address tokenIn, address tokenOut, uint24 fee, uint256 amountIn, uint160 sqrtPriceLimitX96) external returns (uint256 amountOut)',
  'function quoteExactInput(bytes path, uint256 amountIn) external returns (uint256 amountOut)'
];

const POOL_ABI = [
  'function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)',
  'function liquidity() external view returns (uint128)',
  'function token0() external view returns (address)',
  'function token1() external view returns (address)',
  'function fee() external view returns (uint24)'
];

export class UniswapV3Service {
  private provider: ethers.BrowserProvider;
  private router: ethers.Contract;
  private quoter: ethers.Contract;

  constructor(provider: ethers.BrowserProvider) {
    this.provider = provider;
    this.router = new ethers.Contract(
      UNISWAP_V3_CONSTANTS.ROUTER_ADDRESS,
      ROUTER_ABI,
      provider
    );
    this.quoter = new ethers.Contract(
      UNISWAP_V3_CONSTANTS.QUOTER_ADDRESS,
      QUOTER_ABI,
      provider
    );
  }

  async getPool(
    tokenA: Token,
    tokenB: Token,
    fee: number = UNISWAP_V3_CONSTANTS.POOL_FEES.MEDIUM
  ): Promise<Pool | null> {
    try {
      const [token0, token1] = tokenA.sortsBefore(tokenB)
        ? [tokenA, tokenB]
        : [tokenB, tokenA];

      const poolAddress = await this.computePoolAddress(token0, token1, fee);
      const poolContract = new ethers.Contract(
        poolAddress,
        POOL_ABI,
        this.provider
      );

      const [liquidity, slot0] = await Promise.all([
        poolContract.liquidity(),
        poolContract.slot0()
      ]);

      return new Pool(
        token0,
        token1,
        fee,
        slot0.sqrtPriceX96.toString(),
        liquidity.toString(),
        slot0.tick
      );
    } catch (error) {
      console.error('Error getting pool:', error);
      return null;
    }
  }

  private async computePoolAddress(
    token0: Token,
    token1: Token,
    fee: number
  ): Promise<string> {
    const factoryAddress = '0x1F98431c8aD98523631AE4a59f267346ea31F984'; // Uniswap V3 Factory
    const poolInitCodeHash = '0xe34f199b19b2b4f47f68442619d555527d244f78a3297ea89325f843f87b8b54';

    const [tokenA, tokenB] = token0.sortsBefore(token1)
      ? [token0, token1]
      : [token1, token0];

    const salt = ethers.solidityPackedKeccak256(
      ['address', 'address', 'uint24'],
      [tokenA.address, tokenB.address, fee]
    );

    return ethers.getCreate2Address(
      factoryAddress,
      salt,
      poolInitCodeHash
    );
  }

  private calculatePrice(pool: Pool, tokenIn: Token): string {
    const token0Price = pool.token0Price.toSignificant(6);
    const token1Price = pool.token1Price.toSignificant(6);
    
    // 确定是否需要反转价格
    const isToken0In = pool.token0.address.toLowerCase() === tokenIn.address.toLowerCase();
    return isToken0In ? token0Price : token1Price;
  }

  async getQuote(params: {
    tokenIn: Token;
    tokenOut: Token;
    fee: number;
    amount: string;
  }): Promise<string> {
    const { tokenIn, tokenOut, fee, amount } = params;

    try {
      // 获取池子信息
      const pool = await this.getPool(tokenIn, tokenOut, fee);
      if (!pool) {
        throw new Error('Pool not found');
      }

      // 获取当前价格
      const price = this.calculatePrice(pool, tokenIn);

      // 计算输入金额
      const amountIn = ethers.parseUnits(
        amount,
        tokenIn.decimals
      );

      // 获取报价
      await this.quoter['quoteExactInputSingle'](
        tokenIn.address,
        tokenOut.address,
        fee,
        amountIn,
        0
      );

      // 使用池子的实际价格
      return price;
    } catch (error) {
      console.error('Error getting quote:', error);
      throw error;
    }
  }

  async executeTrade(params: {
    tokenIn: Token;
    tokenOut: Token;
    amount: string;
    recipient: string;
    slippageTolerance: number;
  }): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;

    try {
      const signer = await this.provider.getSigner();
      const routerWithSigner = this.router.connect(signer) as ethers.Contract;

      const amountIn = ethers.parseUnits(amount, tokenIn.decimals);
      const quote = await this.getQuote({
        tokenIn,
        tokenOut,
        fee: UNISWAP_V3_CONSTANTS.POOL_FEES.MEDIUM,
        amount
      });

      const minAmountOut = ethers.parseUnits(
        (parseFloat(quote) * (1 - slippageTolerance)).toString(),
        tokenOut.decimals
      );

      const serviceFee = ethers.parseUnits(
        (parseFloat(amount) * UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT).toString(),
        tokenIn.decimals
      );

      const swapParams = {
        tokenIn: tokenIn.address,
        tokenOut: tokenOut.address,
        fee: UNISWAP_V3_CONSTANTS.POOL_FEES.MEDIUM,
        recipient,
        deadline: Math.floor(Date.now() / 1000) + 1800,
        amountIn,
        amountOutMinimum: minAmountOut,
        sqrtPriceLimitX96: 0
      };

      // 发送服务费
      await this.sendFee(tokenIn, serviceFee);

      // 执行兑换
      const tx = await routerWithSigner['exactInputSingle'](swapParams);
      const receipt = await tx.wait();

      return receipt.hash;
    } catch (error) {
      console.error('Error executing trade:', error);
      throw error;
    }
  }

  private async sendFee(token: Token, amount: bigint): Promise<void> {
    try {
      const signer = await this.provider.getSigner();
      
      if (token.address === UNISWAP_V3_CONSTANTS.TOKEN_ADDRESSES.WETH) {
        await signer.sendTransaction({
          to: UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
          value: amount
        });
      } else {
        const tokenContract = new ethers.Contract(
          token.address,
          ['function transfer(address to, uint256 amount) returns (bool)'],
          signer
        );
        await tokenContract['transfer'](UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS, amount);
      }
    } catch (error) {
      console.error('Error sending fee:', error);
      throw error;
    }
  }
}

export const createUniswapService = async () => {
  if (typeof window.ethereum !== 'undefined') {
    const provider = new ethers.BrowserProvider(window.ethereum);
    return new UniswapV3Service(provider);
  }
  throw new Error('MetaMask is not installed');
};