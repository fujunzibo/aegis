// Gas价格优化器 - 解决Gas价格过低和估算失败问题
import { createWeb3Instance } from './web3';

export interface GasEstimate {
  gasPrice: string;
  gasLimit: string;
  maxFeePerGas?: string;
  maxPriorityFeePerGas?: string;
  gasPriceGwei: number;
  totalCost: string;
  networkCongestion: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface GasOptimizationResult {
  success: boolean;
  gasEstimate?: GasEstimate;
  error?: string;
  recommendations: string[];
}

export class GasOptimizer {
  private static readonly MIN_GAS_PRICE_GWEI = 1.0; // 最小Gas价格 1 Gwei
  private static readonly MAX_GAS_PRICE_GWEI = 100.0; // 最大Gas价格 100 Gwei
  private static readonly DEFAULT_GAS_LIMIT = 300000; // 默认Gas限制
  private static readonly GAS_LIMIT_MULTIPLIER = 1.2; // Gas限制乘数

  /**
   * 获取优化的Gas价格
   */
  static async getOptimizedGasPrice(network: string = 'ETHEREUM'): Promise<GasOptimizationResult> {
    try {
      console.log(`🔧 优化Gas价格 (网络: ${network})`);
      
      // createWeb3Instance 期望使用小写的网络ID，这里统一转换
      const networkKey = network.toLowerCase();
      const web3 = createWeb3Instance(networkKey);
      
      // 获取当前Gas价格
      const currentGasPrice = await web3.eth.getGasPrice();
      const currentGasPriceGwei = parseFloat(web3.utils.fromWei(currentGasPrice, 'gwei'));
      
      console.log(`当前Gas价格: ${currentGasPriceGwei} Gwei`);
      
      // 检查Gas价格是否过低
      if (currentGasPriceGwei < this.MIN_GAS_PRICE_GWEI) {
        console.log(`⚠️ Gas价格过低 (${currentGasPriceGwei} Gwei < ${this.MIN_GAS_PRICE_GWEI} Gwei)`);
        
        // 使用推荐的Gas价格
        const recommendedGasPriceGwei = Math.max(this.MIN_GAS_PRICE_GWEI, currentGasPriceGwei * 10);
        const recommendedGasPrice = web3.utils.toWei(recommendedGasPriceGwei.toString(), 'gwei');
        
        console.log(`推荐Gas价格: ${recommendedGasPriceGwei} Gwei`);
        
        return {
          success: true,
          gasEstimate: {
            gasPrice: recommendedGasPrice,
            gasLimit: this.DEFAULT_GAS_LIMIT.toString(),
            gasPriceGwei: recommendedGasPriceGwei,
            totalCost: web3.utils.fromWei(
              (BigInt(recommendedGasPrice) * BigInt(this.DEFAULT_GAS_LIMIT)).toString(),
              'ether'
            ),
            networkCongestion: this.getNetworkCongestion(recommendedGasPriceGwei)
          },
          recommendations: [
            `Gas价格从 ${currentGasPriceGwei.toFixed(2)} Gwei 调整到 ${recommendedGasPriceGwei.toFixed(2)} Gwei`,
            '这应该能解决交易被回滚的问题',
            '如果仍然失败，可以进一步增加Gas价格'
          ]
        };
      }
      
      // Gas价格正常，返回当前价格
      return {
        success: true,
        gasEstimate: {
          gasPrice: currentGasPrice.toString(),
          gasLimit: this.DEFAULT_GAS_LIMIT.toString(),
          gasPriceGwei: currentGasPriceGwei,
          totalCost: web3.utils.fromWei(
            (BigInt(currentGasPrice) * BigInt(this.DEFAULT_GAS_LIMIT)).toString(),
            'ether'
          ),
          networkCongestion: this.getNetworkCongestion(currentGasPriceGwei)
        },
        recommendations: [
          'Gas价格正常，无需调整',
          '如果交易仍然失败，请检查其他参数'
        ]
      };
      
    } catch (error) {
      console.error('Gas价格优化失败:', error);
      
      // 返回默认的Gas价格（同样使用小写网络ID）
      const networkKey = network.toLowerCase();
      const web3 = createWeb3Instance(networkKey);
      const defaultGasPrice = web3.utils.toWei('1.1', 'gwei'); // 1.1 Gwei
      
      return {
        success: false,
        error: error instanceof Error ? error.message : '未知错误',
        gasEstimate: {
          gasPrice: defaultGasPrice,
          gasLimit: this.DEFAULT_GAS_LIMIT.toString(),
          gasPriceGwei: 1.1,
          totalCost: web3.utils.fromWei(
            (BigInt(defaultGasPrice) * BigInt(this.DEFAULT_GAS_LIMIT)).toString(),
            'ether'
          ),
          networkCongestion: 'MEDIUM'
        },
        recommendations: [
          '使用默认Gas价格 1.1 Gwei',
          '如果仍然失败，请手动调整Gas价格',
          '检查网络连接状态'
        ]
      };
    }
  }

