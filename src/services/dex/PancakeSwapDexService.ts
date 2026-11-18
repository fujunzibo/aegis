// PancakeSwap DEX服务 - 支持V2和V3
import { formatUnits, parseUnits } from 'ethers';
import { IDexService, SwapParams, QuoteParams, SwapQuote, DexPool } from './IDexService';
import { Token } from '../../types/token';
import { createWeb3Instance } from '../../utils/web3';
import { DEX_CONFIGS } from '../../utils/constants';
import { GasOptimizer } from '../../utils/gasOptimizer';
import { EnhancedLiquidityPoolFinder } from '../../utils/enhancedLiquidityPoolFinder';

const WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

function isNativeToken(address?: string | null): boolean {
  if (!address) return true;
  const value = address.trim().toLowerCase();
  return value === 'native' || value === ZERO_ADDRESS.toLowerCase();
}

function toPancakeTokenAddress(address?: string | null): string {
  return isNativeToken(address) ? WBNB : String(address);
}

type WrapDirection = 'wrap' | 'unwrap';

function wrapDirection(tokenIn?: string | null, tokenOut?: string | null): WrapDirection | null {
  const inputNative = isNativeToken(tokenIn);
  const outputNative = isNativeToken(tokenOut);
  const inputWrapped = String(tokenIn || '').toLowerCase() === WBNB.toLowerCase();
  const outputWrapped = String(tokenOut || '').toLowerCase() === WBNB.toLowerCase();
  if (inputNative && outputWrapped) return 'wrap';
  if (inputWrapped && outputNative) return 'unwrap';
  return null;
}

const WBNB_ABI = [
  {
    inputs: [],
    name: 'deposit',
    outputs: [],
    stateMutability: 'payable',
    type: 'function'
  },
  {
    inputs: [{ name: 'wad', type: 'uint256' }],
    name: 'withdraw',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function'
  }
];

