import Web3 from 'web3';
import { ethers } from 'ethers';
import { SERVER_CONFIG } from '../config/server';

// 创建独立的Web3实例，直接连接到区块链网络
export const createWeb3Instance = (networkId: string = 'ethereum'): Web3 => {
  const networks: { [key: string]: string } = {
    ethereum: 'https://eth.llamarpc.com',
    eth: 'https://eth.llamarpc.com',
    optimism: 'https://mainnet.optimism.io',
    polygon: 'https://polygon-rpc.com',
    arbitrum: 'https://arb1.arbitrum.io/rpc',
    bsc: 'https://bsc-dataseed.binance.org',
    bnb: 'https://bsc-dataseed.binance.org',
    avalanche: 'https://api.avax.network/ext/bc/C/rpc',
    blast: 'https://rpc.blast.io',
    // Manta 和 AlienX 通过代理访问，避免 CORS 错误
    manta: SERVER_CONFIG.getProxyEndpoint('/api/rpc/manta'),
    alienx: SERVER_CONFIG.getProxyEndpoint('/api/rpc/alienx'),
    base: 'https://mainnet.base.org',
    celo: 'https://1rpc.io/celo',
    zksync: 'https://mainnet.era.zksync.io',
    worldchain: SERVER_CONFIG.getProxyEndpoint('/api/rpc/world-chain'),
    zora: 'https://rpc.zora.energy'
  };

  const rpcUrl = networks[networkId.trim().toLowerCase()];
  if (!rpcUrl) {
    throw new Error(`不支持的网络: ${networkId}`);
  }

  return new Web3(new Web3.providers.HttpProvider(rpcUrl));
};

// 使用私钥创建钱包账户
export const createWalletFromPrivateKey = (privateKey: string): Web3 => {
  const web3 = new Web3();
  const account = web3.eth.accounts.privateKeyToAccount(privateKey);
  web3.eth.accounts.wallet.add(account);
  return web3;
};

// 创建新钱包
export const createWallet = async () => {
  const wallet = ethers.Wallet.createRandom();
  return {
    address: wallet.address,
    privateKey: wallet.privateKey,
  };
};

// 验证地址格式
export const isValidAddress = (address: string): boolean => {
  try {
    const web3 = new Web3();
    return web3.utils.isAddress(address);
  } catch (error) {
    console.error('验证地址时出错:', error);
    return false;
  }
};

// 获取代币余额的ABI
export const TOKEN_ABI = [
  {
    constant: true,
    inputs: [{ name: '_owner', type: 'address' }],
    name: 'balanceOf',
    outputs: [{ name: 'balance', type: 'uint256' }],
    type: 'function'
  },
  {
    constant: true,
    inputs: [],
    name: 'decimals',
    outputs: [{ name: '', type: 'uint8' }],
    type: 'function'
  }
];

// 获取代币余额
// export const getTokenBalance = async (
//   web3: Web3,
//   tokenAddress: string,
//   walletAddress: string,
//   decimals: number
// ): Promise<string> => {
//   try {
//     const contract = new web3.eth.Contract(TOKEN_ABI, tokenAddress);
//     const balance = await contract.methods.balanceOf(walletAddress).call();
//     const balanceStr = (balance || '0').toString();
//     return web3.utils.fromWei(balanceStr.padEnd(decimals + 1, '0'), 'ether');
//   } catch (error) {
//     console.error('获取代币余额时出错:', error);
//     return '0';
//   }
// };

// // 获取原生代币余额
// export const getNativeBalance = async (
//   web3: Web3,
//   address: string
// ): Promise<string> => {
//   try {
//     const balance = await web3.eth.getBalance(address);
//     return web3.utils.fromWei(balance, 'ether');
//   } catch (error) {
//     console.error('获取原生代币余额时出错:', error);
//     return '0';
//   }
// };