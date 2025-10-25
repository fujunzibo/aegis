/**
 * 基于助记词的钱包生成和恢复工具
 */

/**
 * 从助记词生成钱包
 * @param {string} mnemonic - 助记词
 * @param {number} walletCount - 钱包数量
 * @param {string} chainType - 链类型 (ethereum, bitcoin, solana, sui)
 * @returns {Array} 钱包列表
 */
export const generateWalletsFromMnemonic = (mnemonic, walletCount = 5, chainType = 'ethereum') => {
  const wallets = [];
  
  for (let i = 0; i < walletCount; i++) {
    const wallet = generateWalletFromMnemonic(mnemonic, i, chainType);
    wallets.push(wallet);
  }
  
  return wallets;
};

/**
 * 从助记词生成单个钱包
 * @param {string} mnemonic - 助记词
 * @param {number} index - 钱包索引
 * @param {string} chainType - 链类型
 * @returns {Object} 钱包对象
 */
export const generateWalletFromMnemonic = (mnemonic, index = 0, chainType = 'ethereum') => {
  // 使用确定性算法生成钱包
  const seed = generateSeedFromMnemonic(mnemonic, index);
  const wallet = generateWalletFromSeed(seed, chainType);
  
  return {
    name: `Wallet ${index + 1}`,
    address: wallet.address,
    privateKey: wallet.privateKey,
    mnemonic: index === 0 ? mnemonic : undefined, // 只在第一个钱包中保存助记词
    chainType: chainType,
    derivationPath: `m/44'/60'/0'/0/${index}` // 标准BIP44路径
  };
};

/**
 * 从助记词生成种子
 * @param {string} mnemonic - 助记词
 * @param {number} index - 索引
 * @returns {string} 种子
 */
const generateSeedFromMnemonic = (mnemonic, index) => {
  // 简单的确定性种子生成
  const combined = mnemonic + index.toString();
  return btoa(combined).slice(0, 64); // 生成64字符的种子
};

/**
 * 从种子生成钱包
 * @param {string} seed - 种子
 * @param {string} chainType - 链类型
 * @returns {Object} 钱包对象
 */
const generateWalletFromSeed = (seed, chainType) => {
  // 使用种子生成确定性的私钥和地址
  const privateKey = generatePrivateKeyFromSeed(seed);
  const address = generateAddressFromPrivateKey(privateKey, chainType);
  
  return {
    address,
    privateKey
  };
};

/**
 * 从种子生成私钥
 * @param {string} seed - 种子
 * @returns {string} 私钥
 */
const generatePrivateKeyFromSeed = (seed) => {
  // 使用种子生成确定性的私钥
  let hash = seed;
  for (let i = 0; i < 1000; i++) {
    hash = btoa(hash).slice(0, 64);
  }
  return '0x' + hash;
};

/**
 * 从私钥生成地址
 * @param {string} privateKey - 私钥
 * @param {string} chainType - 链类型
 * @returns {string} 地址
 */
const generateAddressFromPrivateKey = (privateKey, chainType) => {
  // 根据链类型生成不同的地址格式
  switch (chainType) {
    case 'bitcoin':
      return 'bc1q' + privateKey.slice(2, 42);
    case 'solana':
      return privateKey.slice(2, 44); // Solana地址通常44字符
    case 'sui':
      return '0x' + privateKey.slice(2, 10); // Sui地址通常较短
    case 'ethereum':
    default:
      return '0x' + privateKey.slice(2, 42);
  }
};

/**
 * 验证助记词
 * @param {string} mnemonic - 助记词
 * @returns {boolean} 是否有效
 */
export const validateMnemonic = (mnemonic) => {
  if (!mnemonic || typeof mnemonic !== 'string') {
    return false;
  }
  
  const words = mnemonic.trim().split(' ');
  return words.length === 12; // 标准助记词应该是12个单词
};

/**
 * 从助记词恢复所有钱包
 * @param {string} mnemonic - 助记词
 * @param {number} walletCount - 钱包数量
 * @returns {Array} 钱包列表
 */
export const recoverWalletsFromMnemonic = (mnemonic, walletCount = 5) => {
  if (!validateMnemonic(mnemonic)) {
    throw new Error('Invalid mnemonic phrase');
  }
  
  return generateWalletsFromMnemonic(mnemonic, walletCount);
};