function pancakeSwapPaths(tokenIn: string, tokenOut: string): string[][] {
  if (wrapDirection(tokenIn, tokenOut)) {
    throw new Error('原生 BNB 与 WBNB 请走包装或解包，不能通过兑换池报价');
  }
  const input = toPancakeTokenAddress(tokenIn);
  const output = toPancakeTokenAddress(tokenOut);
  if (input.toLowerCase() === output.toLowerCase()) {
    throw new Error('相同代币无法兑换');
  }
  const paths = [[input, output]];
  if (input.toLowerCase() !== WBNB.toLowerCase() && output.toLowerCase() !== WBNB.toLowerCase()) {
    paths.push([input, WBNB, output]);
  }
  return paths;
}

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
  ): Promise<{ amountOut: string; priceImpact: number; path: string[] }> {
    try {
      console.log('🥞 PancakeSwap估算交易输出...');
      
      const web3 = createWeb3Instance(network);
      const config = DEX_CONFIGS[network.toUpperCase() as keyof typeof DEX_CONFIGS];
      
      if (!config) {
        throw new Error(`网络 ${network} 不支持PancakeSwap`);
      }

      const router = new web3.eth.Contract(PANCAKESWAP_V2_ROUTER_ABI, config.router);
      const paths = pancakeSwapPaths(tokenIn, tokenOut);
      let lastError: unknown;

      for (const path of paths) {
        try {
          const amounts = await router.methods.getAmountsOut(amountIn, path).call();
          const amountOut = Array.isArray(amounts) ? String(amounts[amounts.length - 1]) : '0';
          console.log(`✅ PancakeSwap V2 路径 ${path.join(' -> ')} 输出 ${amountOut}`);
          return { amountOut, priceImpact: 0, path };
        } catch (error) {
          lastError = error;
        }
      }

      throw lastError instanceof Error ? lastError : new Error('未找到可用的 PancakeSwap V2 路径');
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

      const direction = wrapDirection(params.tokenIn.address, params.tokenOut.address);
      if (direction) {
        return this.quoteWrap(params, direction);
      }

      const amountInWei = parseUnits(
        params.amount || '0',
        params.tokenIn.decimals || 18
      ).toString();
      const estimate = await this.estimateSwapOutput(
        params.tokenIn.address,
        params.tokenOut.address,
        amountInWei,
        network
      );
      const estimatedAmount = formatUnits(estimate.amountOut, params.tokenOut.decimals || 18);
      const inAmount = parseFloat(params.amount || '0');
      const outAmount = parseFloat(estimatedAmount);
      const exchangeRate = inAmount > 0 ? (outAmount / inAmount).toString() : '0';
      
      console.log(`✅ PancakeSwap报价: ${estimatedAmount}`);
      
      return {
        amountOut: estimate.amountOut,
        estimatedAmount,
        priceImpact: 0,
        gasEstimate: '200000',
        gasFee: '0.001',
        gasFeeToken: 'BNB',
        poolFee: '0.0025',
        serviceFee: '0.0005',
        exchangeRate,
        route: estimate.path,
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

      if (!params.privateKey) {
        throw new Error('请先解锁钱包');
      }
      const signer = web3.eth.accounts.privateKeyToAccount(params.privateKey);
      web3.eth.accounts.wallet.add(signer);
      const account = signer.address;
      console.log('交易账户:', account);

      // Gas优化
      console.log('⛽ 优化Gas设置...');
      const gasOptimization = await GasOptimizer.optimizeGas(network);
      console.log('Gas优化结果:', gasOptimization);

      const direction = wrapDirection(tokenIn.address, tokenOut.address);
      if (direction) {
        return await this.executeWrapUnwrap(params, web3, account, gasOptimization, direction);
      }

      const tokenInAddress = toPancakeTokenAddress(tokenIn.address);
      const tokenOutAddress = toPancakeTokenAddress(tokenOut.address);
      
      console.log('代币地址:', {
        tokenIn: tokenInAddress,
        tokenOut: tokenOutAddress
      });

      return await this.executeV2Trade(params, web3, config, account, gasOptimization);

    } catch (error) {
      console.error('❌ PancakeSwap交易失败:', error);
      const message = error instanceof Error ? error.message : '';
      const doNotRetry = /不足以|必须大于|包装 BNB 失败|解包 WBNB 失败|代币授权失败/.test(message);
      if (!doNotRetry && retryCount < maxRetries) {
        console.log(`🔄 重试交易 (${retryCount + 1}/${maxRetries})...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
        return this.executeTrade(params, retryCount + 1);
      }
      
      throw new Error(`PancakeSwap交易失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  private quoteWrap(params: QuoteParams, direction: WrapDirection): SwapQuote {
    const amountInWei = parseUnits(params.amount || '0', params.tokenIn.decimals || 18).toString();
    const estimatedAmount = formatUnits(amountInWei, params.tokenOut.decimals || 18);
    const inAmount = parseFloat(params.amount || '0');
    return {
      amountOut: amountInWei,
      estimatedAmount,
      priceImpact: 0,
      gasEstimate: '60000',
      gasFee: '0.00005',
      gasFeeToken: 'BNB',
      poolFee: '0',
      serviceFee: '0',
      exchangeRate: inAmount > 0 ? '1' : '0',
      route: [direction === 'wrap' ? 'BNB -> WBNB' : 'WBNB -> BNB'],
      fee: 0,
      dexInfo: {
        name: direction === 'wrap' ? 'WBNB 包装' : 'WBNB 解包',
        router: WBNB,
        type: 'wrap',
        serviceFeeAddress: '0x0000000000000000000000000000000000000000',
        serviceFeePercent: 0,
        network: 'BSC',
        chainId: 56
      }
    };
  }

  private async executeWrapUnwrap(
    params: SwapParams,
    web3: any,
    account: string,
    _gasOptimization: any,
    direction: WrapDirection
  ): Promise<string> {
    const amountWei = parseUnits(params.amount || '0', params.tokenIn.decimals || 18).toString();
    if (BigInt(amountWei) <= 0n) {
      throw new Error('兑换数量必须大于 0');
    }

    const contract = new web3.eth.Contract(WBNB_ABI, WBNB);
    const method = direction === 'wrap'
      ? contract.methods.deposit()
      : contract.methods.withdraw(amountWei);
    const baseTx: { from: string; value?: string } = { from: account };
    if (direction === 'wrap') baseTx.value = amountWei;

    let gasEstimate: bigint;
    try {
      gasEstimate = BigInt(await method.estimateGas(baseTx));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/insufficient funds/i.test(message)) {
        throw new Error('原生 BNB 不足以支付手续费。请先向这个地址转入少量 BNB。');
      }
      throw new Error(direction === 'wrap' ? `包装 BNB 失败: ${message}` : `解包 WBNB 失败: ${message}`);
    }

    const gasPrice = await web3.eth.getGasPrice();
    const tx = await method.send({
      ...baseTx,
      gas: ((gasEstimate * 12n) / 10n).toString(),
      gasPrice
    });
    console.log(direction === 'wrap' ? '✅ BNB 已包装为 WBNB:' : '✅ WBNB 已解包为 BNB:', tx.transactionHash);
    return tx.transactionHash;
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
    const amountWei = parseUnits(amount || '0', tokenIn.decimals || 18).toString();
    const estimate = await this.estimateSwapOutput(tokenIn.address, tokenOut.address, amountWei, 'BSC');
    const path = estimate.path;
    const slippageBps = Math.round((slippageTolerance || 0.5) * 100);
    const amountOutMin = (BigInt(estimate.amountOut) * BigInt(10000 - slippageBps) / 10000n).toString();
    
    console.log('交易路径:', path);
    
    let transaction;
    
    if (isNativeToken(tokenIn.address)) {
      transaction = router.methods.swapExactETHForTokens(
        amountOutMin,
        path,
        recipient || account,
        deadline
      );
    } else if (isNativeToken(tokenOut.address)) {
      await this.checkAndApproveToken(tokenIn.address, config.router, amountWei, web3, account);
      transaction = router.methods.swapExactTokensForETH(
        amountWei,
        amountOutMin,
        path,
        recipient || account,
        deadline
      );
    } else {
      await this.checkAndApproveToken(tokenIn.address, config.router, amountWei, web3, account);
      transaction = router.methods.swapExactTokensForTokens(
        amountWei,
        amountOutMin,
        path,
        recipient || account,
        deadline
      );
    }
    
    const value = isNativeToken(tokenIn.address) ? amountWei : '0';
    const gasEstimate = BigInt(await transaction.estimateGas({ from: account, value }));
    const gasPrice = await web3.eth.getGasPrice();
    
    console.log('Gas设置:', {
      gasLimit: gasEstimate.toString(),
      gasPrice: gasPrice?.toString?.() ?? gasPrice
    });
    
    const tx = await transaction.send({
      from: account,
      gas: ((gasEstimate * 12n) / 10n).toString(),
      gasPrice,
      value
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
    
    const amountWeiForMin = parseUnits(amount || '0', tokenIn.decimals || 18);
    const slippageBps = Math.round((slippageTolerance || 0.5) * 100);
    const amountOutMin = (amountWeiForMin * BigInt(10000 - slippageBps) / 10000n).toString();
    
    // 检查授权
    const amountWei = parseUnits(amount || '0', tokenIn.decimals || 18).toString();
    if (tokenIn.address !== 'native') {
      await this.checkAndApproveToken(tokenIn.address, config.router, amountWei, web3, account);
    }
    const swapParams = {
      tokenIn: toPancakeTokenAddress(tokenIn.address),
      tokenOut: toPancakeTokenAddress(tokenOut.address),
      fee: pool.fee,
      recipient: recipient || account,
      deadline: deadline,
      amountIn: amountWei,
      amountOutMinimum: amountOutMin.toString(),
      sqrtPriceLimitX96: 0
    };
    
    console.log('V3交易参数:', swapParams);
    
    const transaction = router.methods.exactInputSingle(swapParams);
    
    const value = isNativeToken(tokenIn.address) ? amountWei : '0';
    const gasEstimate = BigInt(await transaction.estimateGas({ from: account, value }));
    const gasPrice = await web3.eth.getGasPrice();
    
    console.log('Gas设置:', {
      gasLimit: gasEstimate.toString(),
      gasPrice: gasPrice?.toString?.() ?? gasPrice
    });
    
    const tx = await transaction.send({
      from: account,
      gas: ((gasEstimate * 12n) / 10n).toString(),
      gasPrice,
      value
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
      const requiredAmount = BigInt(amount);
      const currentAllowance = BigInt(allowance?.toString?.() ?? allowance ?? '0');
      
      if (currentAllowance < requiredAmount) {
        console.log('🔐 授权代币...');
        
        const maxAmount = (2n ** 256n - 1n).toString();
        
        const approveTx = await tokenContract.methods.approve(spenderAddress, maxAmount).send({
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
