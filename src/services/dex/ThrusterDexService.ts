import Web3 from 'web3';
import { Contract } from 'web3-eth-contract';
import { Token } from '../../types/token';
import { IDexService, SwapQuote, SwapParams, QuoteParams, DexPool, DexInfo } from './IDexService';
import { DEX_CONFIGS, TOKENS, NETWORKS, UNISWAP_V3_CONSTANTS } from '../../utils/constants';
import { getWeb3Instance } from '../../services/walletService';
import store from '../../store';
import { nativeWrapDirection, quoteNativeWrap, sendWrapWithWeb3 } from './wrapNative';
//import { ethers } from 'ethers';


// ERC20代币的基本ABI
const ERC20_ABI = [
  'function approve(address spender, uint256 amount) public returns (bool)',
  'function allowance(address owner, address spender) public view returns (uint256)',
  'function balanceOf(address account) public view returns (uint256)'
];

const THRUSTER_ROUTER_ABI = [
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
    name: 'swapExactETHForTokens',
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
    name: 'swapExactTokensForETH',
    outputs: [{ name: 'amounts', type: 'uint256[]' }],
    stateMutability: 'nonpayable',
    type: 'function'
  }
];

export class ThrusterDexService implements IDexService {
  // private web3: Web3;
  // private router: Contract<typeof THRUSTER_ROUTER_ABI>;    //any
  private web3!: Web3;
  private router!: Contract<typeof THRUSTER_ROUTER_ABI>; // 使用非空断言操作符
  private chainId: number;
  private networkKey: keyof typeof NETWORKS;
  private dexConfig: typeof DEX_CONFIGS[keyof typeof DEX_CONFIGS];

  constructor(chainId: number) {
    this.chainId = chainId;
    
    // 根据chainId找到对应的网络配置
    const networkEntry = Object.entries(NETWORKS).find(([, config]) => config.chainId === chainId);
    if (!networkEntry) {
      throw new Error(`Unsupported chain ID: ${chainId}`);
    }
    
    this.networkKey = networkEntry[0] as keyof typeof NETWORKS;
    this.dexConfig = DEX_CONFIGS[this.networkKey];
    
    if (!this.dexConfig) {
      throw new Error(`No DEX configuration found for network: ${this.networkKey}`);
    }

    console.log('Initializing ThrusterDexService with:', {
      chainId,
      networkKey: this.networkKey,
      routerAddress: this.dexConfig.router
    });

    // // 初始化 Web3 实例
    // this.web3 = getWeb3Instance(this.networkKey);
    
    // // 创建路由合约实例
    // this.router = new this.web3.eth.Contract(THRUSTER_ROUTER_ABI, this.dexConfig.router);
// 初始化 Web3 实例
  this.initializeWeb3AndRouter();
  }

  private async initializeWeb3AndRouter() {
    try {
      this.web3 = await getWeb3Instance(this.networkKey);

      // 创建路由合约实例
      this.router = new this.web3.eth.Contract(THRUSTER_ROUTER_ABI, this.dexConfig.router);
    } catch (error) {
      console.error('Error initializing Web3 and router:', error);
      throw error;
    }

  }

  private getWrappedNativeToken(): { address: string; decimals: number } {
    const wrappedTokenKey = Object.keys(TOKENS).find(key => {
      const token = TOKENS[key as keyof typeof TOKENS];
      return token.network === this.networkKey && (
        token.symbol === 'WETH' || 
        token.symbol === 'WMATIC' || 
        token.symbol === 'WAVAX' || 
        token.symbol === 'WBNB' ||
        token.symbol === 'WAIX'
      );
    });

    if (!wrappedTokenKey) {
      throw new Error(`No wrapped token found for network ${this.networkKey}`);
    }

    const token = TOKENS[wrappedTokenKey as keyof typeof TOKENS];
    return {
      address: token.address,
      decimals: token.decimals
    };
  }

