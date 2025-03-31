import { Token } from '../../types/token';
import { IDexService, SwapQuote, SwapParams, QuoteParams, DexPool, DexInfo } from './IDexService';
import { getRealtimePrice } from '../../api/market';
import { DEX_CONFIGS, UNISWAP_V3_CONSTANTS, NETWORKS } from '../../utils/constants';
import { getWeb3Instance } from '../../services/walletService';
//import  store  from 'redux';
import { store } from '../../store';
import type { RootState } from '../../store';
import Web3 from 'web3';

// ERC20代币的基本ABI
const ERC20_ABI = [
  {
    "constant": true,
    "inputs": [
      {
        "name": "owner",
        "type": "address"
      },
      {
        "name": "spender",
        "type": "address"
      }
    ],
    "name": "allowance",
    "outputs": [
      {
        "name": "",
        "type": "uint256"
      }
    ],
    "payable": false,
    "stateMutability": "view",
    "type": "function"
  },
  {
    "constant": false,
    "inputs": [
      {
        "name": "spender",
        "type": "address"
      },
      {
        "name": "amount",
        "type": "uint256"
      }
    ],
    "name": "approve",
    "outputs": [
      {
        "name": "",
        "type": "bool"
      }
    ],
    "payable": false,
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [
      {
        "name": "account",
        "type": "address"
      }
    ],
    "name": "balanceOf",
    "outputs": [
      {
        "name": "",
        "type": "uint256"
      }
    ],
    "payable": false,
    "stateMutability": "view",
    "type": "function"
  }
];

// DEX Router的完整ABI
const DEX_ROUTER_ABI = [
  // 标准ETH/Token交换方法
  {
    "inputs": [
      { "internalType": "uint256", "name": "amountIn", "type": "uint256" },
      { "internalType": "uint256", "name": "amountOutMin", "type": "uint256" },
      { "internalType": "address[]", "name": "path", "type": "address[]" },
      { "internalType": "address", "name": "to", "type": "address" },
      { "internalType": "uint256", "name": "deadline", "type": "uint256" }
    ],
    "name": "swapExactTokensForTokens",
    "outputs": [{ "internalType": "uint256[]", "name": "amounts", "type": "uint256[]" }],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "amountOutMin", "type": "uint256" },
      { "internalType": "address[]", "name": "path", "type": "address[]" },
      { "internalType": "address", "name": "to", "type": "address" },
      { "internalType": "uint256", "name": "deadline", "type": "uint256" }
    ],
    "name": "swapExactETHForTokens",
    "outputs": [{ "internalType": "uint256[]", "name": "amounts", "type": "uint256[]" }],
    "stateMutability": "payable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "amountIn", "type": "uint256" },
      { "internalType": "uint256", "name": "amountOutMin", "type": "uint256" },
      { "internalType": "address[]", "name": "path", "type": "address[]" },
      { "internalType": "address", "name": "to", "type": "address" },
      { "internalType": "uint256", "name": "deadline", "type": "uint256" }
    ],
    "name": "swapExactTokensForETH",
    "outputs": [{ "internalType": "uint256[]", "name": "amounts", "type": "uint256[]" }],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  // TraderJoe V2特定方法
  {
    "inputs": [
      { "internalType": "uint256", "name": "amountOutMin", "type": "uint256" },
      { "internalType": "address[]", "name": "path", "type": "address[]" },
      { "internalType": "address", "name": "to", "type": "address" },
      { "internalType": "uint256", "name": "deadline", "type": "uint256" }
    ],
    "name": "swapAVAXForExactTokens",
    "outputs": [{ "internalType": "uint256[]", "name": "amounts", "type": "uint256[]" }],
    "stateMutability": "payable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "amountIn", "type": "uint256" },
      { "internalType": "uint256", "name": "amountOutMin", "type": "uint256" },
      { "internalType": "address[]", "name": "path", "type": "address[]" },
      { "internalType": "address", "name": "to", "type": "address" },
      { "internalType": "uint256", "name": "deadline", "type": "uint256" }
    ],
    "name": "swapExactTokensForAVAX",
    "outputs": [{ "internalType": "uint256[]", "name": "amounts", "type": "uint256[]" }],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  // QuickSwap V3特定方法
  {
    "inputs": [
      { "internalType": "uint256", "name": "amountOutMin", "type": "uint256" },
      { "internalType": "address[]", "name": "path", "type": "address[]" },
      { "internalType": "address", "name": "to", "type": "address" },
      { "internalType": "uint256", "name": "deadline", "type": "uint256" }
    ],
    "name": "swapExactMATICForTokens",
    "outputs": [{ "internalType": "uint256[]", "name": "amounts", "type": "uint256[]" }],
    "stateMutability": "payable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "amountIn", "type": "uint256" },
      { "internalType": "uint256", "name": "amountOutMin", "type": "uint256" },
      { "internalType": "address[]", "name": "path", "type": "address[]" },
      { "internalType": "address", "name": "to", "type": "address" },
      { "internalType": "uint256", "name": "deadline", "type": "uint256" }
    ],
    "name": "swapExactTokensForMATIC",
    "outputs": [{ "internalType": "uint256[]", "name": "amounts", "type": "uint256[]" }],
    "stateMutability": "nonpayable",
    "type": "function"
  }
];

