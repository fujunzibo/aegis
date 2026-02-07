// 增强的流动性池查找器 - 解决找不到流动性池的问题
import { createWeb3Instance } from './web3';
import { DEX_CONFIGS } from './constants';

export interface PoolInfo {
  address: string;
  token0: string;
  token1: string;
  fee: number;
  liquidity: string;
  sqrtPriceX96: string;
  tick: number;
  exists: boolean;
  isActive: boolean;
}

export interface PoolSearchResult {
  success: boolean;
  pools: PoolInfo[];
  error?: string;
  recommendations: string[];
  debugInfo: {
    searchedFees: number[];
    factoryAddress: string;
    tokenA: string;
    tokenB: string;
    network: string;
  };
}

export class EnhancedLiquidityPoolFinder {
  private static readonly SUPPORTED_FEES = [500, 3000, 10000]; // 0.05%, 0.3%, 1%
  private static readonly FALLBACK_FEES = [100, 5000]; // 备用费率
  private static readonly ALL_FEES = [100, 500, 3000, 5000, 10000, 30000]; // 所有可能的费率

  /**
   * 查找流动性池 - 增强版本
   */
  static async findLiquidityPools(
    tokenA: string,
    tokenB: string,
    network: string = 'ETHEREUM'
  ): Promise<PoolSearchResult> {
    const debugInfo = {
      searchedFees: [] as number[],
      factoryAddress: '',
      tokenA,
      tokenB,
      network
    };

    try {
      console.log(`🔍 增强流动性池查找: ${tokenA} <-> ${tokenB} (网络: ${network})`);
      
      // createWeb3Instance 期望使用小写网络ID，这里统一转换
      const networkKey = network.toLowerCase();
      const web3 = createWeb3Instance(networkKey);
      const config = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
      
      if (!config || !('factory' in config) || !config.factory || config.factory === '') {
        return {
          success: false,
          pools: [],
          error: `网络 ${network} 没有配置Factory地址`,
          recommendations: [
            '检查网络配置',
            '添加Factory地址到DEX_CONFIGS'
          ],
          debugInfo
        };
      }

      debugInfo.factoryAddress = config.factory;
      const factoryAddress = config.factory;
      const pools: PoolInfo[] = [];

      console.log(`Factory地址: ${factoryAddress}`);

      // 1. 尝试主要费率
      console.log('🔍 尝试主要费率...');
      for (const fee of this.SUPPORTED_FEES) {
        debugInfo.searchedFees.push(fee);
        const poolInfo = await this.getPoolInfo(web3, factoryAddress, tokenA, tokenB, fee);
        if (poolInfo.exists) {
          pools.push(poolInfo);
          console.log(`✅ 找到池子: ${poolInfo.address} (费率: ${fee})`);
        } else {
          console.log(`❌ 费率 ${fee} 无池子`);
        }
      }

      // 2. 如果主要费率没找到，尝试所有费率
      if (pools.length === 0) {
        console.log('🔍 主要费率未找到，尝试所有费率...');
        for (const fee of this.ALL_FEES) {
          if (this.SUPPORTED_FEES.includes(fee)) continue; // 跳过已尝试的
          debugInfo.searchedFees.push(fee);
          const poolInfo = await this.getPoolInfo(web3, factoryAddress, tokenA, tokenB, fee);
          if (poolInfo.exists) {
            pools.push(poolInfo);
            console.log(`✅ 找到池子: ${poolInfo.address} (费率: ${fee})`);
          }
        }
      }

      // 3. 如果还是没找到，尝试反向查找
      if (pools.length === 0) {
        console.log('🔍 尝试反向查找...');
        for (const fee of this.SUPPORTED_FEES) {
          debugInfo.searchedFees.push(fee);
          const poolInfo = await this.getPoolInfo(web3, factoryAddress, tokenB, tokenA, fee);
          if (poolInfo.exists) {
            pools.push(poolInfo);
            console.log(`✅ 找到反向池子: ${poolInfo.address} (费率: ${fee})`);
          }
        }
      }

      // 4. 如果仍然没找到，尝试通过已知的WETH池子
      if (pools.length === 0) {
        console.log('🔍 尝试通过WETH池子查找...');
        const wethAddress = this.getWETHAddress(network);
        if (wethAddress) {
          // 查找 tokenA -> WETH 池子
          for (const fee of this.SUPPORTED_FEES) {
            debugInfo.searchedFees.push(fee);
            const poolInfo = await this.getPoolInfo(web3, factoryAddress, tokenA, wethAddress, fee);
            if (poolInfo.exists) {
              pools.push(poolInfo);
              console.log(`✅ 找到WETH池子: ${poolInfo.address} (费率: ${fee})`);
            }
          }
          
          // 查找 WETH -> tokenB 池子
          for (const fee of this.SUPPORTED_FEES) {
            debugInfo.searchedFees.push(fee);
            const poolInfo = await this.getPoolInfo(web3, factoryAddress, wethAddress, tokenB, fee);
            if (poolInfo.exists) {
              pools.push(poolInfo);
              console.log(`✅ 找到WETH池子: ${poolInfo.address} (费率: ${fee})`);
            }
          }
        }
      }

      if (pools.length === 0) {
        return {
          success: false,
          pools: [],
          error: '未找到任何流动性池',
          recommendations: [
            '检查代币地址是否正确',
            '确认代币对是否在Uniswap V3上存在',
            '尝试使用不同的代币对',
            '检查网络配置是否正确',
            '确认代币是否已部署到该网络'
          ],
          debugInfo
        };
      }

      // 按流动性排序，选择最佳池子
      pools.sort((a, b) => {
        const liquidityA = BigInt(a.liquidity);
        const liquidityB = BigInt(b.liquidity);
        return liquidityA > liquidityB ? -1 : liquidityA < liquidityB ? 1 : 0;
      });

      console.log(`✅ 找到 ${pools.length} 个流动性池`);

      return {
        success: true,
        pools,
        recommendations: [
          `找到 ${pools.length} 个流动性池`,
          `推荐使用: ${pools[0].address} (费率: ${pools[0].fee})`,
          '如果交易失败，可以尝试其他池子'
        ],
        debugInfo
      };

    } catch (error) {
      console.error('查找流动性池失败:', error);
      
      return {
        success: false,
        pools: [],
        error: error instanceof Error ? error.message : '未知错误',
        recommendations: [
          '检查网络连接',
          '验证代币地址',
          '尝试手动指定池子地址',
          '检查Factory合约是否可访问'
        ],
        debugInfo
      };
    }
  }

