import { createWeb3Instance } from './web3';
import { DEX_CONFIGS } from './constants';
import { safeToString } from './web3Helpers';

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
    "constant": true,
    "inputs": [],
    "name": "decimals",
    "outputs": [{"name": "", "type": "uint8"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [],
    "name": "symbol",
    "outputs": [{"name": "", "type": "string"}],
    "type": "function"
  }
];

// Uniswap V3 Pool ABI
const POOL_ABI = [
  {
    "constant": true,
    "inputs": [],
    "name": "liquidity",
    "outputs": [{"name": "", "type": "uint128"}],
    "type": "function"
  },
  {
    "constant": true,
    "inputs": [],
    "name": "slot0",
    "outputs": [
      {"name": "sqrtPriceX96", "type": "uint160"},
      {"name": "tick", "type": "int24"},
      {"name": "observationIndex", "type": "uint16"},
      {"name": "observationCardinality", "type": "uint16"},
      {"name": "observationCardinalityNext", "type": "uint16"},
      {"name": "feeProtocol", "type": "uint8"},
      {"name": "unlocked", "type": "bool"}
    ],
    "type": "function"
  }
];

export interface DebugResult {
  success: boolean;
  issues: string[];
  details: {
    walletBalance: string;
    tokenBalance: string;
    tokenAllowance: string;
    requiredAmount: string;
    poolLiquidity: string;
    gasPrice: string;
    estimatedGas: string;
  };
  recommendations: string[];
}

