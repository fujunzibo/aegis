// 测试批量价格服务
import { batchPriceService } from './src/services/batchPriceService.ts';

async function testBatchService() {
  console.log('🧪 测试批量价格服务...\n');
  
  // 获取缓存状态
  const status = batchPriceService.getCacheStatus();
  console.log('📊 缓存状态:', status);
  
  // 等待几秒钟让服务更新
  console.log('⏳ 等待价格更新...');
  await new Promise(resolve => setTimeout(resolve, 5000));
  
  // 再次检查状态
  const newStatus = batchPriceService.getCacheStatus();
  console.log('📊 更新后状态:', newStatus);
  
  // 获取一些价格
  const testTokens = ['bitcoin', 'ethereum', 'solana', 'cardano'];
  console.log('\n💰 测试代币价格:');
  
  for (const token of testTokens) {
    const price = batchPriceService.getTokenPrice(token);
    console.log(`  ${token}: $${price || 'N/A'}`);
  }
  
  // 获取所有价格
  const allPrices = batchPriceService.getAllPrices();
  console.log(`\n📈 总共获取到 ${allPrices.size} 个代币价格`);
  
  // 显示前10个价格
  console.log('前10个价格:');
  let count = 0;
  for (const [token, price] of allPrices.entries()) {
    if (count < 10) {
      console.log(`  ${token}: $${price}`);
      count++;
    }
  }
}

testBatchService().catch(console.error);
