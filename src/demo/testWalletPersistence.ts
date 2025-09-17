// 测试钱包持久化功能
import { createMultiChainWallet, importWallet } from '../services/multiChainWalletService';

export const testWalletPersistence = async () => {
  console.log('🧪 开始测试钱包持久化功能...');
  
  const testUsername = 'test'; // 使用现有的测试用户
  
  try {
    // 1. 创建 btc001 钱包
    console.log('\n📝 创建 btc001 钱包...');
    const btcWallet = await createMultiChainWallet({
      name: 'btc001',
      networks: ['BITCOIN', 'SOLANA'],
      username: testUsername
    });
    
    console.log('✅ btc001 钱包创建成功:');
    console.log(`  钱包ID: ${btcWallet.id}`);
    console.log(`  钱包名称: ${btcWallet.name}`);
    console.log('  网络地址:');
    Object.entries(btcWallet.networks).forEach(([network, wallet]) => {
      console.log(`    ${network}: ${wallet.address}`);
      console.log(`    私钥: ${wallet.privateKey.substring(0, 10)}...`);
    });
    
    // 2. 创建 sol001 钱包
    console.log('\n📝 创建 sol001 钱包...');
    const solWallet = await createMultiChainWallet({
      name: 'sol001',
      networks: ['SOLANA', 'SUI'],
      username: testUsername
    });
    
    console.log('✅ sol001 钱包创建成功:');
    console.log(`  钱包ID: ${solWallet.id}`);
    console.log(`  钱包名称: ${solWallet.name}`);
    console.log('  网络地址:');
    Object.entries(solWallet.networks).forEach(([network, wallet]) => {
      console.log(`    ${network}: ${wallet.address}`);
      console.log(`    私钥: ${wallet.privateKey.substring(0, 10)}...`);
    });
    
    // 3. 导入一个以太坊钱包
    console.log('\n📥 导入以太坊钱包...');
    const importedWallet = await importWallet({
      name: 'imported_eth',
      network: 'ETHEREUM',
      privateKey: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      username: testUsername
    });
    
    console.log('✅ 以太坊钱包导入成功:');
    console.log(`  钱包ID: ${importedWallet.id}`);
    console.log(`  钱包名称: ${importedWallet.name}`);
    console.log('  网络地址:');
    Object.entries(importedWallet.networks).forEach(([network, wallet]) => {
      console.log(`    ${network}: ${wallet.address}`);
      console.log(`    私钥: ${wallet.privateKey.substring(0, 10)}...`);
    });
    
    console.log('\n🎉 钱包持久化测试完成！');
    console.log('📁 请检查 src/data/users.json 文件，确认以下钱包已保存:');
    console.log('  - btc001_BITCOIN');
    console.log('  - btc001_SOLANA');
    console.log('  - sol001_SOLANA');
    console.log('  - sol001_SUI');
    console.log('  - imported_eth_ETHEREUM');
    
  } catch (error) {
    console.error('❌ 测试失败:', error);
  }
};

// 在浏览器控制台中运行测试
if (typeof window !== 'undefined') {
  (window as any).testWalletPersistence = testWalletPersistence;
  
  console.log('💡 在控制台中运行以下命令来测试钱包持久化:');
  console.log('  testWalletPersistence() - 运行钱包持久化测试');
}