export class TransactionDebugger {
  /**
   * 调试交易失败原因
   */
  static async debugTransaction(
    walletAddress: string,
    tokenInAddress: string,
    tokenOutAddress: string,
    amount: string,
    network: string = 'ETHEREUM'
  ): Promise<DebugResult> {
    const issues: string[] = [];
    const recommendations: string[] = [];
    
    try {
      if ((network || '').toUpperCase() === 'SOLANA') {
        return await this.debugSolanaTransaction(
          walletAddress,
          tokenInAddress,
          tokenOutAddress,
          amount
        );
      }

      // 转换网络名称为小写，因为createWeb3Instance使用小写
      const networkKey = network.toLowerCase();
      const web3 = createWeb3Instance(networkKey);
      const dexConfig = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
      
      if (!dexConfig || !dexConfig.router) {
        issues.push(`不支持的网络: ${network}`);
        return { success: false, issues, details: {} as any, recommendations };
      }
      
      const routerAddress = dexConfig.router;
      
      // 检查是否为原生代币
      const isNativeToken = tokenInAddress === 'native' || tokenInAddress === '0x0000000000000000000000000000000000000000';
      
      let walletBalance, tokenBalance, tokenAllowance, tokenDecimals, tokenSymbol;
      
      if (isNativeToken) {
        // 原生代币，只获取ETH余额
        walletBalance = await web3.eth.getBalance(walletAddress);
        tokenBalance = '0'; // 原生代币没有代币余额概念
        tokenAllowance = '0'; // 原生代币不需要授权
        tokenDecimals = '18'; // ETH默认18位精度
        tokenSymbol = 'ETH';
      } else {
        // ERC20代币，获取完整信息（含 Arbitrum USDC 地址自动甄别）
        const isArbitrum = (network || '').toUpperCase() === 'ARBITRUM';
        const lowerAddr = (tokenInAddress || '').toLowerCase();
        const usdcE = '0xff970a61a04b1ca14834a43f5de4533ebddb5cc8';
        const usdcNative = '0xaf88d065e77c8cc2239327c5edb3a432268e5831';

        // 若为 Arbitrum 的 USDC，则在 USDC.e 与原生 USDC 中选择“余额或授权更高”的地址用于诊断
        let effectiveAddress = lowerAddr;
        try {
          const tmpContract = new web3.eth.Contract(ERC20_ABI, tokenInAddress);
          const sym = await tmpContract.methods.symbol().call();
          if (isArbitrum && (sym || '').toString().toUpperCase() === 'USDC') {
            const candidates = [usdcE, usdcNative];
            let bestAddr = lowerAddr;
            let bestScore = BigInt(-1);
            for (const c of candidates) {
              const cContract = new web3.eth.Contract(ERC20_ABI, c);
              const [cBal, cAllow] = await Promise.all([
                cContract.methods.balanceOf(walletAddress).call(),
                cContract.methods.allowance(walletAddress, routerAddress).call()
              ]);
              // 以 余额 + 授权 的和作为评分，择优
              const cBalStr = safeToString(cBal);
              const cAllowStr = safeToString(cAllow);
              const score = BigInt(cBalStr) + BigInt(cAllowStr);
              if (score > bestScore) {
                bestScore = score;
                bestAddr = c;
              }
            }
            effectiveAddress = bestAddr;
            if (effectiveAddress !== lowerAddr) {
              recommendations.push(`自动选择 Arbitrum USDC 地址: ${effectiveAddress}（基于余额/授权更高）`);
            }
          }
        } catch {}

        const tokenContract = new web3.eth.Contract(ERC20_ABI, effectiveAddress);
        [walletBalance, tokenBalance, tokenAllowance, tokenDecimals, tokenSymbol] = await Promise.all([
          web3.eth.getBalance(walletAddress),
          tokenContract.methods.balanceOf(walletAddress).call(),
          tokenContract.methods.allowance(walletAddress, routerAddress).call(),
          tokenContract.methods.decimals().call(),
          tokenContract.methods.symbol().call()
        ]);
      }
      
      // 确保所有值都是字符串
      const walletBalanceStr = walletBalance?.toString() || '0';
      const tokenBalanceStr = tokenBalance?.toString() || '0';
      const tokenAllowanceStr = tokenAllowance?.toString() || '0';
      const tokenDecimalsStr = tokenDecimals?.toString() || '18';
      const tokenSymbolStr = tokenSymbol?.toString() || 'Unknown';
      
      // 转换金额
      const tokenDecimalsNum = parseInt(tokenDecimalsStr);
      const amountInWei = tokenDecimalsNum === 18 
        ? web3.utils.toWei(amount, 'ether')
        : (parseFloat(amount) * Math.pow(10, tokenDecimalsNum)).toString();
      
      // 根据代币精度格式化数值（ERC20 非 18 位时不能直接用 fromWei）
      const formatByDecimals = (raw: string, decimals: number): string => {
        if (!raw) return '0';
        if (decimals === 18) return web3.utils.fromWei(raw, 'ether');
        const divisor = Math.pow(10, decimals);
        try {
          return (parseFloat(raw) / divisor).toString();
        } catch {
          return '0';
        }
      };

      const walletBalanceFormatted = web3.utils.fromWei(walletBalanceStr, 'ether');
      const tokenBalanceFormatted = formatByDecimals(tokenBalanceStr, tokenDecimalsNum);
      const tokenAllowanceFormatted = formatByDecimals(tokenAllowanceStr, tokenDecimalsNum);
      const requiredAmountFormatted = formatByDecimals(amountInWei, tokenDecimalsNum);
      
      // 检查余额 - 对于原生代币和WETH，检查ETH余额；对于其他ERC20代币，检查代币余额
      const isNativeOrWETH = isNativeToken || 
                            tokenInAddress === '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2' || // Ethereum WETH
                            tokenInAddress === '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1'; // Arbitrum WETH
      
      if (isNativeOrWETH) {
        // 原生代币（ETH）或WETH，检查ETH余额
        if (BigInt(walletBalanceStr) < BigInt(amountInWei)) {
          issues.push(`ETH余额不足: 当前 ${walletBalanceFormatted} ETH, 需要 ${requiredAmountFormatted} ETH`);
          recommendations.push('请确保钱包中有足够的ETH余额');
        }
      } else {
        // 其他ERC20代币，检查代币余额
        if (BigInt(tokenBalanceStr) < BigInt(amountInWei)) {
          issues.push(`代币余额不足: 当前 ${tokenBalanceFormatted} ${tokenSymbolStr}, 需要 ${requiredAmountFormatted} ${tokenSymbolStr}`);
          recommendations.push('请确保钱包中有足够的代币余额');
        }
      }
      
      // 检查授权 - 只有非原生代币和非WETH需要授权
      if (!isNativeToken && !isNativeOrWETH) {
        if (BigInt(tokenAllowanceStr) < BigInt(amountInWei)) {
          // 交易流程会自动进行授权，不再视为阻塞性错误，仅给出提示
          recommendations.push('检测到授权额度不足，系统将在提交交易时自动执行授权');
        }
      }
      
      // 检查ETH余额（用于Gas）
      const baseGasPrice = await web3.eth.getGasPrice();
      const gasPriceGwei = parseFloat(web3.utils.fromWei(baseGasPrice.toString(), 'gwei'));
      const adjustedGasPrice = gasPriceGwei < 1 ? 1.1 : gasPriceGwei * 1.1; // 与DirectDexService保持一致
      const adjustedGasPriceWei = web3.utils.toWei(adjustedGasPrice.toString(), 'gwei');
      
      const estimatedGas = 200000;
      const gasCost = BigInt(adjustedGasPriceWei.toString()) * BigInt(estimatedGas);
      
      if (BigInt(walletBalanceStr) < gasCost) {
        issues.push(`ETH余额不足以支付Gas费用: 需要 ${web3.utils.fromWei(gasCost.toString(), 'ether')} ETH`);
        recommendations.push('请确保钱包中有足够的ETH支付Gas费用');
      }
      
      // 检查Gas价格是否过低
      if (gasPriceGwei < 1.0) {
        issues.push(`Gas价格过低: ${gasPriceGwei.toFixed(2)} Gwei，系统将调整为 ${adjustedGasPrice.toFixed(2)} Gwei`);
        recommendations.push('系统将自动调整Gas价格到至少1.1 Gwei');
      } else if (gasPriceGwei < 5.0) {
        issues.push(`Gas价格较低: ${gasPriceGwei.toFixed(2)} Gwei，系统将调整为 ${adjustedGasPrice.toFixed(2)} Gwei`);
        recommendations.push('建议增加Gas价格以提高交易成功率');
      }
      
      // 检查交易金额是否过小
      const amountInEth = parseFloat(web3.utils.fromWei(amountInWei, 'ether'));
      if (amountInEth < 0.0001) {
        issues.push(`交易金额过小: ${amountInEth} ETH，可能导致交易失败`);
        recommendations.push('请尝试增加交易金额');
      }
      
      // 检查滑点容忍度
      const slippageTolerance = 2.0; // 从常量获取
      if (slippageTolerance < 0.5) {
        issues.push(`滑点容忍度过低: ${slippageTolerance}%，建议至少 0.5%`);
        recommendations.push('请增加滑点容忍度');
      }
      
      // 检查网络配置
      if (!dexConfig || !dexConfig.router) {
        issues.push(`网络配置错误: 找不到 ${network} 网络的DEX配置`);
        recommendations.push('请检查网络配置或选择支持的网络');
      }
      
      // 检查代币地址是否匹配网络（仅对非原生代币）
      if (!isNativeToken) {
        if (tokenInAddress === '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1' && network !== 'ARBITRUM') {
          issues.push(`❌ 严重错误: 代币地址与网络不匹配！`);
          issues.push(`   - 使用的WETH地址: ${tokenInAddress}`);
          issues.push(`   - 该地址属于: Arbitrum网络`);
          issues.push(`   - 当前交易网络: ${network}`);
          recommendations.push('🚨 请切换到Arbitrum网络或选择Ethereum网络的WETH地址');
          recommendations.push('Ethereum WETH地址: 0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2');
        }
        
        // 检查其他常见的网络不匹配情况
        if (tokenInAddress === '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2' && network !== 'ETHEREUM') {
          issues.push(`❌ 代币地址与网络不匹配: Ethereum WETH地址用于非Ethereum网络`);
          recommendations.push('请切换到Ethereum网络或选择正确的WETH地址');
        }
      }
      
      // 尝试模拟交易来检测问题
      try {
        const routerAddress = dexConfig?.router || '0xE592427A0AEce92De3Edee1F18E0157c05861564';
        const routerABI = [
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
        ];
        
        const router = new web3.eth.Contract(routerABI, routerAddress);
        
        // 构建交易参数
        const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20分钟
        const minAmountOut = ((BigInt(amountInWei) * BigInt(Math.floor((100 - slippageTolerance) * 100))) / BigInt(10000)).toString();
        
        const wrappedForSimulation: Record<string, string> = {
          ETHEREUM: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
          ARBITRUM: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
          OPTIMISM: '0x4200000000000000000000000000000000000006',
          POLYGON: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
          BSC: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
          AVALANCHE: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7'
        };
        const wrappedNative = wrappedForSimulation[(network || '').toUpperCase()] || wrappedForSimulation.ETHEREUM;
        const simulationTokenOut = tokenOutAddress === 'native' || tokenOutAddress === '0x0000000000000000000000000000000000000000'
          ? wrappedNative
          : tokenOutAddress;
        if ((network || '').toUpperCase() === 'BSC' || !web3.utils.isAddress(simulationTokenOut)) {
          throw new Error('当前网络使用 PancakeSwap V2，跳过 V3 路由模拟');
        }
        const params = {
          tokenIn: isNativeOrWETH ? wrappedNative : tokenInAddress,
          tokenOut: simulationTokenOut,
          fee: 3000, // 使用默认费率
          recipient: walletAddress,
          deadline: deadline,
          amountIn: amountInWei,
          amountOutMinimum: minAmountOut,
          sqrtPriceLimitX96: 0
        };
        
        // 尝试估算Gas
        try {
          console.log(`🔍 开始Gas估算...`);
          console.log(`交易参数:`, {
            tokenIn: params.tokenIn,
            tokenOut: params.tokenOut,
            fee: params.fee,
            amountIn: params.amountIn,
            amountOutMinimum: params.amountOutMinimum
          });
          
          const gasEstimate = await router.methods.exactInputSingle(params).estimateGas({
            from: walletAddress,
            value: isNativeOrWETH ? amountInWei : '0'
          });
          
          console.log(`✅ Gas估算成功: ${gasEstimate}`);
          
          if (gasEstimate > 500000) {
            issues.push(`Gas估算过高: ${gasEstimate}，可能交易过于复杂`);
            recommendations.push('请尝试简化交易或增加Gas限制');
          }
        } catch (gasError) {
          console.log(`❌ Gas估算失败:`, gasError);
          issues.push(`Gas估算失败: ${gasError instanceof Error ? gasError.message : '未知错误'}`);
          recommendations.push('交易参数可能有问题，请检查代币地址和金额');
          
          // 提供更详细的错误分析
          if (gasError instanceof Error) {
            if (gasError.message.includes('execution reverted')) {
              issues.push('交易可能因为流动性不足或参数错误而回滚');
              recommendations.push('请检查流动性池状态和交易参数');
            } else if (gasError.message.includes('insufficient funds')) {
              issues.push('账户余额不足');
              recommendations.push('请确保账户有足够的ETH支付Gas费用');
            }
          }
        }
        
      } catch (simulationError) {
        issues.push(`交易模拟失败: ${simulationError instanceof Error ? simulationError.message : '未知错误'}`);
        recommendations.push('请检查网络连接和交易参数');
      }
      
      // 检查流动性池
      let poolLiquidity = '0';
      try {
        // 对于原生代币，使用WETH地址查询流动性池
        const wethAddresses: { [key: string]: string } = {
          ETHEREUM: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
          ARBITRUM: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
          OPTIMISM: '0x4200000000000000000000000000000000000006',
          POLYGON: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
          BSC: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
          AVALANCHE: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7'
        };
        const wethAddress = wethAddresses[network];
        if (!wethAddress) {
          console.error(`❌ 未找到 ${network} 网络的 WETH 地址配置`);
          throw new Error(`不支持的网络: ${network}`);
        }
        const tokenA = isNativeToken ? wethAddress : tokenInAddress;
        
        // 处理输出代币地址 - 如果是原生代币，使用 WETH 地址
        const isTokenOutNative = tokenOutAddress === 'native';
        const tokenB = isTokenOutNative ? wethAddress : tokenOutAddress;
        
        console.log(`🔍 开始查询流动性池...`);
        console.log(`输入代币: ${tokenA} (${isNativeToken ? 'WETH' : 'ERC20'})`);
        console.log(`输出代币: ${tokenB} (${isTokenOutNative ? 'WETH' : 'ERC20'})`);
        console.log(`输出代币原始地址: ${tokenOutAddress}`);
        console.log(`网络: ${network}`);
        console.log(`输入是否为原生代币: ${isNativeToken}`);
        console.log(`输出是否为原生代币: ${isTokenOutNative}`);
        
        // 验证代币地址
        if (!web3.utils.isAddress(tokenA)) {
          issues.push(`输入代币地址无效: ${tokenA}`);
          recommendations.push('请检查代币配置');
        }
        
        if (!web3.utils.isAddress(tokenB)) {
          issues.push(`输出代币地址无效: ${tokenB} (原始: ${tokenOutAddress})`);
          recommendations.push('请检查代币配置');
        }
        
        if (web3.utils.isAddress(tokenA) && web3.utils.isAddress(tokenB)) {
          // 首先尝试通过Factory查询
          const poolAddress = await this.getPoolAddress(web3, tokenA, tokenB);
          
          if (poolAddress && poolAddress !== '0x0000000000000000000000000000000000000000') {
            console.log(`✅ 通过Factory找到流动性池: ${poolAddress}`);
            
            try {
              const poolContract = new web3.eth.Contract(POOL_ABI, poolAddress);
              const liquidity = await poolContract.methods.liquidity().call();
              const liquidityStr = safeToString(liquidity);
              poolLiquidity = web3.utils.fromWei(liquidityStr, 'ether');
              
              console.log(`池子流动性: ${liquidityStr} (${poolLiquidity} ETH)`);
              
              if (BigInt(liquidityStr) === BigInt(0)) {
                issues.push('流动性池没有流动性');
                recommendations.push('请选择其他交易对或等待流动性提供者添加流动性');
              } else {
                console.log(`✅ 流动性池检查通过: ${poolLiquidity} ETH`);
              }
            } catch (poolError) {
              issues.push(`无法查询池子流动性: ${poolError instanceof Error ? poolError.message : '未知错误'}`);
              recommendations.push('池子可能不存在或网络连接有问题');
            }
          } else {
            console.log(`❌ 通过Factory未找到流动性池`);
            
            // 尝试直接查询已知的WETH/USDT池地址
            if (isNativeToken && tokenB.toLowerCase() === '0xdac17f958d2ee523a2206206994597c13d831ec7') {
              console.log(`🔍 尝试查询已知的WETH/USDT池...`);
              
              // 已知的WETH/USDT池地址（3000费率）
              const knownPoolAddresses = [
                '0x11b815efB8f581194ae79006d24E0d814B7697F6', // 3000费率
                '0x4e68Ccd3E89f51C3074ca5072bbAC773960dFa36', // 500费率
                '0x88e6A0c2dDD26FEEb64F039a2c41296FcB3f5640'  // 10000费率
              ];
              
              for (const knownPoolAddress of knownPoolAddresses) {
                try {
                  console.log(`尝试池子地址: ${knownPoolAddress}`);
                  const poolContract = new web3.eth.Contract(POOL_ABI, knownPoolAddress);
                  const liquidity = await poolContract.methods.liquidity().call();
                  const liquidityStr = safeToString(liquidity);
                  
                  console.log(`池子 ${knownPoolAddress} 流动性: ${liquidityStr}`);
                  
                  if (BigInt(liquidityStr) > BigInt(0)) {
                    console.log(`✅ 找到有效池子: ${knownPoolAddress}, 流动性: ${liquidityStr}`);
                    poolLiquidity = web3.utils.fromWei(liquidityStr, 'ether');
                    break;
                  }
                } catch (error) {
                  console.log(`池子 ${knownPoolAddress} 查询失败:`, error);
                }
              }
              
              if (BigInt(poolLiquidity) === BigInt(0)) {
                issues.push('找不到有效的WETH/USDT流动性池');
                recommendations.push('请检查网络连接或尝试其他交易对');
              }
            } else {
              console.log(`❌ 不满足已知池子查询条件:`);
              console.log(`  - 是否为原生代币: ${isNativeToken}`);
              console.log(`  - USDT地址匹配: ${tokenOutAddress.toLowerCase() === '0xdac17f958d2ee523a2206206994597c13d831ec7'}`);
              console.log(`  - 实际USDT地址: ${tokenOutAddress}`);
              
              issues.push('找不到流动性池');
              recommendations.push('请检查代币地址是否正确，或选择其他交易对');
            }
            
            console.log('尝试查询的池子组合:', {
              tokenA: tokenA,
              tokenB: tokenOutAddress,
              isNative: isNativeToken
            });
            
            // 无论如何都尝试查询一个已知的WETH/USDT池作为测试
            console.log(`🧪 测试查询已知WETH/USDT池...`);
            try {
              const testPoolAddress = '0x11b815efB8f581194ae79006d24E0d814B7697F6';
              const testPoolContract = new web3.eth.Contract(POOL_ABI, testPoolAddress);
              const testLiquidity = await testPoolContract.methods.liquidity().call();
              console.log(`测试池子 ${testPoolAddress} 流动性: ${testLiquidity}`);
              
              const testLiquidityStr = safeToString(testLiquidity);
              if (BigInt(testLiquidityStr) > BigInt(0)) {
                console.log(`✅ 测试池子有效，流动性: ${testLiquidityStr}`);
                poolLiquidity = web3.utils.fromWei(testLiquidityStr, 'ether');
                issues.push('通过测试池子找到流动性，但Factory查询失败');
                recommendations.push('可能是Factory查询问题，但交易应该可以正常进行');
              }
            } catch (testError) {
              console.log(`❌ 测试池子查询失败:`, testError);
            }
          }
        }
      } catch (error) {
        issues.push(`无法检查流动性池状态: ${error instanceof Error ? error.message : '未知错误'}`);
        recommendations.push('请检查网络连接和代币地址');
      }
      
      // 即使没有检测到问题，也提供调试信息
      const hasIssues = issues.length > 0;
      
      return {
        success: !hasIssues,
        issues: hasIssues ? issues : ['未发现明显问题，但交易仍然失败'],
        details: {
          walletBalance: walletBalanceFormatted,
          tokenBalance: tokenBalanceFormatted,
          tokenAllowance: tokenAllowanceFormatted,
          requiredAmount: requiredAmountFormatted,
          poolLiquidity,
          gasPrice: `${adjustedGasPrice.toFixed(2)} Gwei (调整后)`,
          estimatedGas: estimatedGas.toString()
        },
        recommendations: hasIssues ? recommendations : ['请检查网络状态、Gas价格或尝试增加滑点容忍度']
      };
      
    } catch (error) {
      issues.push(`调试过程中出错: ${error instanceof Error ? error.message : '未知错误'}`);
      recommendations.push('请检查网络连接和代币地址');
      
      return { success: false, issues, details: {} as any, recommendations };
    }
  }
  
