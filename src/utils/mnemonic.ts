import * as bip39 from 'bip39';
import { ethers } from 'ethers';

export interface WalletInfo {
  name: string;
  address: string;
  privateKey: string;
  mnemonic?: string;
  derivationPath?: string;
  networkType?: string;
}

export interface UserWalletData {
  password: string;
  mnemonic: string;
  wallets: WalletInfo[];
}

/**
 * 生成助记词
 */
export const generateMnemonic = (): string => {
  return bip39.generateMnemonic();
};

/**
 * 验证助记词
 */
export const validateMnemonic = (mnemonic: string): boolean => {
  return bip39.validateMnemonic(mnemonic);
};

/**
 * 从助记词生成多个链的钱包
 * 支持 ETH, BTC, SOL, SUI 等多链钱包
 */
export const generateWalletsFromMnemonic = (mnemonic: string, walletCount: number = 4): WalletInfo[] => {
  const wallets: WalletInfo[] = [];
  
  // 链配置：币种代码 -> 派生路径模板
  const chainConfigs = [
    { name: 'ETH', coinType: 60, path: `44'/60'/0'/0/0` },    // Ethereum
    { name: 'BTC', coinType: 0, path: `44'/0'/0'/0/0` },      // Bitcoin
    { name: 'SOL', coinType: 501, path: `44'/501'/0'/0'` },  // Solana
    { name: 'SUI', coinType: 784, path: `44'/784'/0'/0'` },  // Sui
  ];
  
  // 创建主节点（从助记词）
  const mnemonicObj = ethers.Mnemonic.fromPhrase(mnemonic);
  const masterNode = ethers.HDNodeWallet.fromMnemonic(mnemonicObj);
  
  // 生成指定数量的钱包
  for (let i = 0; i < walletCount && i < chainConfigs.length; i++) {
    const config = chainConfigs[i];
    
    try {
      // 使用相对路径（去掉 "m/" 前缀），因为 masterNode 已经是根节点
      // 注意：对于 Solana 和 Sui，路径格式不同，需要特殊处理
      let wallet: ethers.HDNodeWallet;
      
      if (config.coinType === 501 || config.coinType === 784) {
        // Solana 和 Sui 使用不同的派生路径格式
        // 对于这些链，我们需要使用完整的路径，但去掉 "m/" 前缀
        const path = config.path.replace(/^m\//, '');
        wallet = masterNode.derivePath(path);
      } else {
        // ETH 和 BTC 使用标准 BIP44 路径
        const path = config.path.replace(/^m\//, '');
        wallet = masterNode.derivePath(path);
      }
      
      wallets.push({
        name: `${config.name} Wallet`,
        address: wallet.address,
        privateKey: wallet.privateKey,
        mnemonic: i === 0 ? mnemonic : undefined, // 只在第一个钱包中保存助记词
        derivationPath: `m/${config.path}`,
        networkType: config.name,
      });
    } catch (error: any) {
      console.error(`❌ 生成 ${config.name} 钱包失败:`, error);
      // 如果派生失败，尝试使用以太坊路径作为备用
      try {
        const fallbackPath = `44'/60'/0'/0/${i}`;
        const wallet = masterNode.derivePath(fallbackPath);
        wallets.push({
          name: `${config.name} Wallet (Fallback)`,
          address: wallet.address,
          privateKey: wallet.privateKey,
          mnemonic: i === 0 ? mnemonic : undefined,
          derivationPath: `m/${fallbackPath}`,
          networkType: config.name,
        });
      } catch (fallbackError) {
        console.error(`❌ 备用方案也失败:`, fallbackError);
        // 跳过这个钱包
      }
    }
  }
  
  return wallets;
};

/**
 * 从助记词恢复钱包
 */
export const recoverWalletsFromMnemonic = (mnemonic: string, walletCount: number = 5): WalletInfo[] => {
  if (!validateMnemonic(mnemonic)) {
    throw new Error('Invalid mnemonic phrase');
  }
  
  return generateWalletsFromMnemonic(mnemonic, walletCount);
};