  private getDexInfo(): DexInfo {
    return {
      name: 'Thruster',
      router: this.dexConfig.router,
      type: this.dexConfig.type,
      serviceFeeAddress: UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS,
      serviceFeePercent: UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT,
      network: this.networkKey,
      chainId: this.chainId
    };
  }

  async getPool(tokenA: Token, tokenB: Token): Promise<DexPool | null> {
    try {
      console.log(`Getting pool for ${tokenA.symbol}/${tokenB.symbol}...`);
      
      // 处理原生代币的情况
      const wrappedToken = this.getWrappedNativeToken();
      const tokenAAddress = tokenA.address === 'native' ? wrappedToken.address : tokenA.address;
      const tokenBAddress = tokenB.address === 'native' ? wrappedToken.address : tokenB.address;

      console.log('Getting reserves for addresses:', {
        tokenAAddress,
        tokenBAddress
      });

      const [reserveA, reserveB] = await this.router.methods.getReserves(
        tokenAAddress,
        tokenBAddress
      ).call() as [string, string, number];

      console.log(`Raw reserves: ${reserveA}, ${reserveB}`);

      // 考虑代币小数位数进行转换
      const adjustedReserveA = Number(this.web3.utils.fromWei(reserveA, 'ether'));
      const adjustedReserveB = Number(this.web3.utils.fromWei(reserveB, 'ether'));

      console.log(`Adjusted reserves: ${adjustedReserveA}, ${adjustedReserveB}`);

      // 计算价格
      const token0IsTokenA = tokenAAddress.toLowerCase() < tokenBAddress.toLowerCase();
      const [reserve0, reserve1] = token0IsTokenA ? [adjustedReserveA, adjustedReserveB] : [adjustedReserveB, adjustedReserveA];
      const [token0, token1] = token0IsTokenA ? [tokenA, tokenB] : [tokenB, tokenA];

      const price0 = reserve1 / reserve0;
      const price1 = reserve0 / reserve1;

      console.log(`Calculated prices: ${price0}, ${price1}`);

      const dexInfo = this.getDexInfo();

      return {
        address: '0x0000000000000000000000000000000000000000', // Mock address
        fee: 30, // Default fee
        liquidity: '1000000000000000000000', // Mock liquidity
        token0,
        token1,
        token0Price: {
          toSignificant: () => price0.toFixed(6)
        },
        token1Price: {
          toSignificant: () => price1.toFixed(6)
        }
      };
    } catch (error) {
      console.error('Error getting pool:', error);
      console.error('Token details:', {
        tokenA: { symbol: tokenA.symbol, address: tokenA.address, decimals: tokenA.decimals },
        tokenB: { symbol: tokenB.symbol, address: tokenB.address, decimals: tokenB.decimals }
      });
      return null;
    }
  }