  /**
   * 获取流动性池地址
   */
  private static async getPoolAddress(web3: any, tokenA: string, tokenB: string): Promise<string> {
    try {
      const factoryAddress = '0x1F98431c8aD98523631AE4a59f267346ea31F984';
      const factoryABI = [
        {
          "inputs": [
            {"name": "tokenA", "type": "address"},
            {"name": "tokenB", "type": "address"},
            {"name": "fee", "type": "uint24"}
          ],
          "name": "getPool",
          "outputs": [{"name": "pool", "type": "address"}],
          "stateMutability": "view",
          "type": "function"
        }
      ];
      
      const factory = new web3.eth.Contract(factoryABI, factoryAddress);
      
      // 尝试多个费率档位
      const fees = [500, 3000, 10000];
      
      for (const fee of fees) {
        try {
          const poolAddress = await factory.methods.getPool(tokenA, tokenB, fee).call();
          if (poolAddress && poolAddress !== '0x0000000000000000000000000000000000000000') {
            console.log(`找到流动性池: ${poolAddress}, 费率: ${fee}`);
            return poolAddress;
          }
        } catch (error) {
          console.log(`费率 ${fee} 的池子不存在或查询失败:`, error);
        }
      }
      
      console.log('所有费率档位都没有找到流动性池');
      return '';
    } catch (error) {
      console.error('获取池子地址失败:', error);
      return '';
    }
  }
  
