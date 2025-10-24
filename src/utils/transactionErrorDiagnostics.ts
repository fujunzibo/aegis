// 交易错误诊断工具
import { createWeb3Instance } from './web3';
import { DEX_CONFIGS } from './constants';
import { safeToString } from './web3Helpers';

export interface TransactionErrorDiagnosis {
  errorType: 'INSUFFICIENT_APPROVAL' | 'INSUFFICIENT_LIQUIDITY' | 'SLIPPAGE_TOO_HIGH' | 'INSUFFICIENT_BALANCE' | 'INVALID_TOKEN' | 'UNKNOWN';
  message: string;
  suggestions: string[];
  isFixable: boolean;
}

export class TransactionErrorDiagnostics {
  /**
   * 诊断交易失败原因
   */
  static async diagnoseTransactionError(
    transactionHash: string,
    network: string = 'ETHEREUM',
    tokenInAddress?: string,
    tokenOutAddress?: string,
    amount?: string,
    walletAddress?: string
  ): Promise<TransactionErrorDiagnosis> {
    try {
      console.log(`🔍 诊断交易失败原因: ${transactionHash}`);
      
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
        input: tx.input
      });
      
      console.log('交易收据:', {
        status: receipt.status,
        gasUsed: receipt.gasUsed,
        logs: receipt.logs.length
      });
      
      // 分析失败原因
      if (receipt.status === 0n) {
        // 交易被回滚，分析可能的原因
        
        // 1. 检查是否是代币授权问题
        if (tokenInAddress && walletAddress && amount) {
          const approvalIssue = await this.checkApprovalIssue(
            tokenInAddress,
            walletAddress,
            amount,
            network
          );
          if (approvalIssue) {
            return {
              errorType: 'INSUFFICIENT_APPROVAL',
              message: '代币授权不足',
              suggestions: [
                '1. 检查代币授权状态',
                '2. 增加授权金额',
                '3. 重新进行代币授权',
                '4. 确保授权给正确的Router合约地址'
              ],
              isFixable: true
            };
          }
        }
        
        // 2. 检查余额是否足够
        if (tokenInAddress && walletAddress && amount) {
          const balanceIssue = await this.checkBalanceIssue(
            tokenInAddress,
            walletAddress,
            amount,
            network
          );
          if (balanceIssue) {
            return {
              errorType: 'INSUFFICIENT_BALANCE',
              message: '代币余额不足',
              suggestions: [
                '1. 检查代币余额',
                '2. 确保有足够的代币进行交易',
                '3. 考虑减少交易金额'
              ],
              isFixable: true
            };
          }
        }
        
        // 3. 检查流动性
        if (tokenInAddress && tokenOutAddress) {
          const liquidityIssue = await this.checkLiquidityIssue(
            tokenInAddress,
            tokenOutAddress,
            network
          );
          if (liquidityIssue) {
            return {
              errorType: 'INSUFFICIENT_LIQUIDITY',
              message: '流动性不足',
              suggestions: [
                '1. 检查交易对的流动性',
                '2. 尝试更小的交易金额',
                '3. 选择流动性更好的交易对',
                '4. 等待流动性增加'
              ],
              isFixable: false
            };
          }
        }
        
        // 4. 检查滑点设置
        return {
          errorType: 'SLIPPAGE_TOO_HIGH',
          message: '滑点过大或交易参数错误',
          suggestions: [
            '1. 增加滑点容忍度',
            '2. 检查交易参数是否正确',
            '3. 确保代币地址正确',
            '4. 检查网络拥堵情况',
            '5. 尝试稍后重试'
          ],
          isFixable: true
        };
      }
      
      return {
        errorType: 'UNKNOWN',
        message: '未知错误',
        suggestions: [
          '1. 检查网络连接',
          '2. 检查钱包状态',
          '3. 查看区块链浏览器获取更多信息',
          '4. 联系技术支持'
        ],
        isFixable: false
      };
      
    } catch (error) {
      console.error('诊断交易错误失败:', error);
      return {
        errorType: 'UNKNOWN',
        message: '诊断失败',
        suggestions: [
          '1. 检查网络连接',
          '2. 重试诊断',
          '3. 查看控制台错误信息'
        ],
        isFixable: false
      };
    }
  }
  
  /**
   * 检查代币授权问题
   */
  private static async checkApprovalIssue(
    tokenAddress: string,
    walletAddress: string,
    amount: string,
    network: string
  ): Promise<boolean> {
    try {
      const web3 = createWeb3Instance(network);
      const dexConfig = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
      
      if (!dexConfig?.router) return false;
      
      const tokenContract = new web3.eth.Contract([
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
      
      const allowance = await tokenContract.methods.allowance(walletAddress, dexConfig.router).call();
      const requiredAmount = BigInt(amount);
      const allowanceStr = safeToString(allowance);
      const currentAllowance = BigInt(allowanceStr);
      
      console.log(`授权检查: 需要=${requiredAmount}, 当前=${currentAllowance}`);
      
      return currentAllowance < requiredAmount;
    } catch (error) {
      console.error('检查授权失败:', error);
      return false;
    }
  }
  
  /**
   * 检查余额问题
   */
  private static async checkBalanceIssue(
    tokenAddress: string,
    walletAddress: string,
    amount: string,
    network: string
  ): Promise<boolean> {
    try {
      const web3 = createWeb3Instance(network);
      const tokenContract = new web3.eth.Contract([
        {
          "constant": true,
          "inputs": [{"name": "_owner", "type": "address"}],
          "name": "balanceOf",
          "outputs": [{"name": "balance", "type": "uint256"}],
          "type": "function"
        }
      ], tokenAddress);
      
      const balance = await tokenContract.methods.balanceOf(walletAddress).call();
      const requiredAmount = BigInt(amount);
      const balanceStr = safeToString(balance);
      const currentBalance = BigInt(balanceStr);
      
      console.log(`余额检查: 需要=${requiredAmount}, 当前=${currentBalance}`);
      
      return currentBalance < requiredAmount;
    } catch (error) {
      console.error('检查余额失败:', error);
      return false;
    }
  }
  
  /**
   * 检查流动性问题
   */
  private static async checkLiquidityIssue(
    tokenInAddress: string,
    tokenOutAddress: string,
    network: string
  ): Promise<boolean> {
    try {
      // 这里可以添加流动性检查逻辑
      // 目前返回false，表示不是流动性问题
      return false;
    } catch (error) {
      console.error('检查流动性失败:', error);
      return false;
    }
  }
}

