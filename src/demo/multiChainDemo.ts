// 多链钱包演示脚本
import { 
  createMultiChainWallet, 
  importWallet, 
  getAllWallets,
  getSupportedNetworks 
} from '../services/multiChainWalletService';

// 演示多链钱包功能
export const runMultiChainDemo = async () => {
  console.log('🚀 多链钱包演示开始');
  
  // 1. 显示支持的网络
  console.log('\n📋 支持的网络:');
  const supportedNetworks = getSupportedNetworks();
  supportedNetworks.forEach(network => {
    console.log(`  - ${network}`);
  });
  
  // 2. 创建多链钱包
  console.log('\n🔧 创建多链钱包...');
  try {
    const newWallet = await createMultiChainWallet({
      name: 'btc001',
      networks: ['BITCOIN', 'SOLANA'],
      username: 'test' // 使用现有的测试用户
    });
    
    console.log('✅ 钱包创建成功:');
    console.log(`  ID: ${newWallet.id}`);
    console.log(`  名称: ${newWallet.name}`);
    console.log(`  支持的网络: ${Object.keys(newWallet.networks).join(', ')}`);
    
    // 显示各网络地址
    Object.entries(newWallet.networks).forEach(([network, wallet]) => {
      console.log(`  ${network}: ${wallet.address}`);
    });
  } catch (error) {
    console.error('❌ 创建钱包失败:', error);
  }
  
  // 3. 创建第二个钱包
  console.log('\n🔧 创建第二个钱包...');
  try {
    const secondWallet = await createMultiChainWallet({
      name: 'sol001',
      networks: ['SOLANA', 'SUI'],
      username: 'test' // 使用现有的测试用户
    });
    
    console.log('✅ 第二个钱包创建成功:');
    console.log(`  ID: ${secondWallet.id}`);
    console.log(`  名称: ${secondWallet.name}`);
    console.log(`  支持的网络: ${Object.keys(secondWallet.networks).join(', ')}`);
    
    // 显示各网络地址
    Object.entries(secondWallet.networks).forEach(([network, wallet]) => {
      console.log(`  ${network}: ${wallet.address}`);
    });
  } catch (error) {
    console.error('❌ 创建第二个钱包失败:', error);
  }

  // 4. 导入钱包演示
  console.log('\n📥 导入钱包演示...');
  try {
    // 这里使用模拟私钥，实际使用时需要真实的私钥
    const importedWallet = await importWallet({
      name: 'imported_wallet',
      network: 'ETHEREUM',
      privateKey: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      username: 'test'
    });
    
    console.log('✅ 钱包导入成功:');
    console.log(`  ID: ${importedWallet.id}`);
    console.log(`  名称: ${importedWallet.name}`);
    console.log(`  网络: ${Object.keys(importedWallet.networks).join(', ')}`);
  } catch (error) {
    console.error('❌ 导入钱包失败:', error);
  }
  
  // 5. 显示所有钱包
  console.log('\n📊 所有钱包:');
  try {
    const allWallets = await getAllWallets('test'); // 使用测试用户名
    if (allWallets.length === 0) {
      console.log('  暂无钱包');
    } else {
      allWallets.forEach((wallet, index) => {
        console.log(`  ${index + 1}. ${wallet.name} (${Object.keys(wallet.networks).length} 个网络)`);
      });
    }
  } catch (error) {
    console.error('  获取钱包列表失败:', error);
  }
  
  console.log('\n🎉 多链钱包演示完成');
  console.log('📁 请检查 src/data/users.json 文件，确认钱包信息已正确保存到用户账户中');
};

// 网络信息演示
export const showNetworkInfo = () => {
  console.log('\n🌐 网络详细信息:');
  
  const networkInfo = {
    'ETHEREUM': {
      name: '以太坊',
      chainId: 1,
      symbol: 'ETH',
      type: 'EVM兼容'
    },
    'SOLANA': {
      name: 'Solana',
      chainId: 101,
      symbol: 'SOL',
      type: '非EVM'
    },
    'SUI': {
      name: 'Sui',
      chainId: 101,
      symbol: 'SUI',
      type: '非EVM'
    },
    'BITCOIN': {
      name: '比特币',
      chainId: 0,
      symbol: 'BTC',
      type: 'UTXO'
    },
    'POLYGON': {
      name: 'Polygon',
      chainId: 137,
      symbol: 'MATIC',
      type: 'EVM兼容'
    },
    'ARBITRUM': {
      name: 'Arbitrum',
      chainId: 42161,
      symbol: 'ETH',
      type: 'EVM兼容'
    }
  };
  
  Object.entries(networkInfo).forEach(([key, info]) => {
    console.log(`  ${key}:`);
    console.log(`    名称: ${info.name}`);
    console.log(`    链ID: ${info.chainId}`);
    console.log(`    代币: ${info.symbol}`);
    console.log(`    类型: ${info.type}`);
    console.log('');
  });
};

// 在浏览器控制台中运行演示
if (typeof window !== 'undefined') {
  (window as any).runMultiChainDemo = runMultiChainDemo;
  (window as any).showNetworkInfo = showNetworkInfo;
  
  // 导入测试脚本
  import('./testWalletPersistence').then(module => {
    (window as any).testWalletPersistence = module.testWalletPersistence;
  });
  
  console.log('💡 在控制台中运行以下命令来体验多链钱包:');
  console.log('  runMultiChainDemo() - 运行完整演示');
  console.log('  showNetworkInfo() - 显示网络信息');
  console.log('  testWalletPersistence() - 测试钱包持久化功能');
}