export class DirectDexService implements IDexService {
  private static instance: DirectDexService;

  private constructor() {}

  static getInstance(): DirectDexService {
    if (!DirectDexService.instance) {
      DirectDexService.instance = new DirectDexService();
    }
    return DirectDexService.instance;
  }

  private getDexConfig(network: string) {
    const config = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
    if (!config) {
      throw new Error(`不支持的网络Direct: ${network}`);
    }
    return config;
  }

  private getDexName(type: string): string {
    switch (type) {
      case 'uniswap_v3':
        return 'Uniswap V3';
      case 'traderjoe_v2':
        return 'TraderJoe V2';
      case 'thruster':
        return 'Thruster';
      case 'quickswap_v3':
        return 'QuickSwap V3';
      case 'alienx_dex':
        return 'AlienX DEX';
      default:
        return type;
    }
  }

  private getServiceFeeAddress(dexType: string): string {
    switch (dexType) {
      case 'uniswap_v3':
        return UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS;
      case 'traderjoe_v2':
        return UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS;
      default:
        return UNISWAP_V3_CONSTANTS.SERVICE_FEE_ADDRESS;
    }
  }

  private getServiceFeePercent(dexType: string): number {
    switch (dexType) {
      case 'uniswap_v3':
        return UNISWAP_V3_CONSTANTS.SERVICE_FEE_PERCENT;
      case 'traderjoe_v2':
        return 0.001;
      default:
        return 0.001;
    }
  }

  private getNetworkGasToken(network: string): string {
    const gasTokens: { [key: string]: string } = {
      ETHEREUM: 'ETH',
      OPTIMISM: 'ETH',
      ARBITRUM: 'ETH',
      POLYGON: 'MATIC',
      BLAST: 'ETH',
      MANTA: 'ETH',
      AVALANCHE: 'AVAX',
      BSC: 'BNB'
    };
    return gasTokens[network] || 'ETH';
  }

