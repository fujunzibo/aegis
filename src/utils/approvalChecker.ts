import { createWeb3Instance } from './web3';
import { DEX_CONFIGS } from './constants';
import { safeToString } from './web3Helpers';

// ERC20 ABI for allowance check
const ERC20_ABI = [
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
    "inputs": [{"name": "_owner", "type": "address"}],
    "name": "balanceOf",
    "outputs": [{"name": "balance", "type": "uint256"}],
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

export interface ApprovalStatus {
  tokenAddress: string;
  tokenSymbol: string;
  walletAddress: string;
  routerAddress: string;
  currentAllowance: string;
  currentBalance: string;
  requiredAmount: string;
  isApproved: boolean;
  network: string;
  decimals: number;
}

export class ApprovalChecker {
  /**
   * 检查代币授权状态
   * @param tokenAddress 代币合约地址
   * @param walletAddress 钱包地址
   * @param requiredAmount 需要的授权金额
   * @param network 网络名称
   * @returns 授权状态信息
   */
  static async checkApproval(
    tokenAddress: string,
    walletAddress: string,
    requiredAmount: string,
    network: string = 'ETHEREUM'
  ): Promise<ApprovalStatus> {
    try {
      console.log(`检查授权状态: ${tokenAddress} -> ${walletAddress} (网络: ${network})`);
      
      // 获取网络配置
      const dexConfig = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
      if (!dexConfig || !dexConfig.router) {
        throw new Error(`不支持的网络: ${network}`);
      }
      
      const routerAddress = dexConfig.router;
      
      // 创建Web3实例
      const web3 = createWeb3Instance(network);
      
      // 创建代币合约实例
      const tokenContract = new web3.eth.Contract(ERC20_ABI, tokenAddress);
      
      // 获取代币信息
      const [symbol, decimals, balance, allowance] = await Promise.all([
        tokenContract.methods.symbol().call(),
        tokenContract.methods.decimals().call(),
        tokenContract.methods.balanceOf(walletAddress).call(),
        tokenContract.methods.allowance(walletAddress, routerAddress).call()
      ]);
      
      const balanceStr = safeToString(balance);
      const allowanceStr = safeToString(allowance);
      
      const currentBalance = web3.utils.fromWei(balanceStr, 'ether');
      const currentAllowance = web3.utils.fromWei(allowanceStr, 'ether');
      const requiredAmountFormatted = web3.utils.fromWei(requiredAmount, 'ether');
      
      const isApproved = BigInt(allowanceStr) >= BigInt(requiredAmount);
      
      const status: ApprovalStatus = {
        tokenAddress,
        tokenSymbol: safeToString(symbol),
        walletAddress,
        routerAddress,
        currentAllowance: currentAllowance,
        currentBalance: currentBalance,
        requiredAmount: requiredAmountFormatted,
        isApproved,
        network,
        decimals: parseInt(safeToString(decimals))
      };
      
      console.log('授权状态检查结果:', status);
      return status;
      
    } catch (error) {
      console.error('检查授权状态失败:', error);
      throw new Error(`检查授权状态失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }
  
  /**
   * 获取授权检查的区块链浏览器链接
   * @param tokenAddress 代币合约地址
   * @param walletAddress 钱包地址
   * @param network 网络名称
   * @returns 区块链浏览器链接
   */
  static getExplorerLinks(
    tokenAddress: string,
    walletAddress: string,
    network: string = 'ETHEREUM'
  ): { tokenLink: string; walletLink: string; allowanceQuery: string } {
    const explorers = {
      ETHEREUM: 'https://etherscan.io',
      POLYGON: 'https://polygonscan.com',
      ARBITRUM: 'https://arbiscan.io',
      OPTIMISM: 'https://optimistic.etherscan.io',
      BSC: 'https://bscscan.com',
      AVALANCHE: 'https://snowtrace.io',
      BASE: 'https://basescan.org',
      BLAST: 'https://blastscan.io',
      MANTA: 'https://manta.blockscout.com',
      ALIENX: 'https://explorer.alienx.chain'
    };
    
    const explorer = explorers[network as keyof typeof explorers] || explorers.ETHEREUM;
    
    return {
      tokenLink: `${explorer}/token/${tokenAddress}`,
      walletLink: `${explorer}/address/${walletAddress}`,
      allowanceQuery: `${explorer}/token/${tokenAddress}?a=${walletAddress}#readContract`
    };
  }
  
  /**
   * 生成授权检查报告
   * @param status 授权状态
   * @returns 格式化的报告
   */
  static generateReport(status: ApprovalStatus): string {
    const links = this.getExplorerLinks(status.tokenAddress, status.walletAddress, status.network);
    
    let report = `
🔍 代币授权检查报告
═══════════════════════════════════════

📊 基本信息:
• 代币: ${status.tokenSymbol} (${status.tokenAddress})
• 钱包: ${status.walletAddress}
• 路由器: ${status.routerAddress}
• 网络: ${status.network}

💰 余额和授权:
• 当前余额: ${status.currentBalance} ${status.tokenSymbol}
• 当前授权: ${status.currentAllowance} ${status.tokenSymbol}
• 需要授权: ${status.requiredAmount} ${status.tokenSymbol}

${status.isApproved ? '✅ 授权充足' : '❌ 授权不足'}

🔗 区块链浏览器链接:
• 代币合约: ${links.tokenLink}
• 钱包地址: ${links.walletLink}
• 授权查询: ${links.allowanceQuery}

${!status.isApproved ? `
⚠️  解决方案:
1. 访问代币合约页面: ${links.tokenLink}
2. 点击 "Contract" 标签
3. 点击 "Read Contract" 按钮
4. 找到 "allowance" 函数
5. 输入参数:
   - _owner: ${status.walletAddress}
   - _spender: ${status.routerAddress}
6. 如果返回 0，需要先进行授权
7. 点击 "Write Contract" 按钮
8. 连接钱包并调用 "approve" 函数
9. 输入参数:
   - _spender: ${status.routerAddress}
   - _value: ${status.requiredAmount} (或更大的值)
` : ''}
    `;
    
    return report;
  }

}
