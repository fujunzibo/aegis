import { IDexService, SwapParams, SwapQuote, DexInfo, QuoteParams } from './IDexService';
import { createWeb3Instance } from '../../utils/web3';
import store from '../../store';
import { RootState } from '../../store/index';
import { UNISWAP_V3_CONSTANTS } from '../../utils/constants';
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
    const quoter = new web3.eth.Contract(QUOTER_ABI, quoterAddress);
    
    for (const fee of this.V3_FEES) {
      try {
        const amountOut = await quoter.methods.quoteExactInputSingle(
          tokenIn,
          tokenOut,
          fee,
          amountIn,
          0 // sqrtPriceLimitX96 = 0 表示无限制
        ).call();
        
        if (BigInt(amountOut) > 0) {
          console.log(`找到可用费率: ${fee}, 输出: ${amountOut}`);
          return fee;
        }
      } catch (error) {
        console.log(`费率 ${fee} 不可用:`, error instanceof Error ? error.message : '未知错误');
      }
    }
    
    throw new Error('未找到可用的费率档位');
  }

  static getInstance(): DirectDexService {
    if (!DirectDexService.instance) {
      DirectDexService.instance = new DirectDexService();
    }
    return DirectDexService.instance;
  }

  private getDexConfig(network: string): any {
    const configs: { [key: string]: any } = {
      ETHEREUM: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
      },
      ARBITRUM: {
        type: 'uniswap_v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6'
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
      // 修复网络识别逻辑，优先使用 tokenIn 的网络属性
      const network = tokenIn.network || (tokenIn.symbol.includes('_') ? tokenIn.symbol.split('_')[1] : 'ETHEREUM');
      const dexConfig = this.getDexConfig(network);
      const web3 = createWeb3Instance(network);

      // 验证输入参数
      if (!amount || amount === '0' || amount === '0x0') {
        throw new Error(`无效的交易金额: ${amount}`);
      }

      if (!web3.utils.isAddress(tokenOut.address)) {
        throw new Error(`无效的输出代币地址: ${tokenOut.address}`);
      }

      // 获取价格信息
      const fromPrice = await this.getTokenPrice(tokenIn.symbol);
      const toPrice = await this.getTokenPrice(tokenOut.symbol);

      const fromPriceNum = parseFloat(fromPrice) || 0;
      const toPriceNum = parseFloat(toPrice) || 0;
      const amountNum = parseFloat(amount) || 0;

      if (fromPriceNum <= 0 || toPriceNum <= 0 || amountNum <= 0) {
        throw new Error('无法获取有效的价格信息');
      }

      // 计算预计输出金额
      const estimatedAmount = (amountNum * fromPriceNum) / toPriceNum;
      const poolFee = estimatedAmount * 0.003; // 0.3% 池费用
      const serviceFee = estimatedAmount * this.getServiceFeePercent(network);
      const priceImpact = '0.00'; // V3 价格影响计算复杂，暂时设为0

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
        estimatedAmount: estimatedAmount.toString(),
        poolFee: poolFee.toString(),
        serviceFee: serviceFee.toString(),
        gasFee: gasFeeInfo.amount,
        gasFeeToken: gasFeeInfo.token,
        priceImpact,
        exchangeRate: exchangeRate.toString(),
        dexInfo
      };
    } catch (error) {
      console.error('Error getting quote:', error);
      throw new Error('获取报价失败');
    }
  }

  private async getTokenPrice(symbol: string): Promise<string> {
    // 使用默认价格，避免REST API调用
    const defaultPrices: { [key: string]: string } = {
      'ETH': '4000',
      'USDC': '1',
      'USDT': '1',
      'MANTA': '0.5',
      'BTC': '60000',
      'BNB': '300',
      'MATIC': '0.8',
      'AVAX': '30'
    };

    return defaultPrices[symbol] || '0';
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
        console.error(`Gas价格异常高: ${gasPriceGwei} Gwei，这可能导致费用过高`);
        throw new Error(`Gas价格异常高: ${gasPriceGwei} Gwei，请稍后重试`);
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
      const errorMessage = error instanceof Error ? error.message : '未知错误';
      console.error('网络验证失败:', errorMessage);
      throw new Error(`网络连接验证失败: ${errorMessage}`);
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

  async executeTrade(params: SwapParams): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;

    try {
      // 修复网络识别逻辑，优先使用 tokenIn 的网络属性
      const network = tokenIn.network || (tokenIn.symbol.includes('_') ? tokenIn.symbol.split('_')[1] : 'ETHEREUM');
      const dexConfig = this.getDexConfig(network);
      const web3 = createWeb3Instance(network);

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

      // 验证交易金额
      if (!amount || amount === '0' || amount === '0x0') {
        throw new Error(`无效的交易金额: ${amount}`);
      }

      // 验证输出代币地址
      if (!web3.utils.isAddress(tokenOut.address)) {
        throw new Error(`无效的输出代币地址: ${tokenOut.address}`);
      }

      // 验证接收者地址
      if (!web3.utils.isAddress(recipient)) {
        throw new Error(`无效的接收者地址: ${recipient}`);
      }

      // 验证最小输出金额
      if (!slippageTolerance || slippageTolerance <= 0 || slippageTolerance >= 100) {
        throw new Error(`无效的滑点容忍度: ${slippageTolerance}`);
      }

      // 验证网络连接
      try {
        await web3.eth.getBlockNumber();
        console.log(`RPC连接正常，网络: ${network}`);
      } catch (error) {
        console.error(`RPC连接失败，网络: ${network}`, error);
        throw new Error(`无法连接到${network}网络，请检查网络连接`);
      }

      // 使用 Uniswap V3 方法
      const router = new web3.eth.Contract(DEX_ROUTER_ABI, dexConfig.router);
      const quoterAddress = dexConfig.quoter;
      
      // 准备交易参数
      const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20分钟后过期
      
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
      
      const WRAPPED_ADDRESS = WRAPPED_ADDRESSES[network];
      if (!WRAPPED_ADDRESS) {
        throw new Error(`不支持的网络: ${network}`);
      }
      
      let tx: any;
      
      // 转换金额为正确的精度
      const tokenInDecimals = tokenIn.decimals || 18;
      let amountIn = web3.utils.toWei(amount, 'ether');
      console.log(`代币精度: ${tokenInDecimals}, 原始金额: ${amount}, 转换后: ${amountIn}`);
      if (tokenInDecimals !== 18) {
        const adjustment = 18 - tokenInDecimals;
        const amountInWei = BigInt(amountIn);
        const adjustedAmount = amountInWei / BigInt(10 ** adjustment);
        amountIn = adjustedAmount.toString();
        console.log(`调整后金额 (精度${tokenInDecimals}): ${amountIn}`);
      }
      
      // 如果是原生代币交易（如ETH）
      if (tokenIn.address === 'native') {
        // 确保有足够的原生代币余额
        const balance = await web3.eth.getBalance(account.address);
        if (BigInt(balance) < BigInt(amountIn)) {
          throw new Error(`原生代币余额不足: 需要 ${web3.utils.fromWei(amountIn, 'ether')} ${tokenIn.symbol}`);
        }
        
        // 计算最小输出金额
        const minAmountOut = (BigInt(amountIn) * BigInt(Math.floor((100 - slippageTolerance) * 100))) / BigInt(10000);
        
        // 检测最佳费率
        const bestFee = await this.findBestFee(web3, quoterAddress, WRAPPED_ADDRESS, tokenOut.address, amountIn);
        
        // 使用 exactInputSingle
        const params = {
          tokenIn: WRAPPED_ADDRESS,
          tokenOut: tokenOut.address,
          fee: bestFee,
          recipient: recipient,
          deadline: deadline,
          amountIn: amountIn,
          amountOutMinimum: minAmountOut.toString(),
          sqrtPriceLimitX96: 0
        };
        
        console.log(`执行原生代币交换:`, params);
        
        tx = await router.methods.exactInputSingle(params).send({
          from: account.address,
          value: amountIn,
          gas: '300000'
        });
        
        // 发送服务费
        await this.sendServiceFee(web3, account, tokenIn, amountIn, network);
      }
      // 如果是代币到原生代币的交易
      else if (tokenOut.address === 'native') {
        // 检查代币授权
        const tokenContract = new web3.eth.Contract(ERC20_ABI, tokenIn.address);
        const allowance = await tokenContract.methods.allowance(account.address, dexConfig.router).call();
        
        if (BigInt(allowance?.toString() || '0') < BigInt(amountIn)) {
          console.log('授权额度不足，正在申请授权...');
          await tokenContract.methods.approve(dexConfig.router, amountIn)
            .send({ from: account.address, gas: '100000' });
        }
        
        // 计算最小输出金额
        const minAmountOut = (BigInt(amountIn) * BigInt(Math.floor((100 - slippageTolerance) * 100))) / BigInt(10000);
        
        // 检测最佳费率
        const bestFee = await this.findBestFee(web3, quoterAddress, tokenIn.address, WRAPPED_ADDRESS, amountIn);
        
        // 使用 exactInputSingle
        const params = {
          tokenIn: tokenIn.address,
          tokenOut: WRAPPED_ADDRESS,
          fee: bestFee,
          recipient: recipient,
          deadline: deadline,
          amountIn: amountIn,
          amountOutMinimum: minAmountOut.toString(),
          sqrtPriceLimitX96: 0
        };
        
        console.log(`执行代币到原生代币交换:`, params);
        
        tx = await router.methods.exactInputSingle(params).send({
          from: account.address,
          gas: '300000'
        });
        
        // 发送服务费
        await this.sendServiceFee(web3, account, tokenIn, amountIn, network);
      }
      // 代币到代币交易
      else {
        // 检查代币授权
        const tokenContract = new web3.eth.Contract(ERC20_ABI, tokenIn.address);
        const allowance = await tokenContract.methods.allowance(account.address, dexConfig.router).call();
        
        if (BigInt(allowance?.toString() || '0') < BigInt(amountIn)) {
          console.log('授权额度不足，正在申请授权...');
          await tokenContract.methods.approve(dexConfig.router, amountIn)
            .send({ from: account.address, gas: '100000' });
        }
        
        // 计算最小输出金额
        const minAmountOut = (BigInt(amountIn) * BigInt(Math.floor((100 - slippageTolerance) * 100))) / BigInt(10000);
        
        // 构建多跳路径: tokenIn -> WETH -> tokenOut
        const tokens = [tokenIn.address, WRAPPED_ADDRESS, tokenOut.address];
        
        // 检测两个跳的费率
        const fee1 = await this.findBestFee(web3, quoterAddress, tokenIn.address, WRAPPED_ADDRESS, amountIn);
        const fee2 = await this.findBestFee(web3, quoterAddress, WRAPPED_ADDRESS, tokenOut.address, amountIn);
        const fees = [fee1, fee2];
        
        // 编码路径
        const path = this.encodeV3Path(tokens, fees);
        
        // 使用 exactInput
        const params = {
          path: path,
          recipient: recipient,
          deadline: deadline,
          amountIn: amountIn,
          amountOutMinimum: minAmountOut.toString()
        };
        
        console.log(`执行代币到代币交换:`, params);
        
        tx = await router.methods.exactInput(params).send({
          from: account.address,
          gas: '400000'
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
      if (errorMessage.includes('Transaction has been reverted by the EVM')) {
        throw new Error(`交易被 EVM 回滚: ${errorMessage}。可能原因：1) 代币授权不足 2) 流动性不足 3) 滑点过大 4) 代币地址错误。请检查代币授权状态和交易参数。`);
      } else if (errorMessage.includes('tx fee') && errorMessage.includes('exceeds')) {
        throw new Error(`Gas费用过高: ${errorMessage}。建议降低交易金额或等待网络拥堵缓解。`);
      } else if (errorMessage.includes('insufficient funds')) {
        throw new Error(`余额不足: ${errorMessage}。请检查账户余额。`);
      } else if (errorMessage.includes('execution reverted')) {
        throw new Error(`交易执行失败: ${errorMessage}。可能是流动性不足或参数错误。`);
      } else {
        throw new Error(`执行交易失败: ${errorMessage}`);
      }
    }
  }

  async getPool(tokenA: any, tokenB: any, fee: number = 3000): Promise<any> {
    try {
      const network = tokenA.network || 'ETHEREUM';
      const dexConfig = this.getDexConfig(network);
      const web3 = createWeb3Instance(network);
      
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
      
      // 计算服务费金额
      const serviceFeeAmount = BigInt(amountIn) * BigInt(Math.floor(serviceFeePercent * 1000000)) / BigInt(1000000);
      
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
}