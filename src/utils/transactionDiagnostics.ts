import { createWeb3Instance } from './web3';
import { DEX_CONFIGS } from './constants';
import { safeToString } from './web3Helpers';

// ERC20 ABI for balance and allowance checks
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
  }
];

// Uniswap V3 Pool ABI for liquidity checks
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

export interface TransactionDiagnostics {
  walletAddress: string;
  tokenIn: {
    address: string;
    symbol: string;
    balance: string;
    allowance: string;
    decimals: number;
  };
  tokenOut: {
    address: string;
    symbol: string;
    decimals: number;
  };
  amount: string;
  routerAddress: string;
  network: string;
  issues: string[];
  recommendations: string[];
}

export class TransactionDiagnostics {
  /**
   * 诊断交易失败原因
   */
  static async diagnoseTransaction(
    walletAddress: string,
    tokenInAddress: string,
    tokenOutAddress: string,
    amount: string,
    network: string = 'ETHEREUM'
  ): Promise<TransactionDiagnostics> {
    const issues: string[] = [];
    const recommendations: string[] = [];
    
    try {
      // 获取网络配置
      const dexConfig = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
      if (!dexConfig || !dexConfig.router) {
        issues.push(`不支持的网络: ${network}`);
        return this.createDiagnostics(walletAddress, tokenInAddress, tokenOutAddress, amount, network, issues, recommendations);
      }
      
      const web3 = createWeb3Instance(network);
      const routerAddress = dexConfig.router;
      
      // 检查代币信息
      const tokenInContract = new web3.eth.Contract(ERC20_ABI, tokenInAddress);
      const tokenOutContract = new web3.eth.Contract(ERC20_ABI, tokenOutAddress);
      
      const [tokenInBalance, tokenInAllowance, tokenInDecimals, tokenOutDecimals] = await Promise.all([
        tokenInContract.methods.balanceOf(walletAddress).call(),
        tokenInContract.methods.allowance(walletAddress, routerAddress).call(),
        tokenInContract.methods.decimals().call(),
        tokenOutContract.methods.decimals().call()
      ]);
      
      const tokenInBalanceStr = safeToString(tokenInBalance);
      const tokenInAllowanceStr = safeToString(tokenInAllowance);
      
      const tokenInBalanceFormatted = web3.utils.fromWei(tokenInBalanceStr, 'ether');
      const tokenInAllowanceFormatted = web3.utils.fromWei(tokenInAllowanceStr, 'ether');
      
      // 检查余额
      if (BigInt(tokenInBalanceStr) < BigInt(web3.utils.toWei(amount, 'ether'))) {
        issues.push(`代币余额不足: 当前 ${tokenInBalanceFormatted}, 需要 ${amount}`);
        recommendations.push('请确保钱包中有足够的代币余额');
      }
      
      // 检查授权
      if (BigInt(tokenInAllowanceStr) < BigInt(web3.utils.toWei(amount, 'ether'))) {
        issues.push(`代币授权不足: 当前 ${tokenInAllowanceFormatted}, 需要 ${amount}`);
        recommendations.push('请先授权代币给Uniswap Router');
      }
      
      // 检查流动性池
      try {
        const poolAddress = await this.getPoolAddress(web3, tokenInAddress, tokenOutAddress, network);
        if (poolAddress && poolAddress !== '0x0000000000000000000000000000000000000000') {
          const poolContract = new web3.eth.Contract(POOL_ABI, poolAddress);
          const liquidity = await poolContract.methods.liquidity().call();
          
          const liquidityStr = safeToString(liquidity);
          if (BigInt(liquidityStr) === BigInt(0)) {
            issues.push('流动性池没有流动性');
            recommendations.push('请选择其他交易对或等待流动性提供者添加流动性');
          }
        } else {
          issues.push('找不到流动性池');
          recommendations.push('请检查代币地址是否正确，或选择其他交易对');
        }
      } catch (error) {
        issues.push('无法检查流动性池状态');
        recommendations.push('请检查网络连接和代币地址');
      }
      
      // 检查Gas费用
      try {
        const gasPrice = await web3.eth.getGasPrice();
        const balance = await web3.eth.getBalance(walletAddress);
        const estimatedGas = 200000; // 估算Gas
        const gasCost = BigInt(gasPrice.toString()) * BigInt(estimatedGas);
        
        if (BigInt(balance.toString()) < gasCost) {
          issues.push(`ETH余额不足以支付Gas费用: 需要 ${web3.utils.fromWei(gasCost.toString(), 'ether')} ETH`);
          recommendations.push('请确保钱包中有足够的ETH支付Gas费用');
        }
      } catch (error) {
        issues.push('无法检查Gas费用');
        recommendations.push('请检查网络连接');
      }
      
      return this.createDiagnostics(
        walletAddress,
        tokenInAddress,
        tokenOutAddress,
        amount,
        network,
        issues,
        recommendations,
        {
          tokenIn: {
            address: tokenInAddress,
            symbol: 'Unknown',
            balance: tokenInBalanceFormatted,
            allowance: tokenInAllowanceFormatted,
            decimals: parseInt(safeToString(tokenInDecimals))
          },
          tokenOut: {
            address: tokenOutAddress,
            symbol: 'Unknown',
            decimals: parseInt(safeToString(tokenOutDecimals))
          },
          routerAddress,
          network
        }
      );
      
    } catch (error) {
      issues.push(`诊断过程中出错: ${error instanceof Error ? error.message : '未知错误'}`);
      recommendations.push('请检查网络连接和代币地址');
      
      return this.createDiagnostics(walletAddress, tokenInAddress, tokenOutAddress, amount, network, issues, recommendations);
    }
  }
  