  private async estimateGasFee(web3: Web3, network: string, amount?: string): Promise<{ amount: string; token: string }> {
    try {
      const gasPrice = await web3.eth.getGasPrice();
      
      // 基础gas估算值（提高以确保交易成功）
      let estimatedGas = 250000; // 提高默认值

      // 根据交易金额更精细地调整gas估算
      if (amount) {
        const amountNum = parseFloat(amount);
        if (amountNum <= 2) {  // 2美元以下的极小额交易
          estimatedGas = 150000;
        } else if (amountNum <= 5) {  // 5美元以下的小额交易
          estimatedGas = 180000;
        } else if (amountNum <= 20) {  // 20美元以下的交易
          estimatedGas = 200000;
        }
      }

      const gasFeeWei = BigInt(gasPrice) * BigInt(estimatedGas);
      const gasFeeEth = web3.utils.fromWei(gasFeeWei.toString(), 'ether');
      
      // 移除缓冲比例，直接使用计算值
      const calculatedGasFee = Number(gasFeeEth);
      
      // 进一步优化网络倍数  //不明白
      const networkMultiplier = {
        ETHEREUM: 0.005,    // 大幅降低主网倍数
        OPTIMISM: 0.05,   // 进一步优化L2网络倍数
        ARBITRUM: 0.05,
        POLYGON: 0.05,   // 进一步降低其他网络倍数  0.005
        BLAST: 0.005,
        MANTA: 0.005,
        AVALANCHE: 0.005,
        BSC: 0.005
      };

      const multiplier = networkMultiplier[network as keyof typeof networkMultiplier] || 0.5;
      const adjustedGasFee = (calculatedGasFee * multiplier).toFixed(6);
      const gasToken = this.getNetworkGasToken(network);

      console.log(`${network} 预估gas费用: ${adjustedGasFee} ${gasToken}`);
      console.log(`Gas价格: ${web3.utils.fromWei(gasPrice, 'gwei')} Gwei`);
      console.log(`预估Gas用量: ${estimatedGas}`);

      return {
        amount: adjustedGasFee,
        token: gasToken
      };
    } catch (error) {
      console.error('估算gas费用失败:', error);
      // 降低默认预估值
      const safeGasEstimate = network === 'ETHEREUM' ? '0.003' : '0.001';
      return {
        amount: safeGasEstimate,
        token: this.getNetworkGasToken(network)
      };
    }
  }

