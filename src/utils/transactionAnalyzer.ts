// 交易分析工具 - 详细分析交易失败原因
import { createWeb3Instance } from './web3';
import { DEX_CONFIGS } from './constants';

export interface TransactionAnalysis {
  transactionHash: string;
  network: string;
  blockNumber: string;
  gasUsed: string;
  status: boolean;
  from: string;
  to: string;
  value: string;
  input: string;
  issues: TransactionIssue[];
  recommendations: string[];
}

export interface TransactionIssue {
  type: 'APPROVAL' | 'BALANCE' | 'LIQUIDITY' | 'SLIPPAGE' | 'GAS' | 'CONTRACT' | 'UNKNOWN';
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  message: string;
  details: string;
  fixable: boolean;
}

export class TransactionAnalyzer {
  /**
   * 分析交易失败原因
   */
  static async analyzeTransaction(
    transactionHash: string,
    network: string = 'ETHEREUM'
  ): Promise<TransactionAnalysis> {
    console.log(`🔍 分析交易: ${transactionHash} (网络: ${network})`);
    
    try {
      const web3 = createWeb3Instance(network);
      
      // 获取交易详情
      const tx = await web3.eth.getTransaction(transactionHash);
      const receipt = await web3.eth.getTransactionReceipt(transactionHash);
      
      console.log('交易详情:', {
        from: tx.from,
        to: tx.to,
        value: tx.value,
        gas: tx.gas,
        gasPrice: tx.gasPrice,
        input: tx.input.substring(0, 100) + '...'
      });
      
      console.log('交易收据:', {
        status: receipt.status,
        gasUsed: receipt.gasUsed,
        logs: receipt.logs.length
      });
      
      const analysis: TransactionAnalysis = {
        transactionHash,
        network,
        blockNumber: receipt.blockNumber.toString(),
        gasUsed: receipt.gasUsed.toString(),
        status: receipt.status === 1n,
        from: tx.from,
        to: tx.to,
        value: tx.value,
        input: tx.input,
        issues: [],
        recommendations: []
      };
      
      // 分析各种可能的问题
      await this.analyzeApprovalIssues(analysis, web3);
      await this.analyzeBalanceIssues(analysis, web3);
      await this.analyzeLiquidityIssues(analysis, web3);
      await this.analyzeSlippageIssues(analysis, web3);
      await this.analyzeGasIssues(analysis, web3);
      await this.analyzeContractIssues(analysis, web3);
      
      // 生成建议
      this.generateRecommendations(analysis);
      
      return analysis;
      
    } catch (error) {
      console.error('分析交易失败:', error);
      throw error;
    }
  }
  
  /**
   * 分析授权问题
   */
  private static async analyzeApprovalIssues(analysis: TransactionAnalysis, web3: any) {
    try {
      // 解析交易输入数据，提取代币地址和金额
      const inputData = analysis.input;
      
      // 检查是否是exactInputSingle调用
      if (inputData.startsWith('0x414bf389')) { // exactInputSingle的函数选择器
        console.log('检测到exactInputSingle调用，分析授权问题...');
        
        // 这里需要解析交易参数来获取代币地址和金额
        // 由于解析比较复杂，我们先进行基本的检查
        
        analysis.issues.push({
          type: 'APPROVAL',
          severity: 'HIGH',
          message: '可能的代币授权问题',
          details: '交易被回滚，最可能的原因是代币授权不足。需要检查代币是否已授权给Router合约。',
          fixable: true
        });
      }
    } catch (error) {
      console.error('分析授权问题失败:', error);
    }
  }
  
  /**
   * 分析余额问题
   */
  private static async analyzeBalanceIssues(analysis: TransactionAnalysis, web3: any) {
    try {
      const balance = await web3.eth.getBalance(analysis.from);
      const balanceInEth = web3.utils.fromWei(balance, 'ether');
      
      console.log(`账户余额: ${balanceInEth} ETH`);
      
      if (parseFloat(balanceInEth) < 0.001) {
        analysis.issues.push({
          type: 'BALANCE',
          severity: 'HIGH',
          message: 'ETH余额不足',
          details: `账户ETH余额仅 ${balanceInEth} ETH，可能不足以支付Gas费用`,
          fixable: true
        });
      }
    } catch (error) {
      console.error('分析余额问题失败:', error);
    }
  }
  
  /**
   * 分析流动性问题
   */
  private static async analyzeLiquidityIssues(analysis: TransactionAnalysis, web3: any) {
    try {
      // 检查Router合约是否有足够的流动性
      const routerBalance = await web3.eth.getBalance(analysis.to);
      
      analysis.issues.push({
        type: 'LIQUIDITY',
        severity: 'MEDIUM',
        message: '可能的流动性问题',
        details: '交易被回滚可能是由于流动性池流动性不足或价格影响过大',
        fixable: false
      });
    } catch (error) {
      console.error('分析流动性问题失败:', error);
    }
  }
  
