const bip39 = require('bip39');
const { ethers } = require('ethers');

/**
 * 生成助记词
 */
const generateMnemonic = () => {
  return bip39.generateMnemonic();
};

/**
 * 验证助记词
 */
const validateMnemonic = (mnemonic) => {
  return bip39.validateMnemonic(mnemonic);
};

/**
 * 从助记词生成多个链的钱包
 */
const generateWalletsFromMnemonic = (mnemonic, walletCount = 5) => {
  const wallets = [];
  
  for (let i = 0; i < walletCount; i++) {
    // 使用不同的派生路径
    const derivationPath = `m/44'/60'/0'/0/${i}`;
    const hdNode = ethers.utils.HDNode.fromMnemonic(mnemonic);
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
const recoverWalletsFromMnemonic = (mnemonic, walletCount = 5) => {
  if (!validateMnemonic(mnemonic)) {
    throw new Error('Invalid mnemonic phrase');
  }
  
  return generateWalletsFromMnemonic(mnemonic, walletCount);
};

module.exports = {
  generateMnemonic,
  validateMnemonic,
  generateWalletsFromMnemonic,
  recoverWalletsFromMnemonic
};
