// 流动性池查找器 - 解决找不到流动性池的问题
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
}

export class LiquidityPoolFinder {
  private static readonly SUPPORTED_FEES = [500, 3000, 10000]; // 0.05%, 0.3%, 1%
  private static readonly FALLBACK_FEES = [100, 5000]; // 备用费率

  /**
   * 查找流动性池
   */
  static async findLiquidityPools(
    tokenA: string,
    tokenB: string,
    network: string = 'ETHEREUM'
  ): Promise<PoolSearchResult> {
    try {
      console.log(`🔍 查找流动性池: ${tokenA} <-> ${tokenB} (网络: ${network})`);
      
      const web3 = createWeb3Instance(network);
      const config = DEX_CONFIGS[network as keyof typeof DEX_CONFIGS];
      
      if (!config || !('factory' in config) || !config.factory || config.factory === '') {
        return {
          success: false,
          pools: [],
          error: `网络 ${network} 没有配置Factory地址`,
          recommendations: [
            '检查网络配置',
            '添加Factory地址到DEX_CONFIGS'
          ]
        };
      }

      const factoryAddress = config.factory;
      const pools: PoolInfo[] = [];

      // 1. 尝试主要费率
      for (const fee of this.SUPPORTED_FEES) {
        const poolInfo = await this.getPoolInfo(web3, factoryAddress, tokenA, tokenB, fee);
        if (poolInfo.exists) {
          pools.push(poolInfo);
          console.log(`✅ 找到池子: ${poolInfo.address} (费率: ${fee})`);
        }
      }

      // 2. 如果主要费率没找到，尝试备用费率
      if (pools.length === 0) {
        console.log('主要费率未找到池子，尝试备用费率...');
        for (const fee of this.FALLBACK_FEES) {
          const poolInfo = await this.getPoolInfo(web3, factoryAddress, tokenA, tokenB, fee);
          if (poolInfo.exists) {
            pools.push(poolInfo);
            console.log(`✅ 找到备用池子: ${poolInfo.address} (费率: ${fee})`);
          }
        }
      }

      // 3. 如果还是没找到，尝试反向查找
      if (pools.length === 0) {
        console.log('尝试反向查找...');
        for (const fee of this.SUPPORTED_FEES) {
          const poolInfo = await this.getPoolInfo(web3, factoryAddress, tokenB, tokenA, fee);
          if (poolInfo.exists) {
            pools.push(poolInfo);
            console.log(`✅ 找到反向池子: ${poolInfo.address} (费率: ${fee})`);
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
            '检查网络配置是否正确'
          ]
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
        ]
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
          '尝试手动指定池子地址'
        ]
      };
    }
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
   * 查找最佳流动性池
   */
  static async findBestPool(
    tokenA: string,
    tokenB: string,
    network: string = 'ETHEREUM'
  ): Promise<PoolInfo | null> {
    try {
      const result = await this.findLiquidityPools(tokenA, tokenB, network);
      
      if (!result.success || result.pools.length === 0) {
        return null;
      }

      // 返回流动性最高的活跃池子
      const activePools = result.pools.filter(pool => pool.isActive);
      if (activePools.length > 0) {
        return activePools[0];
      }

      // 如果没有活跃池子，返回第一个存在的池子
      return result.pools[0];

    } catch (error) {
      console.error('查找最佳池子失败:', error);
      return null;
    }
  }

  /**
   * 验证池子是否存在
   */
  static async validatePool(
    poolAddress: string,
    network: string = 'ETHEREUM'
  ): Promise<boolean> {
    try {
      const web3 = createWeb3Instance(network);
      const code = await web3.eth.getCode(poolAddress);
      
      return code !== '0x' && code.length > 2;

    } catch (error) {
      console.error('验证池子失败:', error);
      return false;
    }
  }

  /**
   * 生成池子查找报告
   */
  static generatePoolReport(result: PoolSearchResult): string {
    if (!result.success) {
      return `❌ 流动性池查找失败
错误: ${result.error || '未知错误'}

建议:
${result.recommendations.map(rec => `• ${rec}`).join('\n')}`;
    }

    let report = `✅ 流动性池查找成功
═══════════════════════════════════════

📊 找到的池子 (${result.pools.length}个):
`;

    result.pools.forEach((pool, index) => {
      const liquidity = pool.liquidity === '0' ? '0' : 
        (parseFloat(pool.liquidity) / 1e18).toFixed(2);
      
      report += `
${index + 1}. 池子地址: ${pool.address}
   • 代币对: ${pool.token0} <-> ${pool.token1}
   • 费率: ${pool.fee / 10000}%
   • 流动性: ${liquidity}
   • 状态: ${pool.isActive ? '✅ 活跃' : '⚠️ 非活跃'}
   • 价格: ${pool.sqrtPriceX96 !== '0' ? '有价格' : '无价格'}`;
    });

    report += `

💡 建议:
${result.recommendations.map(rec => `• ${rec}`).join('\n')}

🚀 推荐使用:
• 池子地址: ${result.pools[0].address}
• 费率: ${result.pools[0].fee / 10000}%
• 状态: ${result.pools[0].isActive ? '活跃' : '非活跃'}`;

    return report;
  }
}