  async getQuote(params: QuoteParams): Promise<SwapQuote> {
    const { tokenIn, tokenOut, amount } = params;

    try {
      const [fromPriceResult, toPriceResult] = await Promise.all([
        getRealtimePrice(tokenIn.symbol),
        getRealtimePrice(tokenOut.symbol)
      ]);

      const fromPrice = fromPriceResult || '0';
      const toPrice = toPriceResult || '0';

      const fromPriceNum = parseFloat(fromPrice);
      const toPriceNum = parseFloat(toPrice);
      const amountNum = parseFloat(amount);

      const network = tokenIn.symbol.includes('_') ? tokenIn.symbol.split('_')[1] : 'ETHEREUM';
      const dexConfig = this.getDexConfig(network);
      const dexName = this.getDexName(dexConfig.type);
      const serviceFeeAddress = this.getServiceFeeAddress(dexConfig.type);
      const serviceFeePercent = this.getServiceFeePercent(dexConfig.type);
      const web3 = await getWeb3Instance(network);

      const exchangeRate = (fromPriceNum / toPriceNum).toFixed(18);
      const estimatedAmount = (amountNum * fromPriceNum / toPriceNum).toFixed(18);
      const poolFeeRate = dexConfig.defaultFee / 1000000;

      const poolFee = (parseFloat(estimatedAmount) * poolFeeRate).toFixed(18);
      const serviceFee = (parseFloat(estimatedAmount) * serviceFeePercent).toFixed(18);
      const gasFeeInfo = await this.estimateGasFee(web3, network, amount);
      const priceImpact = (amountNum / (fromPriceNum * 1000000) * 100).toFixed(2);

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
        estimatedAmount,
        poolFee,
        serviceFee,
        gasFee: gasFeeInfo.amount,
        gasFeeToken: gasFeeInfo.token,
        priceImpact,
        exchangeRate,
        dexInfo
      };
    } catch (error) {
      console.error('Error getting quote:', error);
      throw new Error('获取报价失败');
    }
  }

  async executeTrade(params: SwapParams): Promise<string> {
    const { tokenIn, tokenOut, amount, recipient, slippageTolerance } = params;

    try {
      const network = tokenIn.symbol.includes('_') ? tokenIn.symbol.split('_')[1] : 'ETHEREUM';
      const dexConfig = this.getDexConfig(network);
      const web3 = await getWeb3Instance(network);

      // 获取当前钱包
      const state = store.getState() as RootState;
      const selectedWallet = state.user.selectedWallet;
      
      if (!selectedWallet || !selectedWallet.privateKey) {
        throw new Error('未选择钱包或私钥不可用');
      }

      // 获取报价
      const quote = await this.getQuote({
        tokenIn,
        tokenOut,
        amount,
        fee: dexConfig.defaultFee
      });

      // 计算最小输出金额（考虑滑点）
      const estimatedAmount = web3.utils.toWei(quote.estimatedAmount, 'ether');
      const minAmountOut = BigInt(estimatedAmount) * BigInt(Math.floor((100 - slippageTolerance) * 100)) / BigInt(10000);

      // 创建路由合约实例
      if (!('router' in dexConfig)) {
        throw new Error(`Router information is missing for the selected DEX configuration.`);
      }
      const router = new web3.eth.Contract(DEX_ROUTER_ABI, dexConfig.router);

      // 准备交易参数
      const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20分钟后过期
      // 根据网络获取正确的WETH/WAVAX地址，并确保地址有效
      const WRAPPED_ADDRESSES: { [key: string]: string } = {
        ETHEREUM: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        ARBITRUM: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
        OPTIMISM: '0x4200000000000000000000000000000000000006',
        POLYGON: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
        BSC: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
        BLAST: '0x4200000000000000000000000000000000000023',
        MANTA: '0x0Dc808adcE2099A9F62AA87D9670745AbA741746',
        AVALANCHE: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7'
      };

      // 验证网络支持
      if (!WRAPPED_ADDRESSES[network]) {
        throw new Error(`不支持的网络: ${network}`);
      }
      const WRAPPED_ADDRESS = WRAPPED_ADDRESSES[network] || WRAPPED_ADDRESSES.ETHEREUM;
      // 构建交易路径
      let path: string[];
      if (tokenIn.address === 'native') {
        // 从原生代币到其他代币：WETH -> 目标代币
        path = [WRAPPED_ADDRESS, tokenOut.address];
      } else if (tokenOut.address === 'native') {
        // 从其他代币到原生代币：源代币 -> WETH
        path = [tokenIn.address, WRAPPED_ADDRESS];
      } else {
        // 代币到代币：源代币 -> 目标代币
        path = [tokenIn.address, tokenOut.address];
      }

      // 验证路径中的地址
      for (const address of path) {
        if (!Web3.utils.isAddress(address)) {
          throw new Error(`无效的地址格式: ${address}`);
        }
        
        // 跳过已知的 wrapped token 地址验证
        const isWrappedToken = Object.values(WRAPPED_ADDRESSES).includes(address);
        if (!isWrappedToken) {
          try {
            const code = await web3.eth.getCode(address);
            if (code === '0x' || code === '0x0') {
              console.warn(`警告: 地址 ${address} 可能不是合约地址`);
            }
          } catch (error) {
            console.warn(`获取合约代码失败: ${error}`);
            // 继续执行，不中断交易
          }
        }
      }
      const amountIn = web3.utils.toWei(amount, 'ether');

      // 添加钱包账户
      const account = web3.eth.accounts.privateKeyToAccount(selectedWallet.privateKey);
      web3.eth.accounts.wallet.add(account);

      let tx;

      // 获取动态gas限制（提高限制以确保交易成功）
      const gasLimits = {
        APPROVE: '100000',     // 提高approve操作的gas限制
        SWAP_NATIVE: '250000', // 提高原生代币swap的gas限制
        SWAP_ERC20: '250000'   // 提高ERC20代币swap的gas限制
      };

      // 根据交易金额更精细地调整gas限制
      let baseGasLimit = gasLimits.SWAP_ERC20;
      const amountNum = parseFloat(amount);
      if (amountNum <= 2) {  // 2美元以下的极小额交易
        baseGasLimit = '65000';
      } else if (amountNum <= 5) {  // 5美元以下的小额交易
        baseGasLimit = '75000';
      } else if (amountNum <= 20) {  // 20美元以下的交易
        baseGasLimit = '85000';
      }

      // 验证当前网络连接
      try {
        const currentChainId = await web3.eth.getChainId();
        const networkConfig = NETWORKS[network as keyof typeof NETWORKS];
        if (!networkConfig) {
          throw new Error(`未找到网络配置: ${network}`);
        }
        const currentChainIdNumber = Number(currentChainId);
        if (currentChainIdNumber !== networkConfig.chainId) {
          throw new Error(`网络不匹配: 期望 ${network} (ChainId: ${networkConfig.chainId}), 当前 ChainId: ${currentChainIdNumber}`);
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : '未知错误';
        console.error('网络验证失败:', errorMessage);
        throw new Error(`网络连接验证失败: ${errorMessage}`);
      }

      // 根据DEX类型选择不同的处理逻辑
      const dexType = dexConfig.type;
      
      // 如果是原生代币交易（如ETH/AVAX）
      if (tokenIn.address === 'native') {
        try {
          // 验证输出代币地址
          if (!Web3.utils.isAddress(tokenOut.address)) {
            throw new Error(`无效的输出代币地址: ${tokenOut.address}`);
          }

          // 确保有足够的原生代币余额
          const balance = await web3.eth.getBalance(account.address);
          if (BigInt(balance) < BigInt(amountIn)) {
            throw new Error(`原生代币余额不足: 需要 ${web3.utils.fromWei(amountIn, 'ether')} ${tokenIn.symbol}`);
          }

          // 准备交易参数，增加gas限制
          const txParams = {
            from: account.address,
            value: amountIn,
            gas: '300000' // 提高原生代币交易的gas限制
          };

          // 检查网络是否支持EIP-1559并优化gas设置
          const block = await web3.eth.getBlock('latest');
          if (block && 'baseFeePerGas' in block) {
            // 网络支持EIP-1559，使用更高的maxFeePerGas和maxPriorityFeePerGas
            const baseFee = BigInt(block.baseFeePerGas || '0');
            const maxBaseFee = baseFee * BigInt(2); // 提高到基础费用的2倍
            const maxPriorityFee = BigInt(web3.utils.toWei('3', 'gwei')); // 提高到3 Gwei的优先费用
            
            Object.assign(txParams, {
              maxFeePerGas: web3.utils.toHex((maxBaseFee + maxPriorityFee).toString()),
              maxPriorityFeePerGas: web3.utils.toHex(maxPriorityFee.toString())
            });
          } else {
            // 网络不支持EIP-1559，使用传统的gasPrice
            const gasPrice = await web3.eth.getGasPrice();
            const gasPriceWithBuffer = BigInt(gasPrice) * BigInt(12) / BigInt(10);
            Object.assign(txParams, {
              gasPrice: web3.utils.toHex(gasPriceWithBuffer.toString())
            });
          }

          // 根据DEX类型选择正确的交易方法并验证方法存在
          const methodName = dexType === 'traderjoe_v2' ? 'swapAVAXForExactTokens' : 
                           dexType === 'quickswap_v3' ? 'swapExactMATICForTokens' : 
                           'swapExactETHForTokens';

          if (!router.methods[methodName]) {
            throw new Error(`不支持的DEX方法: ${methodName}`);
          }

          // 估算gas用量
          try {
            const gasEstimate = await router.methods[methodName](
              minAmountOut.toString(),
              path,
              recipient,
              deadline
            ).estimateGas({
              ...txParams,
              gas: undefined // 移除gas参数以获取准确的估算
            });

            // 更新gas限制（增加20%缓冲）
            txParams.gas = Math.floor(Number(gasEstimate) * 1.2).toString();
          } catch (error) {
            console.warn('Gas估算失败，使用基础限制:', error);
          }

          // 执行交易
          tx = await router.methods[methodName](
            minAmountOut.toString(),
            path,
            recipient,
            deadline
          ).send(txParams);
        } catch (error) {
          console.error('Swap ETH error:', error);
          const errorMessage = error instanceof Error ? error.message : '未知错误';
          throw new Error(`兑换ETH失败: ${errorMessage}`);
        }
      }
      // 如果是代币到ETH的交易
      else if (tokenOut.address === 'native') {

        // 首先需要批准路由合约使用代币
        const tokenContract = new web3.eth.Contract(ERC20_ABI, tokenIn.address);
        const allowance = await tokenContract.methods.allowance(account.address, dexConfig.router).call();
        
        if (allowance !== undefined && allowance !== null) {
          if (BigInt(allowance.toString()) < BigInt(amountIn)) {
            await tokenContract.methods.approve(dexConfig.router, amountIn)
              .send({ from: account.address, gas: gasLimits.APPROVE });
          }
        }

        // 准备交易参数
        const txParams = {
          from: account.address,
          gas: baseGasLimit
        };

        // 检查网络是否支持EIP-1559
        const block = await web3.eth.getBlock('latest');
        if (block && 'baseFeePerGas' in block) {
          const baseFee = BigInt(block.baseFeePerGas || '0');
          const maxBaseFee = baseFee * BigInt(15) / BigInt(10);
          const maxPriorityFee = BigInt(web3.utils.toWei('2', 'gwei'));
          
          Object.assign(txParams, {
            maxFeePerGas: web3.utils.toHex((maxBaseFee + maxPriorityFee).toString()),
            maxPriorityFeePerGas: web3.utils.toHex(maxPriorityFee.toString())
          });
        } else {
          const gasPrice = await web3.eth.getGasPrice();
          const gasPriceWithBuffer = BigInt(gasPrice) * BigInt(12) / BigInt(10);
          Object.assign(txParams, {
            gasPrice: web3.utils.toHex(gasPriceWithBuffer.toString())
          });
        }

        // 根据DEX类型选择正确的交易方法
        const methodName = dexType === 'traderjoe_v2' ? 'swapExactTokensForAVAX' :
                          dexType === 'quickswap_v3' ? 'swapExactTokensForMATIC' :
                          'swapExactTokensForETH';

        // 估算gas用量
        try {
          const gasEstimate = await router.methods[methodName](
            amountIn,
            minAmountOut.toString(),
            path,
            recipient,
            deadline
          ).estimateGas({
            ...txParams,
            gas: undefined
          });

          // 更新gas限制（增加20%缓冲）
          txParams.gas = Math.floor(Number(gasEstimate) * 1.2).toString();
        } catch (error) {
          console.warn('Gas估算失败，使用基础限制:', error);
        }

        // 执行交易
        tx = await router.methods[methodName](
          amountIn,
          minAmountOut.toString(),
          path,
          recipient,
          deadline
        ).send(txParams);
      }
      // 如果都是ERC20代币
      else {
        // 首先需要批准路由合约使用代币
        const tokenContract = new web3.eth.Contract(ERC20_ABI, tokenIn.address);
        const allowance = await tokenContract.methods.allowance(account.address, dexConfig.router).call();
        if (allowance !== undefined && allowance !== null) {
          if (BigInt(allowance.toString()) < BigInt(amountIn)) {
            await tokenContract.methods.approve(dexConfig.router, amountIn)
              .send({ from: account.address, gas: gasLimits.APPROVE });
          }
        }

        tx = await router.methods.swapExactTokensForTokens(
          amountIn,
          minAmountOut.toString(),
          path,
          recipient,
          deadline
        ).send({ from: account.address, gas: baseGasLimit });
      }

      return tx.transactionHash;
    } catch (error) {
      console.error('执行交易失败:', error);
      throw new Error(error instanceof Error ? error.message : '执行交易失败');
    }
  }

  async getPool(tokenA: Token, tokenB: Token): Promise<DexPool | null> {
    try {
      const network = tokenA.symbol.includes('_') ? tokenA.symbol.split('_')[1] : 'ETHEREUM';
      const dexConfig = this.getDexConfig(network);
      const dexName = this.getDexName(dexConfig.type);
      const serviceFeeAddress = this.getServiceFeeAddress(dexConfig.type);
      const serviceFeePercent = this.getServiceFeePercent(dexConfig.type);

      const [priceAResult, priceBResult] = await Promise.all([
        getRealtimePrice(tokenA.symbol),
        getRealtimePrice(tokenB.symbol)
      ]);

      const priceA = priceAResult || '0';
      const priceB = priceBResult || '0';

      const priceANum = parseFloat(priceA);
      const priceBNum = parseFloat(priceB);

      console.log(`使用 ${dexName} 资金池 (${'router' in dexConfig ? dexConfig.router : '无路由器信息'})`);
      console.log(`服务费地址: ${serviceFeeAddress}`);

      const web3 = await getWeb3Instance(network);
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
        token0: tokenA,
        token1: tokenB,
        token0Price: {
          toSignificant: (decimals: number) => (priceANum / priceBNum).toFixed(decimals)
        },
        token1Price: {
          toSignificant: (decimals: number) => (priceBNum / priceANum).toFixed(decimals)
        },
        dexInfo
      };
    } catch (error) {
      console.error('Error getting pool:', error);
      return null;
    }
  }
}