  /**
   * 获取流动性池地址
   */
  private static async getPoolAddress(web3: any, tokenA: string, tokenB: string, network: string): Promise<string> {
    try {
      const factoryAddress = '0x1F98431c8aD98523631AE4a59f267346ea31F984'; // Uniswap V3 Factory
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
      const fee = 3000; // 0.3% fee
      
      const poolAddress = await factory.methods.getPool(tokenA, tokenB, fee).call();
      return poolAddress;
    } catch (error) {
      console.error('获取池子地址失败:', error);
      return '';
    }
  }
  
  /**
   * 创建诊断结果
   */
  private static createDiagnostics(
    walletAddress: string,
    tokenInAddress: string,
    tokenOutAddress: string,
    amount: string,
    network: string,
    issues: string[],
    recommendations: string[],
    tokenInfo?: any
  ): TransactionDiagnostics {
    return {
      walletAddress,
      tokenIn: tokenInfo?.tokenIn || {
        address: tokenInAddress,
        symbol: 'Unknown',
        balance: '0',
        allowance: '0',
        decimals: 18
      },
      tokenOut: tokenInfo?.tokenOut || {
        address: tokenOutAddress,
        symbol: 'Unknown',
        decimals: 18
      },
      amount,
      routerAddress: DEX_CONFIGS[network as keyof typeof DEX_CONFIGS]?.router || '',
      network,
      issues,
      recommendations
    };
  }
  
  /**
   * 生成诊断报告
   */
  static generateReport(diagnostics: TransactionDiagnostics): string {
    let report = `
🔍 交易失败诊断报告
═══════════════════════════════════════

📊 基本信息:
• 钱包地址: ${diagnostics.walletAddress}
• 网络: ${diagnostics.network}
• 输入代币: ${diagnostics.tokenIn.symbol} (${diagnostics.tokenIn.address})
• 输出代币: ${diagnostics.tokenOut.symbol} (${diagnostics.tokenOut.address})
• 交易金额: ${diagnostics.amount}
• 路由器: ${diagnostics.routerAddress}

💰 代币状态:
• 当前余额: ${diagnostics.tokenIn.balance} ${diagnostics.tokenIn.symbol}
• 当前授权: ${diagnostics.tokenIn.allowance} ${diagnostics.tokenIn.symbol}
• 需要金额: ${diagnostics.amount} ${diagnostics.tokenIn.symbol}

${diagnostics.issues.length > 0 ? `
❌ 发现的问题:
${diagnostics.issues.map((issue, index) => `${index + 1}. ${issue}`).join('\n')}
` : '✅ 未发现明显问题'}

${diagnostics.recommendations.length > 0 ? `
💡 建议解决方案:
${diagnostics.recommendations.map((rec, index) => `${index + 1}. ${rec}`).join('\n')}
` : ''}

🔗 相关链接:
• 钱包地址: https://etherscan.io/address/${diagnostics.walletAddress}
• 代币合约: https://etherscan.io/token/${diagnostics.tokenIn.address}
• 路由器合约: https://etherscan.io/address/${diagnostics.routerAddress}
    `;
    
    return report;
  }
}