  async getQuote(params: QuoteParams): Promise<SwapQuote> {
    const { tokenIn, tokenOut, amount } = params;

    try {
      console.log(`Getting quote for ${amount} ${tokenIn.symbol} to ${tokenOut.symbol}`);

      // 处理原生代币的情况
      const wrappedToken = this.getWrappedNativeToken();
      const wrapWay = nativeWrapDirection(tokenIn.address, tokenOut.address, wrappedToken.address);
      if (wrapWay) {
        return quoteNativeWrap(params, wrapWay, {
          wrapped: wrappedToken.address,
          network: this.networkKey,
          chainId: this.chainId,
          gasFeeToken: 'ETH'
        });
      }
      const tokenInAddress = tokenIn.address === 'native' ? wrappedToken.address : tokenIn.address;
      const tokenOutAddress = tokenOut.address === 'native' ? wrappedToken.address : tokenOut.address;

      // 构建路径
      const path = [tokenInAddress, tokenOutAddress];

      console.log('Quote parameters:', {
        tokenInAddress,
        tokenOutAddress,
        amount,
        path
      });
      
      // 获取预计输出金额
      const amountIn = this.web3.utils.toWei(amount, 'ether');
      console.log(`Amount in (wei): ${amountIn}`);

      // 使用只读合约调用getAmountsOut
      const amounts = await this.router.methods.getAmountsOut(amountIn, path).call() as [string, string];
      console.log('Raw amounts:', amounts);

      const estimatedAmount = this.web3.utils.fromWei(amounts[1], 'ether');
      console.log(`Estimated amount: ${estimatedAmount}`);

      // 计算兑换率（1个输入代币可以换多少输出代币）
      const exchangeRate = (parseFloat(estimatedAmount) / parseFloat(amount)).toString();
      console.log(`Exchange rate: ${exchangeRate}`);

      // 获取池子信息计算价格影响
      const pool = await this.getPool(tokenIn, tokenOut);
      const priceImpact = pool ? this.calculatePriceImpact(pool, amount, estimatedAmount) : '0';
      console.log(`Price impact: ${priceImpact}%`);

      // 计算费用
      const poolFee = this.calculatePoolFee(estimatedAmount);
      const serviceFee = this.calculateServiceFee(estimatedAmount);
      console.log(`Fees - Pool: ${poolFee}, Service: ${serviceFee}`);

      // 获取 gas 费用
      const gasPrice = await this.web3.eth.getGasPrice();
      const estimatedGas = BigInt(200000); // 预估 gas 限制
      const gasFee = this.web3.utils.fromWei((BigInt(gasPrice) * estimatedGas).toString(), 'ether');

      // 获取 gasFeeToken（通常是网络的原生代币）
     const gasFeeToken = wrappedToken.address;

      const dexInfo = this.getDexInfo();

      return {
        amountOut: estimatedAmount,
        estimatedAmount,
        poolFee,
        serviceFee,
        gasFee,
        gasFeeToken, // 添加此行
        priceImpact: parseFloat(priceImpact),
        exchangeRate,
        route: [],
        fee: 0.3,
        gasEstimate: gasFee,
        dexInfo
      };
    } catch (error) {
      console.error('Error getting quote:', error);
      console.error('Parameters:', {
        tokenIn: { symbol: tokenIn.symbol, address: tokenIn.address, decimals: tokenIn.decimals },
        tokenOut: { symbol: tokenOut.symbol, address: tokenOut.address, decimals: tokenOut.decimals },
        amount,
        routerAddress: this.dexConfig.router,
        chainId: this.chainId,
        networkKey: this.networkKey
      });
      throw new Error('Failed to get quote');
    }
  }

  async executeTrade(params: SwapParams): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;