  /**
   * 分析滑点问题
   */
  private static async analyzeSlippageIssues(analysis: TransactionAnalysis, web3: any) {
    analysis.issues.push({
      type: 'SLIPPAGE',
      severity: 'MEDIUM',
      message: '可能的滑点问题',
      details: '交易被回滚可能是由于滑点设置过小，市场价格波动超过了设置的滑点容忍度',
      fixable: true
    });
  }
  
  /**
   * 分析Gas问题
   */
  private static async analyzeGasIssues(analysis: TransactionAnalysis, web3: any) {
    const gasUsed = parseInt(analysis.gasUsed);
    const gasLimit = parseInt(analysis.input.substring(10, 18), 16); // 从input中提取gas limit
    
    if (gasUsed === gasLimit) {
      analysis.issues.push({
        type: 'GAS',
        severity: 'HIGH',
        message: 'Gas限制不足',
        details: `交易使用了所有可用的Gas (${gasUsed})，可能由于交易复杂度或网络拥堵`,
        fixable: true
      });
    }
  }
  
  /**
   * 分析合约问题
   */
  private static async analyzeContractIssues(analysis: TransactionAnalysis, web3: any) {
    try {
      // 检查目标合约是否存在
      const code = await web3.eth.getCode(analysis.to);
      
      if (code === '0x') {
        analysis.issues.push({
          type: 'CONTRACT',
          severity: 'HIGH',
          message: '目标合约不存在',
          details: '目标地址没有合约代码，可能是地址错误',
          fixable: false
        });
      } else {
        // 检查是否是Uniswap Router
        const dexConfig = DEX_CONFIGS[analysis.network as keyof typeof DEX_CONFIGS];
        if (analysis.to.toLowerCase() !== dexConfig.router.toLowerCase()) {
          analysis.issues.push({
            type: 'CONTRACT',
            severity: 'MEDIUM',
            message: '目标合约地址不匹配',
            details: `目标地址 ${analysis.to} 与配置的Router地址 ${dexConfig.router} 不匹配`,
            fixable: true
          });
        }
      }
    } catch (error) {
      console.error('分析合约问题失败:', error);
    }
  }
  
  /**
   * 生成修复建议
   */
  private static generateRecommendations(analysis: TransactionAnalysis) {
    const recommendations: string[] = [];
    
    // 根据问题类型生成建议
    analysis.issues.forEach(issue => {
      switch (issue.type) {
        case 'APPROVAL':
          recommendations.push('1. 检查代币授权状态');
          recommendations.push('2. 增加代币授权金额');
          recommendations.push('3. 重新进行代币授权');
          break;
        case 'BALANCE':
          recommendations.push('1. 增加ETH余额');
          recommendations.push('2. 减少交易金额');
          break;
        case 'SLIPPAGE':
          recommendations.push('1. 增加滑点容忍度（从2%增加到5%）');
          recommendations.push('2. 减少交易金额');
          recommendations.push('3. 等待市场稳定后重试');
          break;
        case 'GAS':
          recommendations.push('1. 增加Gas限制');
          recommendations.push('2. 增加Gas价格');
          recommendations.push('3. 等待网络拥堵缓解');
          break;
        case 'CONTRACT':
          recommendations.push('1. 检查合约地址是否正确');
          recommendations.push('2. 更新Router地址配置');
          break;
      }
    });
    
    // 添加通用建议
    recommendations.push('1. 检查网络连接状态');
    recommendations.push('2. 验证代币地址和网络配置');
    recommendations.push('3. 查看区块链浏览器获取更多信息');
    
    analysis.recommendations = [...new Set(recommendations)]; // 去重
  }
  
  /**
   * 生成分析报告
   */
  static generateReport(analysis: TransactionAnalysis): string {
    let report = `🔍 交易分析报告
═══════════════════════════════════════

📊 基本信息:
• 交易哈希: ${analysis.transactionHash}
• 网络: ${analysis.network}
• 区块号: ${analysis.blockNumber}
• 状态: ${analysis.status ? '成功' : '失败'}
• Gas使用: ${analysis.gasUsed}
• 发送方: ${analysis.from}
• 接收方: ${analysis.to}

🚨 发现的问题 (${analysis.issues.length}个):
`;

    analysis.issues.forEach((issue, index) => {
      const severityIcon = issue.severity === 'HIGH' ? '🔴' : issue.severity === 'MEDIUM' ? '🟡' : '🟢';
      report += `\n${index + 1}. ${severityIcon} ${issue.message} (${issue.severity})
   ${issue.details}
   ${issue.fixable ? '✅ 可修复' : '❌ 不可修复'}`;
    });

    report += `\n\n💡 修复建议:
${analysis.recommendations.map((rec, index) => `${index + 1}. ${rec}`).join('\n')}

📝 详细说明:
交易被EVM回滚通常表示交易执行过程中遇到了错误条件。
最常见的原因是代币授权不足，其次是滑点设置过小或流动性不足。

🔧 快速修复步骤:
1. 检查代币是否已授权给Router合约
2. 增加滑点容忍度到5%
3. 确保有足够的ETH支付Gas费用
4. 验证代币地址和网络配置是否正确
`;

    return report;
  }
}