  /**
   * 获取WETH地址
   */
  private static getWETHAddress(network: string): string | null {
    const wethAddresses: { [key: string]: string } = {
      ETHEREUM: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      ARBITRUM: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
      OPTIMISM: '0x4200000000000000000000000000000000000006',
      POLYGON: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
      BSC: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
      AVALANCHE: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7'
    };
    
    return wethAddresses[network] || null;
  }

  /**
   * 获取池子信息
   */
  private static async getPoolInfo(
    web3: any,
    factoryAddress: string,
    tokenA: string,
    tokenB: string,
    fee: number
  ): Promise<PoolInfo> {
    try {
      // Factory ABI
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
      const poolAddress = await factory.methods.getPool(tokenA, tokenB, fee).call();

      if (!poolAddress || poolAddress === '0x0000000000000000000000000000000000000000') {
        return {
          address: '',
          token0: tokenA,
          token1: tokenB,
          fee,
          liquidity: '0',
          sqrtPriceX96: '0',
          tick: 0,
          exists: false,
          isActive: false
        };
      }

      // 获取池子详细信息
      const poolABI = [
        {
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
          "stateMutability": "view",
          "type": "function"
        },
        {
          "inputs": [],
          "name": "liquidity",
          "outputs": [{"name": "", "type": "uint128"}],
          "stateMutability": "view",
          "type": "function"
        },
        {
          "inputs": [],
          "name": "token0",
          "outputs": [{"name": "", "type": "address"}],
          "stateMutability": "view",
          "type": "function"
        },
        {
          "inputs": [],
          "name": "token1",
          "outputs": [{"name": "", "type": "address"}],
          "stateMutability": "view",
          "type": "function"
        }
      ];

      const pool = new web3.eth.Contract(poolABI, poolAddress);
      
      const [slot0, liquidity, token0, token1] = await Promise.all([
        pool.methods.slot0().call(),
        pool.methods.liquidity().call(),
        pool.methods.token0().call(),
        pool.methods.token1().call()
      ]);

      const isActive = BigInt(liquidity) > BigInt(0) && slot0.sqrtPriceX96 !== '0';

      return {
        address: poolAddress,
        token0,
        token1,
        fee,
        liquidity,
        sqrtPriceX96: slot0.sqrtPriceX96,
        tick: parseInt(slot0.tick),
        exists: true,
        isActive
      };

    } catch (error) {
      console.error(`获取池子信息失败 (费率: ${fee}):`, error);
      
      return {
        address: '',
        token0: tokenA,
        token1: tokenB,
        fee,
        liquidity: '0',
        sqrtPriceX96: '0',
        tick: 0,
        exists: false,
        isActive: false
      };
    }
  }

  /**
   * 生成详细的调试报告
   */
  static generateDebugReport(result: PoolSearchResult): string {
    let report = `🔍 流动性池查找调试报告
═══════════════════════════════════════

📊 基本信息:
• 代币A: ${result.debugInfo.tokenA}
• 代币B: ${result.debugInfo.tokenB}
• 网络: ${result.debugInfo.network}
• Factory地址: ${result.debugInfo.factoryAddress}
• 搜索的费率: ${result.debugInfo.searchedFees.join(', ')}

📋 查找结果:
• 成功: ${result.success ? '是' : '否'}
• 找到池子数量: ${result.pools.length}
`;

    if (result.pools.length > 0) {
      report += `\n🏊 找到的池子:\n`;
      result.pools.forEach((pool, index) => {
        const liquidity = pool.liquidity === '0' ? '0' : 
          (parseFloat(pool.liquidity) / 1e18).toFixed(2);
        
        report += `${index + 1}. 地址: ${pool.address}
   • 代币对: ${pool.token0} <-> ${pool.token1}
   • 费率: ${pool.fee / 10000}%
   • 流动性: ${liquidity}
   • 状态: ${pool.isActive ? '✅ 活跃' : '⚠️ 非活跃'}\n`;
      });
    }

    if (!result.success) {
      report += `\n❌ 错误信息: ${result.error}\n`;
    }

    report += `\n💡 建议:\n`;
    result.recommendations.forEach((rec, index) => {
      report += `${index + 1}. ${rec}\n`;
    });

    return report;
  }
}

