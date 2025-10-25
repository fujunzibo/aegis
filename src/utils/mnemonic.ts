import * as bip39 from 'bip39';
import { ethers } from 'ethers';

export interface WalletInfo {
  name: string;
  address: string;
  privateKey: string;
  mnemonic?: string;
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
 */
export const generateWalletsFromMnemonic = (mnemonic: string, walletCount: number = 5): WalletInfo[] => {
  const wallets: WalletInfo[] = [];
  
  for (let i = 0; i < walletCount; i++) {
    // 使用不同的派生路径
    const derivationPath = `m/44'/60'/0'/0/${i}`;
    const hdNode = ethers.HDNodeWallet.fromMnemonic(ethers.Mnemonic.fromPhrase(mnemonic));
    const wallet = hdNode.derivePath(derivationPath);
    
    wallets.push({
      name: `Wallet ${i + 1}`,
      address: wallet.address,
      privateKey: wallet.privateKey,
      mnemonic: i === 0 ? mnemonic : undefined // 只在第一个钱包中保存助记词
    });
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
