import { TOKENS } from '../configs/tokens';

/**
 * 检查代币配置的工具函数
 */
export class TokenConfigChecker {
  /**
   * 检查ETH代币配置
   */
  static checkETHConfig(): boolean {
    console.log('🔍 检查ETH代币配置...');
    
    const ethConfig = TOKENS.ETH_ETHEREUM;
    
    console.log('ETH配置详情:');
    console.log('  - 代币符号:', ethConfig.symbol);
    console.log('  - 代币名称:', ethConfig.name);
    console.log('  - 代币地址:', ethConfig.address);
    console.log('  - 网络:', ethConfig.network);
    console.log('  - 精度:', ethConfig.decimals);
    
    // 检查地址配置
    if (ethConfig.address === 'native') {
      console.log('✅ ETH地址配置正确: 使用 "native"');
      return true;
    } else {
      console.error('❌ ETH地址配置错误: 应该是 "native"，实际是:', ethConfig.address);
      return false;
    }
  }
  
  /**
   * 检查USDT代币配置
   */
  static checkUSDTConfig(): boolean {
    console.log('🔍 检查USDT代币配置...');
    
    const usdtConfig = TOKENS.USDT_ETHEREUM;
    
    console.log('USDT配置详情:');
    console.log('  - 代币符号:', usdtConfig.symbol);
    console.log('  - 代币名称:', usdtConfig.name);
    console.log('  - 代币地址:', usdtConfig.address);
    console.log('  - 网络:', usdtConfig.network);
    console.log('  - 精度:', usdtConfig.decimals);
    
    // 检查地址配置
    const expectedUSDTAddress = '0xdAC17F958D2ee523a2206206994597C13D831ec7';
    if (usdtConfig.address === expectedUSDTAddress) {
      console.log('✅ USDT地址配置正确');
      return true;
    } else {
      console.error('❌ USDT地址配置错误: 应该是', expectedUSDTAddress, '，实际是:', usdtConfig.address);
      return false;
    }
  }
  
  /**
   * 检查所有ETH网络代币配置
   */
  static checkAllETHNetworkTokens(): boolean {
    console.log('🔍 检查所有ETH网络代币配置...');
    
    const ethNetworkTokens = Object.values(TOKENS).filter(token => token.network === 'ETHEREUM');
    
    console.log(`找到 ${ethNetworkTokens.length} 个ETH网络代币:`);
    
    ethNetworkTokens.forEach((token, index) => {
      console.log(`${index + 1}. ${token.symbol} (${token.name})`);
      console.log(`   - 地址: ${token.address}`);
      console.log(`   - 精度: ${token.decimals}`);
      console.log('   ---');
    });
    
    // 特别检查原生代币
    const nativeTokens = ethNetworkTokens.filter(token => token.address === 'native');
    console.log(`原生代币数量: ${nativeTokens.length}`);
    nativeTokens.forEach(token => {
      console.log(`  - ${token.symbol}: ${token.address}`);
    });
    
    return true;
  }
  
  /**
   * 验证代币地址格式
   */
  static validateTokenAddress(address: string, symbol: string): boolean {
    if (address === 'native') {
      console.log(`✅ ${symbol} 地址格式正确: 原生代币`);
      return true;
    }
    
    if (address.startsWith('0x') && address.length === 42) {
      console.log(`✅ ${symbol} 地址格式正确: ${address}`);
      return true;
    }
    
    console.error(`❌ ${symbol} 地址格式错误: ${address}`);
    return false;
  }
}

// 导出便捷函数
export const checkETHConfig = TokenConfigChecker.checkETHConfig;
export const checkUSDTConfig = TokenConfigChecker.checkUSDTConfig;
export const checkAllETHNetworkTokens = TokenConfigChecker.checkAllETHNetworkTokens;