  /**
   * 估算交易Gas限制
   */
  static async estimateGasLimit(
    transactionData: any,
    network: string = 'ETHEREUM'
  ): Promise<GasOptimizationResult> {
    try {
      console.log('🔧 估算Gas限制...');
      
      // createWeb3Instance 期望使用小写的网络ID
      const networkKey = network.toLowerCase();
      const web3 = createWeb3Instance(networkKey);
      
      // 根据交易类型估算Gas限制
      let estimatedGasLimit: number;
      
      if (transactionData.tokenIn === 'native' && transactionData.tokenOut === 'native') {
        // 原生代币到原生代币
        estimatedGasLimit = 21000;
      } else if (transactionData.tokenIn === 'native' || transactionData.tokenOut === 'native') {
        // 涉及原生代币的交易
        estimatedGasLimit = 250000;
      } else {
        // 代币到代币的交易
        estimatedGasLimit = 300000;
      }
      
      // 应用乘数增加Gas限制
      const finalGasLimit = Math.floor(estimatedGasLimit * this.GAS_LIMIT_MULTIPLIER);
      
      console.log(`估算Gas限制: ${finalGasLimit}`);
      
      return {
        success: true,
        gasEstimate: {
          gasPrice: web3.utils.toWei('1.1', 'gwei'),
          gasLimit: finalGasLimit.toString(),
          gasPriceGwei: 1.1,
          totalCost: web3.utils.fromWei(
            (BigInt(web3.utils.toWei('1.1', 'gwei')) * BigInt(finalGasLimit)).toString(),
            'ether'
          ),
          networkCongestion: 'MEDIUM'
        },
        recommendations: [
          `Gas限制设置为 ${finalGasLimit}`,
          '这应该能解决Gas估算失败的问题',
          '如果仍然失败，可以进一步增加Gas限制'
        ]
      };
      
    } catch (error) {
      console.error('Gas限制估算失败:', error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : '未知错误',
        recommendations: [
          '使用默认Gas限制 300000',
          '检查交易参数是否正确',
          '确保网络连接正常'
        ]
      };
    }
  }

  /**
   * 获取网络拥堵状态
   */
  private static getNetworkCongestion(gasPriceGwei: number): 'LOW' | 'MEDIUM' | 'HIGH' {
    if (gasPriceGwei < 5) return 'LOW';
    if (gasPriceGwei < 20) return 'MEDIUM';
    return 'HIGH';
  }

  /**
   * 综合Gas优化
   */
  static async optimizeGas(
    transactionData: any,
    network: string = 'ETHEREUM'
  ): Promise<GasOptimizationResult> {
    try {
      console.log('🔧 开始综合Gas优化...');
      
      // 1. 优化Gas价格
      const gasPriceResult = await this.getOptimizedGasPrice(network);
      
      // 2. 估算Gas限制
      const gasLimitResult = await this.estimateGasLimit(transactionData, network);
      
      if (!gasPriceResult.success || !gasLimitResult.success) {
        return {
          success: false,
          error: 'Gas优化失败',
          recommendations: [
            '使用默认Gas设置',
            '手动调整Gas参数',
            '检查网络连接'
          ]
        };
      }
      
      // 3. 合并结果
      const optimizedGas: GasEstimate = {
        gasPrice: gasPriceResult.gasEstimate!.gasPrice,
        gasLimit: gasLimitResult.gasEstimate!.gasLimit,
        gasPriceGwei: gasPriceResult.gasEstimate!.gasPriceGwei,
        totalCost: gasPriceResult.gasEstimate!.totalCost,
        networkCongestion: gasPriceResult.gasEstimate!.networkCongestion
      };
      
      console.log('✅ Gas优化完成:', optimizedGas);
      
      return {
        success: true,
        gasEstimate: optimizedGas,
        recommendations: [
          ...gasPriceResult.recommendations,
          ...gasLimitResult.recommendations,
          'Gas优化完成，可以尝试交易'
        ]
      };
      
    } catch (error) {
      console.error('综合Gas优化失败:', error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : '未知错误',
        recommendations: [
          'Gas优化失败',
          '使用默认设置重试',
          '联系技术支持'
        ]
      };
    }
  }

  /**
   * 生成Gas优化报告
   */
  static generateOptimizationReport(result: GasOptimizationResult): string {
    if (!result.success || !result.gasEstimate) {
      return `❌ Gas优化失败
错误: ${result.error || '未知错误'}

建议:
${result.recommendations.map(rec => `• ${rec}`).join('\n')}`;
    }

    const gas = result.gasEstimate;
    
    return `✅ Gas优化成功
═══════════════════════════════════════

📊 优化结果:
• Gas价格: ${gas.gasPriceGwei.toFixed(2)} Gwei
• Gas限制: ${gas.gasLimit}
• 总成本: ${gas.totalCost} ETH
• 网络拥堵: ${gas.networkCongestion}

💡 建议:
${result.recommendations.map(rec => `• ${rec}`).join('\n')}

🚀 下一步:
现在可以尝试执行交易，Gas设置已优化！`;
  }
}

