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
      name: '演示钱包',
      networks: ['ETHEREUM', 'SOLANA', 'SUI', 'BITCOIN']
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
  
  // 3. 导入钱包演示
  console.log('\n📥 导入钱包演示...');
  try {
    // 这里使用模拟私钥，实际使用时需要真实的私钥
    const importedWallet = await importWallet({
      name: '导入的钱包',
      network: 'ETHEREUM',
      privateKey: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef'
    });
    
    console.log('✅ 钱包导入成功:');
    console.log(`  ID: ${importedWallet.id}`);
    console.log(`  名称: ${importedWallet.name}`);
    console.log(`  网络: ${Object.keys(importedWallet.networks).join(', ')}`);
  } catch (error) {
    console.error('❌ 导入钱包失败:', error);
  }
  
  // 4. 显示所有钱包
  console.log('\n📊 所有钱包:');
  const allWallets = getAllWallets();
  if (allWallets.length === 0) {
    console.log('  暂无钱包');
  } else {
    allWallets.forEach((wallet, index) => {
      console.log(`  ${index + 1}. ${wallet.name} (${Object.keys(wallet.networks).length} 个网络)`);
    });
  }
  
  console.log('\n🎉 多链钱包演示完成');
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
  
  console.log('💡 在控制台中运行以下命令来体验多链钱包:');
  console.log('  runMultiChainDemo() - 运行完整演示');
  console.log('  showNetworkInfo() - 显示网络信息');
}
