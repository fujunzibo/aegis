// 测试扩展的代币支持
import { getTokenPrice, searchTokens, getAllSupportedTokens } from './src/services/price.js';

async function testExpandedTokenSupport() {
  console.log('🧪 测试扩展的代币支持...\n');

  // 测试主要代币
  const majorTokens = ['BTC', 'ETH', 'SOL', 'SUI', 'MATIC', 'ARB', 'OP'];
  console.log('📊 测试主要代币价格:');
  for (const token of majorTokens) {
    try {
      const price = await getTokenPrice(token);
      console.log(`  ${token}: $${price.toFixed(4)}`);
    } catch (error) {
      console.log(`  ${token}: 错误 - ${error.message}`);
    }
  }

  console.log('\n🔍 测试代币搜索:');
  const searchTerms = ['SOL', 'SUI', 'UNI', 'AAVE'];
  for (const term of searchTerms) {
    try {
      const results = await searchTokens(term);
      console.log(`  搜索 "${term}": 找到 ${results.length} 个代币`);
      if (results.length > 0) {
        console.log(`    第一个结果: ${results[0].symbol} - ${results[0].name}`);
      }
    } catch (error) {
      console.log(`  搜索 "${term}": 错误 - ${error.message}`);
    }
  }

  console.log('\n📈 测试所有支持的代币:');
  try {
    const allTokens = await getAllSupportedTokens();
    console.log(`  总共支持 ${allTokens.length} 个代币`);
    
    // 显示前10个代币
    console.log('  前10个代币:');
    allTokens.slice(0, 10).forEach((token, index) => {
      console.log(`    ${index + 1}. ${token.symbol} - ${token.name}`);
    });
  } catch (error) {
    console.log(`  获取所有代币: 错误 - ${error.message}`);
  }

  console.log('\n✅ 测试完成!');
}

// 运行测试
testExpandedTokenSupport().catch(console.error);