  /**
   * Solana 兑换失败诊断（Jupiter，非 EVM）
   */
  private static async debugSolanaTransaction(
    walletAddress: string,
    tokenInAddress: string,
    tokenOutAddress: string,
    amount: string
  ): Promise<DebugResult> {
    const issues: string[] = [];
    const recommendations: string[] = [];
    const WSOL_MINT = 'So11111111111111111111111111111111111111112';
    const emptyDetails = {
      walletBalance: '0',
      tokenBalance: '0',
      tokenAllowance: '无需授权',
      requiredAmount: amount || '0',
      poolLiquidity: 'Jupiter 聚合路由',
      gasPrice: '优先费 auto',
      estimatedGas: '~0.000005 SOL'
    };

    try {
      const { PublicKey } = await import('@solana/web3.js');
      const { createWorkingSolanaConnection } = await import('../services/solanaRpc');
      const connection = await createWorkingSolanaConnection('confirmed');

      let owner: InstanceType<typeof PublicKey>;
      try {
        owner = new PublicKey(walletAddress);
      } catch {
        issues.push(`钱包地址不是有效的 Solana 公钥: ${walletAddress}`);
        recommendations.push('请确认当前选中的是 Solana 钱包');
        return { success: false, issues, details: emptyDetails, recommendations };
      }

      const solLamports = await connection.getBalance(owner);
      const solBalance = (solLamports / 1e9).toString();
      const isNativeIn =
        !tokenInAddress ||
        tokenInAddress === 'native' ||
        tokenInAddress === WSOL_MINT;
      const isNativeOut =
        !tokenOutAddress ||
        tokenOutAddress === 'native' ||
        tokenOutAddress === WSOL_MINT;

      let tokenBalanceFormatted = isNativeIn ? solBalance : '0';
      let tokenDecimals = 9;
      let inputMint = WSOL_MINT;
      let outputMint = isNativeOut ? WSOL_MINT : tokenOutAddress;

      if (!isNativeIn) {
        try {
          inputMint = new PublicKey(tokenInAddress).toBase58();
          const mintInfo = await connection.getParsedAccountInfo(new PublicKey(inputMint));
          const parsed = (mintInfo.value?.data as any)?.parsed;
          tokenDecimals = Number(parsed?.info?.decimals ?? 6);
          const { getAssociatedTokenAddress } = await import('@solana/spl-token');
          const ata = await getAssociatedTokenAddress(new PublicKey(inputMint), owner);
          const tokenBal = await connection.getTokenAccountBalance(ata).catch(() => null);
          tokenBalanceFormatted = tokenBal?.value?.uiAmountString || '0';
        } catch (tokenErr) {
          issues.push(`无法读取 SPL 代币余额: ${tokenErr instanceof Error ? tokenErr.message : '未知错误'}`);
          recommendations.push('请确认代币 mint 地址正确，且钱包已有对应代币账户');
        }
      } else {
        inputMint = WSOL_MINT;
      }

      if (!isNativeOut) {
        try {
          outputMint = new PublicKey(tokenOutAddress).toBase58();
        } catch {
          issues.push(`输出代币地址无效: ${tokenOutAddress}`);
        }
      }

      if (solLamports < 5000) {
        issues.push(`SOL 余额过低，无法支付网络费（当前 ${solBalance} SOL）`);
        recommendations.push('请先向该 Solana 钱包充入少量 SOL 作为手续费');
      }

      const required = parseFloat(amount || '0');
      const available = parseFloat(tokenBalanceFormatted || '0');
      if (!Number.isNaN(required) && !Number.isNaN(available) && available + 1e-12 < required) {
        issues.push(`代币余额不足: 需要 ${amount}，当前 ${tokenBalanceFormatted}`);
        recommendations.push('请减少兑换数量或先充入该代币');
      }

      try {
        const amountRaw = Math.floor(required * Math.pow(10, tokenDecimals));
        if (amountRaw > 0 && inputMint && outputMint) {
          const quoteUrl =
            `https://lite-api.jup.ag/swap/v1/quote?inputMint=${encodeURIComponent(inputMint)}` +
            `&outputMint=${encodeURIComponent(outputMint)}&amount=${amountRaw}&slippageBps=200`;
          const quoteRes = await fetch(quoteUrl, { headers: { Accept: 'application/json' } });
          if (!quoteRes.ok) {
            const body = await quoteRes.text();
            issues.push(`Jupiter 报价失败: ${quoteRes.status} ${body.slice(0, 160)}`);
            recommendations.push('请稍后重试，或更换交易对 / 调整金额');
          } else {
            const quote = await quoteRes.json();
            if (quote.error || !quote.outAmount) {
              issues.push(`Jupiter 未找到可用路由: ${quote.error || '无 outAmount'}`);
              recommendations.push('请检查代币对是否可兑换');
            }
          }
        }
      } catch (quoteErr) {
        issues.push(`Jupiter 报价请求失败: ${quoteErr instanceof Error ? quoteErr.message : '未知错误'}`);
        recommendations.push('请检查网络连接后重试');
      }

      const hasIssues = issues.length > 0;
      return {
        success: !hasIssues,
        issues: hasIssues ? issues : ['未发现明显链上问题，请查看原始错误信息'],
        details: {
          walletBalance: solBalance,
          tokenBalance: tokenBalanceFormatted,
          tokenAllowance: '无需授权（Jupiter）',
          requiredAmount: amount || '0',
          poolLiquidity: 'Jupiter 聚合路由',
          gasPrice: '优先费 auto',
          estimatedGas: '~0.000005 SOL'
        },
        recommendations: hasIssues
          ? recommendations
          : ['请根据失败提示检查滑点、私钥或 Jupiter 服务状态']
      };
    } catch (error) {
      issues.push(`Solana 调试出错: ${error instanceof Error ? error.message : '未知错误'}`);
      recommendations.push('请检查 Solana RPC 连接和钱包地址');
      return { success: false, issues, details: emptyDetails, recommendations };
    }
  }

