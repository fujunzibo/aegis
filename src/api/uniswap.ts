import { Token } from '@uniswap/sdk-core';
import { ethers } from 'ethers';
import { createUniswapService } from '../utils/uniswap';
import { UNISWAP_V3_CONSTANTS } from '../utils/constants';

export interface TokenData {
  symbol: string;
  name: string;
  address: string;
  decimals: number;
}

export interface SwapQuote {
  estimatedAmount: string;
  poolFee: string;      // 资金池使用费
  serviceFee: string;   // 服务费 (0.1%)
  priceImpact: string;
  exchangeRate: string;
}

interface Pool {
  token0Price: {
    toSignificant: (decimals: number) => string;
  };
}

// 计算服务费 (0.1%)
const calculateServiceFee = (amount: string): string => {
  const value = parseFloat(amount);
  return (value * UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT).toString();
};

// 计算资金池使用费
const calculatePoolFee = (amount: string, poolFeeRate: number): string => {
  const value = parseFloat(amount);
  return (value * (poolFeeRate / 1000000)).toString(); // poolFeeRate 是以 bps 为单位 (1 bps = 0.0001%)
};

export const getSwapQuote = async (
  tokenIn: TokenData,
  tokenOut: TokenData,
  amount: string
): Promise<SwapQuote> => {
  try {
    const uniswap = await createUniswapService();

    const tokenInInstance = new Token(
      1,
      tokenIn.address,
      tokenIn.decimals,
      tokenIn.symbol,
      tokenIn.name
    );

    const tokenOutInstance = new Token(
      1,
      tokenOut.address,
      tokenOut.decimals,
      tokenOut.symbol,
      tokenOut.name
    );

    // 获取报价
    const estimatedAmount = await uniswap.getQuote({
      tokenIn: tokenInInstance,
      tokenOut: tokenOutInstance,
      fee: UNISWAP_V3_CONSTANTS.POOL_FEES.MEDIUM,
      amount
    });

    // 计算资金池使用费
    const poolFee = calculatePoolFee(estimatedAmount, UNISWAP_V3_CONSTANTS.POOL_FEES.MEDIUM);

    // 计算服务费 (0.1%)
    const serviceFee = calculateServiceFee(estimatedAmount);

    // 计算兑换率
    const exchangeRate = (parseFloat(estimatedAmount) / parseFloat(amount)).toString();

    // 获取池子以计算价格影响
    const pool = await uniswap.getPool(tokenInInstance, tokenOutInstance);
    const priceImpact = pool ? calculatePriceImpact(pool, amount, estimatedAmount) : '0';

    return {
      estimatedAmount,
      poolFee,
      serviceFee,
      priceImpact,
      exchangeRate
    };
  } catch (error) {
    console.error('Error getting swap quote:', error);
    throw error;
  }
};

export const executeSwap = async (
  tokenIn: TokenData,
  tokenOut: TokenData,
  amount: string,
  recipient: string,
  slippageTolerance: number
): Promise<string> => {
  try {
    const uniswap = await createUniswapService();

    const tokenInInstance = new Token(
      1,
      tokenIn.address,
      tokenIn.decimals,
      tokenIn.symbol,
      tokenIn.name
    );

    const tokenOutInstance = new Token(
      1,
      tokenOut.address,
      tokenOut.decimals,
      tokenOut.symbol,
      tokenOut.name
    );

    // 获取报价以计算费用
    const quote = await getSwapQuote(tokenIn, tokenOut, amount);

    // 获取 provider 和 signer
    if (!window.ethereum) {
      throw new Error('MetaMask is not installed');
    }

    const provider = new ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();

    // 创建服务费转账交易
    const serviceFeeValue = ethers.parseUnits(quote.serviceFee, tokenIn.decimals);

    // 如果输入代币是原生代币（如 ETH），需要在交易中包含服务费
    if (tokenIn.address === 'native') {
      // 发送服务费
      const serviceFeeReceipt = await signer.sendTransaction({
        to: UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
        value: serviceFeeValue
      });
      await serviceFeeReceipt.wait();
    } else {
      // 如果是 ERC20 代币，需要先批准服务费转账
      const tokenContract = new ethers.Contract(
        tokenIn.address,
        ['function approve(address spender, uint256 amount) returns (bool)'],
        signer
      );

      const approveTx = await tokenContract.approve(
        UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
        serviceFeeValue
      );
      await approveTx.wait();

      // 发送服务费
      const tokenTransferTx = await tokenContract.transfer(
        UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
        serviceFeeValue
      );
      await tokenTransferTx.wait();
    }

    // 执行兑换交易
    const swapTx = await uniswap.executeTrade({
      tokenIn: tokenInInstance,
      tokenOut: tokenOutInstance,
      amount,
      recipient,
      slippageTolerance
    });

    return swapTx;
  } catch (error) {
    console.error('Error executing swap:', error);
    throw error;
  }
};

// 辅助函数：计算价格影响
const calculatePriceImpact = (pool: Pool, amountIn: string, amountOut: string): string => {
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
};