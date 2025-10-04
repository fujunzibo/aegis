// 简单的代币配置检查脚本
// 在项目根目录运行: node check-token-config.js

const fs = require('fs');
const path = require('path');

// 读取代币配置文件
const tokensPath = path.join(__dirname, 'src/configs/tokens.ts');
const tokensContent = fs.readFileSync(tokensPath, 'utf8');

console.log('🔍 检查代币配置...\n');

// 检查ETH配置
const ethMatch = tokensContent.match(/ETH_ETHEREUM:\s*{[\s\S]*?address:\s*['"`]([^'"`]+)['"`]/);
if (ethMatch) {
  const ethAddress = ethMatch[1];
  console.log('ETH配置:');
  console.log(`  地址: ${ethAddress}`);
  
  if (ethAddress === 'native') {
    console.log('✅ ETH地址配置正确: 使用 "native"');
  } else {
    console.log('❌ ETH地址配置错误: 应该是 "native"，实际是:', ethAddress);
  }
} else {
  console.log('❌ 未找到ETH配置');
}

console.log('');

// 检查USDT配置
const usdtMatch = tokensContent.match(/USDT_ETHEREUM:\s*{[\s\S]*?address:\s*['"`]([^'"`]+)['"`]/);
if (usdtMatch) {
  const usdtAddress = usdtMatch[1];
  console.log('USDT配置:');
  console.log(`  地址: ${usdtAddress}`);
  
  const expectedUSDTAddress = '0xdAC17F958D2ee523a2206206994597C13D831ec7';
  if (usdtAddress === expectedUSDTAddress) {
    console.log('✅ USDT地址配置正确');
  } else {
    console.log('❌ USDT地址配置错误: 应该是', expectedUSDTAddress, '，实际是:', usdtAddress);
  }
} else {
  console.log('❌ 未找到USDT配置');
}

console.log('\n检查完成！');