    try {
      console.log(`Executing trade: ${amount} ${tokenIn.symbol} -> ${tokenOut.symbol}`);

      // 获取当前钱包
      const selectedWallet = store.getState().user.selectedWallet;
      if (!selectedWallet || !selectedWallet.privateKey) {
        throw new Error('未选择钱包或私钥不可用types'+selectedWallet+selectedWallet?.privateKey);
      }

      // 添加钱包账户
      const account = this.web3.eth.accounts.privateKeyToAccount(selectedWallet.privateKey);
      this.web3.eth.accounts.wallet.add(account);

      // 处理原生代币的情况
      const wrappedToken = this.getWrappedNativeToken();
      const wrapWay = nativeWrapDirection(tokenIn.address, tokenOut.address, wrappedToken.address);
      if (wrapWay) {
        const amountWei = this.web3.utils.toWei(amount, 'ether');
        return await sendWrapWithWeb3(this.web3, wrappedToken.address, wrapWay, amountWei, account.address, 'ETH');
      }
      const tokenInAddress = tokenIn.address === 'native' ? wrappedToken.address : tokenIn.address;
      const tokenOutAddress = tokenOut.address === 'native' ? wrappedToken.address : tokenOut.address;

      const amountIn = this.web3.utils.toWei(amount, 'ether');
      const path = [tokenInAddress, tokenOutAddress];

      // 获取预期输出金额
      const amounts = await this.router.methods.getAmountsOut(amountIn, path).call() as [string, string];
      const minAmountOut = BigInt(amounts[1]) * BigInt(100 - Math.floor(slippageTolerance * 100)) / BigInt(100);

      console.log(`Minimum amount out: ${this.web3.utils.fromWei(minAmountOut.toString(), 'ether')}`);

      // 设置截止时间（30分钟后）
      const deadline = Math.floor(Date.now() / 1000) + 1800;

      let tx;
      if (tokenIn.address === 'native') {
        // ETH -> Token
        tx = await this.router.methods.swapExactETHForTokens(
          minAmountOut.toString(),
          path,
          recipient,
          deadline
        ).send({
          from: account.address,
          value: amountIn,
          gas: '200000'
        });
      } else if (tokenOut.address === 'native') {
        // Token -> ETH
        // 首先需要批准路由合约使用代币
        const tokenContract = new this.web3.eth.Contract(JSON.parse(JSON.stringify(ERC20_ABI)), tokenIn.address);
        const allowance = await tokenContract.methods.allowance(account.address, this.dexConfig.router).call();
        
        if (typeof allowance !== 'string' && typeof allowance !== 'number') {
          throw new Error('Invalid allowance type');
        }

        if (BigInt(allowance) < BigInt(amountIn)) {
          await tokenContract.methods.approve(this.dexConfig.router, amountIn)
            .send({ from: account.address, gas: '100000' });
        }

        tx = await this.router.methods.swapExactTokensForETH(
          amountIn,
          minAmountOut.toString(),
          path,
          recipient,
          deadline
        ).send({ from: account.address, gas: '200000' });
      } else {
        // Token -> Token
        // 首先需要批准路由合约使用代币
        const tokenContract = new this.web3.eth.Contract(JSON.parse(JSON.stringify(ERC20_ABI)), tokenIn.address);
        const allowance = await tokenContract.methods.allowance(account.address, this.dexConfig.router).call();
        
        if (typeof allowance !== 'string' && typeof allowance !== 'number') {
          throw new Error('Invalid allowance type');
        }

        if (BigInt(allowance) < BigInt(amountIn)) {
          await tokenContract.methods.approve(this.dexConfig.router, amountIn)
            .send({ from: account.address, gas: '100000' });
        }

        tx = await this.router.methods.swapExactTokensForTokens(
          amountIn,
          minAmountOut.toString(),
          path,
          recipient,
          deadline
        ).send({ from: account.address, gas: '200000' });
      }

      console.log('Transaction submitted:', tx.transactionHash);
      return tx.transactionHash;
    } catch (error) {
      console.error('Error executing trade:', error);
      console.error('Parameters:', {
        tokenIn: { symbol: tokenIn.symbol, address: tokenIn.address },
        tokenOut: { symbol: tokenOut.symbol, address: tokenOut.address },
        amount,
        recipient,
        slippageTolerance
      });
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
    return (value * (this.dexConfig.defaultFee / 1000000)).toString();
  }

  private calculateServiceFee(amount: string): string {
    const value = parseFloat(amount);
    return (value * UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT).toString();
  }

  async getTransactionHistory(address: string, network?: string): Promise<any[]> {
    console.log('Thruster DEX Transaction History:', { address, network });
    
    try {
      // 这里应该调用实际的区块链API查询交易历史
      return [
        {
          hash: `thruster_tx_${Date.now()}`,
          from: address,
          to: '0x0000000000000000000000000000000000000000',
          amount: '0.001',
          token: 'ETH',
          timestamp: Date.now() - 3600000,
          status: 'confirmed'
        }
      ];
    } catch (error) {
      console.error('Thruster DEX Transaction History Error:', error);
      return [];
    }
  }
}