  /**
   * 生成调试报告
   */
  static generateDebugReport(
    result: DebugResult,
    walletAddress: string,
    tokenInAddress: string,
    _tokenOutAddress: string,
    extras?: { network?: string; txHash?: string; originalError?: string }
  ): string {
    const network = (extras?.network || 'ETHEREUM').toUpperCase();
    const isSolana = network === 'SOLANA';
    const explorerBase: Record<string, string> = {
      ETHEREUM: 'https://etherscan.io',
      BSC: 'https://bscscan.com',
      POLYGON: 'https://polygonscan.com',
      ARBITRUM: 'https://arbiscan.io',
      OPTIMISM: 'https://optimistic.etherscan.io',
      BASE: 'https://basescan.org',
      AVALANCHE: 'https://snowtrace.io',
      BLAST: 'https://blastscan.io'
    };
    const base = explorerBase[network] || 'https://etherscan.io';
    const explorer = isSolana
      ? {
          wallet: `https://solscan.io/account/${walletAddress}`,
          token: tokenInAddress && tokenInAddress !== 'native'
            ? `https://solscan.io/token/${tokenInAddress}`
            : 'https://solscan.io',
          tx: extras?.txHash ? `https://solscan.io/tx/${extras.txHash}` : ''
        }
      : {
          wallet: `${base}/address/${walletAddress}`,
          token: tokenInAddress && tokenInAddress !== 'native'
            ? `${base}/token/${tokenInAddress}`
            : base,
          tx: extras?.txHash ? `${base}/tx/${extras.txHash}` : ''
        };
    const nativeLabel = isSolana ? 'SOL' : (network === 'BSC' ? 'BNB' : network === 'POLYGON' ? 'MATIC' : network === 'AVALANCHE' ? 'AVAX' : 'ETH');
    const nativeNote = isSolana
      ? (tokenInAddress === 'native' || tokenInAddress === 'So11111111111111111111111111111111111111112'
        ? '• 注意: 使用原生 SOL / WSOL 兑换，Jupiter 会自动 wrap/unwrap'
        : '')
      : ((tokenInAddress === 'native' || tokenInAddress === '0x0000000000000000000000000000000000000000')
        ? '• 注意: 使用原生ETH交易，无需WETH余额'
        : '');
    const wethNote = (!isSolana && (tokenInAddress === '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2' || tokenInAddress === '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1'))
      ? '• 注意: 使用WETH交易，需要WETH余额'
      : '';

    let report = `
🔍 交易调试报告
═══════════════════════════════════════

📊 基本信息:
• 网络: ${network}
• 钱包地址: ${walletAddress}
• 代币合约: ${tokenInAddress}
• 调试结果: ${result.success ? '✅ 通过' : '❌ 发现问题'}
${extras?.originalError ? `• 原始错误: ${extras.originalError}` : ''}

💰 余额和授权状态:
• ${nativeLabel}余额: ${result.details.walletBalance} ${nativeLabel}
• 代币余额: ${result.details.tokenBalance}
• 代币授权: ${result.details.tokenAllowance}
• 需要金额: ${result.details.requiredAmount}
• 池子流动性: ${result.details.poolLiquidity}
${nativeNote}
${wethNote}

⛽ ${isSolana ? '网络费' : 'Gas'}信息:
• ${isSolana ? '优先费' : 'Gas价格'}: ${result.details.gasPrice}
• ${isSolana ? '预估网络费' : '预估Gas'}: ${result.details.estimatedGas}

${result.issues.length > 0 ? `
❌ 发现的问题:
${result.issues.map((issue, index) => `${index + 1}. ${issue}`).join('\n')}
` : '✅ 未发现明显问题'}

${result.recommendations.length > 0 ? `
💡 建议解决方案:
${result.recommendations.map((rec, index) => `${index + 1}. ${rec}`).join('\n')}
` : ''}

🔗 相关链接:
• 钱包地址: ${explorer.wallet}
• 代币合约: ${explorer.token}${explorer.tx ? `\n• 交易: ${explorer.tx}` : ''}
    `;
    
    return report;
  }
}
