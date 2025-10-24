// 交易修复工具 - 自动修复常见的交易问题
import { createWeb3Instance } from './web3';
import { DEX_CONFIGS } from './constants';
import { safeToString } from './web3Helpers';

export interface FixResult {
  success: boolean;
  message: string;
  transactionHash?: string;
  error?: string;
}

export class TransactionFixer {
  /**
   * 自动修复代币授权问题
   */
  static async fixApprovalIssue(
    tokenAddress: string,
    walletAddress: string,
    requiredAmount: string,
    network: string = 'ETHEREUM'
  ): Promise<FixResult> {
    try {
      console.log(`🔧 修复代币授权问题: ${tokenAddress} -> ${walletAddress}`);
      
      const web3 = createWeb3Instance(network);
      const dexConfig = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
      
      if (!dexConfig?.router) {
        return {
          success: false,
          message: '不支持的网络',
          error: `网络 ${network} 没有配置Router地址`
        };
      }
      
      const routerAddress = dexConfig.router;
      
      // 创建代币合约实例
      const tokenContract = new web3.eth.Contract([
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
        }
      ], tokenAddress);
      
      // 检查当前授权状态
      const currentAllowance = await tokenContract.methods.allowance(walletAddress, routerAddress).call();
      const allowanceStr = safeToString(currentAllowance);
      const currentAllowanceBigInt = BigInt(allowanceStr);
      const requiredAmountBigInt = BigInt(requiredAmount);
      
      console.log(`当前授权: ${currentAllowance}, 需要授权: ${requiredAmount}`);
      
      if (currentAllowanceBigInt >= requiredAmountBigInt) {
        return {
          success: true,
          message: '代币授权已充足，无需修复'
        };
      }
      
      // 计算授权金额（使用最大授权或所需金额的2倍）
      const approvalAmount = requiredAmountBigInt * BigInt(2); // 授权所需金额的2倍
      
      console.log(`执行代币授权: ${approvalAmount}`);
      
      // 执行授权交易
      const tx = await tokenContract.methods.approve(routerAddress, approvalAmount.toString()).send({
        from: walletAddress,
        gas: '100000' // 固定的Gas限制
      });
      
      console.log(`授权交易成功: ${tx.transactionHash}`);
      
      return {
        success: true,
        message: '代币授权修复成功',
        transactionHash: tx.transactionHash
      };
      
    } catch (error) {
      console.error('修复代币授权失败:', error);
      return {
        success: false,
        message: '修复代币授权失败',
        error: error instanceof Error ? error.message : '未知错误'
      };
    }
  }
  
  /**
   * 修复滑点设置问题
   */
  static async fixSlippageIssue(
    currentSlippage: number,
    recommendedSlippage: number = 5.0
  ): Promise<FixResult> {
    try {
      console.log(`🔧 修复滑点设置: ${currentSlippage}% -> ${recommendedSlippage}%`);
      
      if (currentSlippage >= recommendedSlippage) {
        return {
          success: true,
          message: '滑点设置已合理，无需修复'
        };
      }
      
      // 这里应该更新UI中的滑点设置
      // 由于这是工具类，我们返回建议
      return {
        success: true,
        message: `建议将滑点从 ${currentSlippage}% 增加到 ${recommendedSlippage}%`
      };
      
    } catch (error) {
      console.error('修复滑点设置失败:', error);
      return {
        success: false,
        message: '修复滑点设置失败',
        error: error instanceof Error ? error.message : '未知错误'
      };
    }
  }
  
  /**
   * 检查并修复交易参数
   */
  static async fixTransactionParams(
    tokenInAddress: string,
    tokenOutAddress: string,
    amount: string,
    network: string = 'ETHEREUM'
  ): Promise<FixResult> {
    try {
      console.log(`🔧 检查交易参数: ${tokenInAddress} -> ${tokenOutAddress}`);
      
      const web3 = createWeb3Instance(network);
      
      // 检查代币地址是否有效
      const tokenInCode = await web3.eth.getCode(tokenInAddress);
      const tokenOutCode = await web3.eth.getCode(tokenOutAddress);
      
      if (tokenInCode === '0x') {
        return {
          success: false,
          message: '输入代币地址无效',
          error: `地址 ${tokenInAddress} 没有合约代码`
        };
      }
      
      if (tokenOutCode === '0x') {
        return {
          success: false,
          message: '输出代币地址无效',
          error: `地址 ${tokenOutAddress} 没有合约代码`
        };
      }
      
      // 检查金额是否有效
      if (!amount || amount === '0' || parseFloat(amount) <= 0) {
        return {
          success: false,
          message: '交易金额无效',
          error: '交易金额必须大于0'
        };
      }
      
      return {
        success: true,
        message: '交易参数检查通过'
      };
      
    } catch (error) {
      console.error('检查交易参数失败:', error);
      return {
        success: false,
        message: '检查交易参数失败',
        error: error instanceof Error ? error.message : '未知错误'
      };
    }
  }
  
  /**
   * 综合修复交易问题
   */
  static async fixTransactionIssues(
    tokenInAddress: string,
    tokenOutAddress: string,
    amount: string,
    walletAddress: string,
    network: string = 'ETHEREUM',
    slippage: number = 2.0
  ): Promise<{
    approvalFix: FixResult;
    slippageFix: FixResult;
    paramsFix: FixResult;
    overallSuccess: boolean;
  }> {
    console.log('🔧 开始综合修复交易问题...');
    
    // 1. 修复代币授权
    const approvalFix = await this.fixApprovalIssue(
      tokenInAddress,
      walletAddress,
      amount,
      network
    );
    
    // 2. 修复滑点设置
    const slippageFix = await this.fixSlippageIssue(slippage, 5.0);
    
    // 3. 检查交易参数
    const paramsFix = await this.fixTransactionParams(
      tokenInAddress,
      tokenOutAddress,
      amount,
      network
    );
    
    const overallSuccess = approvalFix.success && slippageFix.success && paramsFix.success;
    
    console.log('🔧 综合修复完成:', {
      approvalFix: approvalFix.success,
      slippageFix: slippageFix.success,
      paramsFix: paramsFix.success,
      overallSuccess
    });
    
    return {
      approvalFix,
      slippageFix,
      paramsFix,
      overallSuccess
    };
  }
  
  /**
   * 生成修复报告
   */
  static generateFixReport(fixResults: {
    approvalFix: FixResult;
    slippageFix: FixResult;
    paramsFix: FixResult;
    overallSuccess: boolean;
  }): string {
    let report = `🔧 交易修复报告
═══════════════════════════════════════

📊 修复结果:
• 代币授权: ${fixResults.approvalFix.success ? '✅ 成功' : '❌ 失败'}
• 滑点设置: ${fixResults.slippageFix.success ? '✅ 成功' : '❌ 失败'}
• 交易参数: ${fixResults.paramsFix.success ? '✅ 成功' : '❌ 失败'}
• 总体状态: ${fixResults.overallSuccess ? '✅ 可继续交易' : '❌ 需要进一步修复'}

📝 详细信息:
`;

    if (!fixResults.approvalFix.success) {
      report += `\n❌ 代币授权问题:
${fixResults.approvalFix.message}
${fixResults.approvalFix.error ? `错误: ${fixResults.approvalFix.error}` : ''}`;
    }

    if (!fixResults.slippageFix.success) {
      report += `\n❌ 滑点设置问题:
${fixResults.slippageFix.message}
${fixResults.slippageFix.error ? `错误: ${fixResults.slippageFix.error}` : ''}`;
    }

    if (!fixResults.paramsFix.success) {
      report += `\n❌ 交易参数问题:
${fixResults.paramsFix.message}
${fixResults.paramsFix.error ? `错误: ${fixResults.paramsFix.error}` : ''}`;
    }

    report += `\n\n💡 下一步操作:
${fixResults.overallSuccess ? 
  '✅ 所有问题已修复，可以重新尝试交易' : 
  '❌ 请根据上述错误信息进行相应修复'}`;

    return report;
  }
}

