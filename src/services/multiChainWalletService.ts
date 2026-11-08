import { createWallet as createEVMWallet } from '../utils/web3';
import { ethers } from 'ethers';
import { createSolanaWallet, importSolanaWalletFromPrivateKey } from './solanaWalletService';
import { createBTCWallet, importBTCWalletFromPrivateKey } from './btcWalletService';
import { createSuiWallet, importSuiWalletFromPrivateKey } from './suiWalletService';
import { NETWORKS } from '../utils/constants';
import { createCustomWallet, getWallets } from '../api/auth';
import { WalletInfo } from '../types/auth';

export interface MultiChainWallet {
  id: string;
  name: string;
  networks: {
    [networkId: string]: {
      address: string;
      privateKey: string;
      publicKey?: string;
    };
  };
  createdAt: number;
}

export interface CreateWalletParams {
  name: string;
  networks: string[];
  username: string; // 添加用户名参数
}

export interface ImportWalletParams {
  name: string;
  network: string;
  privateKey: string;
  username: string; // 添加用户名参数
}

// 多链钱包服务类
class MultiChainWalletService {
  private wallets: Map<string, MultiChainWallet> = new Map();

  constructor() {
    // 不再从localStorage加载钱包，改为从users.json加载
    // this.loadWalletsFromStorage();
  }

  // 从助记词创建钱包
  async createWalletFromMnemonic(networkId: string, mnemonic: string, index: number): Promise<{ address: string; privateKey: string; publicKey?: string }> {
    // 这里应该调用后端的助记词钱包生成API
    try {
      const response = await fetch('http://localhost:3003/api/generate-wallet-from-mnemonic', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mnemonic,
          networkType: networkId,
          index
        })
      });

      if (!response.ok) {
        throw new Error(`生成钱包失败: ${response.statusText}`);
      }

      const walletData = await response.json();
      return {
        address: walletData.address,
        privateKey: walletData.privateKey,
        publicKey: walletData.address
      };
    } catch (error) {
      console.error('从助记词创建钱包失败:', error);
      // 如果API调用失败，回退到原来的方法
      return await this.createWalletForNetwork(networkId);
    }
  }

  // 创建多链钱包
  async createMultiChainWallet(params: CreateWalletParams, mnemonic?: string): Promise<MultiChainWallet> {
    const walletId = this.generateWalletId();
    const networks: { [networkId: string]: { address: string; privateKey: string; publicKey?: string } } = {};
    const createdWallets: WalletInfo[] = []; // 存储创建的钱包信息

    // 如果没有提供助记词，生成一个新的
    let finalMnemonic = mnemonic;
    if (!finalMnemonic) {
      // 这里应该调用助记词生成函数，暂时使用模拟
      finalMnemonic = 'abandon ability able about above absent absorb abstract absurd abuse access accident';
    }

    // 为每个网络创建钱包（使用助记词）
    for (let i = 0; i < params.networks.length; i++) {
      const networkId = params.networks[i];
      try {
        const networkWallet = await this.createWalletFromMnemonic(networkId, finalMnemonic, i);
        networks[networkId] = networkWallet;

        // 为每个网络创建单独的钱包记录并保存到users.json
        const walletName = `${params.name}_${networkId}`;
        const walletInfo: WalletInfo = {
          name: walletName,
          address: networkWallet.address,
          privateKey: networkWallet.privateKey
        };

        // 调用API保存钱包到users.json
        try {
          await createCustomWallet(params.username, walletInfo);
          console.log(`钱包 ${walletName} 已保存到用户 ${params.username} 的账户中`);
        } catch (apiError) {
          console.warn(`保存钱包 ${walletName} 到服务器失败:`, apiError);
          // 继续执行，不中断整个流程
        }

        createdWallets.push(walletInfo);
      } catch (error) {
        console.error(`创建 ${networkId} 网络钱包失败:`, error);
        // 继续创建其他网络的钱包
      }
    }

    const wallet: MultiChainWallet = {
      id: walletId,
      name: params.name,
      networks,
      createdAt: Date.now()
    };

    // 不再保存到localStorage，只保存到users.json
    // this.wallets.set(walletId, wallet);
    // this.saveWalletsToStorage();

    return wallet;
  }

  // 为特定网络创建钱包
  private async createWalletForNetwork(networkId: string): Promise<{ address: string; privateKey: string; publicKey?: string }> {
    const upperNetworkId = networkId.toUpperCase();

    switch (upperNetworkId) {
      case 'SOLANA': {
        const wallet = createSolanaWallet();
        return { address: wallet.publicKey, privateKey: wallet.privateKey, publicKey: wallet.publicKey };
      }
      case 'BITCOIN': {
        const wallet = createBTCWallet();
        return { address: wallet.publicKey, privateKey: wallet.privateKey, publicKey: wallet.publicKey };
      }
      case 'SUI': {
        const wallet = createSuiWallet();
        return { address: wallet.publicKey, privateKey: wallet.privateKey, publicKey: wallet.publicKey };
      }
      default:
        // EVM兼容网络
        return createEVMWallet();
    }
  }

  // 导入钱包
  async importWallet(params: ImportWalletParams): Promise<MultiChainWallet> {
    const walletId = this.generateWalletId();
    
    try {
      const networkWallet = await this.importWalletForNetwork(params.network, params.privateKey);
      
      // 保存导入的钱包到users.json
      const walletName = `${params.name}_${params.network}`;
      const walletInfo: WalletInfo = {
        name: walletName,
        address: networkWallet.address,
        privateKey: networkWallet.privateKey
      };

      await createCustomWallet(params.username, walletInfo);
      
      const wallet: MultiChainWallet = {
        id: walletId,
        name: params.name,
        networks: {
          [params.network]: networkWallet
        },
        createdAt: Date.now()
      };

      // 不再保存到localStorage，只保存到users.json
      // this.wallets.set(walletId, wallet);
      // this.saveWalletsToStorage();

      return wallet;
    } catch (error) {
      console.error('导入钱包失败:', error);
      throw error;
    }
  }

  // 为特定网络导入钱包
  private async importWalletForNetwork(networkId: string, privateKey: string): Promise<{ address: string; privateKey: string; publicKey?: string }> {
    const upperNetworkId = networkId.toUpperCase();

    switch (upperNetworkId) {
      case 'SOLANA': {
        const wallet = importSolanaWalletFromPrivateKey(privateKey);
        return { address: wallet.publicKey, privateKey: wallet.privateKey, publicKey: wallet.publicKey };
      }
      case 'BITCOIN': {
        const wallet = importBTCWalletFromPrivateKey(privateKey);
        return { address: wallet.publicKey, privateKey: wallet.privateKey, publicKey: wallet.publicKey };
      }
      case 'SUI': {
        const wallet = importSuiWalletFromPrivateKey(privateKey);
        return { address: wallet.publicKey, privateKey: wallet.privateKey, publicKey: wallet.publicKey };
      }
      default:
        // EVM兼容网络
        {
          // 规范化私钥，支持带/不带0x
          const normalizedPk = privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
          let wallet: ethers.Wallet;
          try {
            wallet = new ethers.Wallet(normalizedPk);
          } catch (e) {
            throw new Error('无效的EVM私钥');
          }
          return { address: wallet.address, privateKey: wallet.privateKey };
        }
    }
  }

  private inferNetwork(wallet: WalletInfo): string {
    const known = Object.keys(NETWORKS);
    const name = String(wallet.name || '');
    const parts = name.split('_');
    if (parts.length >= 2) {
      const suffix = parts.slice(1).join('_').toUpperCase();
      if (known.includes(suffix) || suffix === 'BNB') return suffix === 'BNB' ? 'BSC' : suffix;
    }
    const address = String(wallet.address || '');
    if (/^0x[0-9a-fA-F]{40}$/.test(address)) return 'ETHEREUM';
    if (/^0x[0-9a-fA-F]{64}$/.test(address)) return 'SUI';
    if (/^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,}$/.test(address)) return 'BITCOIN';
    return 'SOLANA';
  }

  private displayName(wallet: WalletInfo, networkId: string): string {
    const name = String(wallet.name || '').trim() || 'Wallet';
    const suffix = `_${networkId}`;
    if (name.toUpperCase().endsWith(suffix.toUpperCase())) {
      return name.slice(0, name.length - suffix.length) || name;
    }
    return name;
  }

  // 获取所有钱包（扩展走本地存储，网页走服务端）
  async getAllWallets(username: string): Promise<MultiChainWallet[]> {
    try {
      const wallets = await getWallets(username);
      const walletGroups: { [name: string]: MultiChainWallet } = {};

      wallets.forEach((wallet, index) => {
        const networkName = this.inferNetwork(wallet);
        const walletName = this.displayName(wallet, networkName);
        const groupKey = walletName || `wallet_${index}`;

        if (!walletGroups[groupKey]) {
          walletGroups[groupKey] = {
            id: `wallet_${groupKey}_${index}`,
            name: groupKey,
            networks: {},
            createdAt: Date.now()
          };
        }

        const networkKey = walletGroups[groupKey].networks[networkName] ? `${networkName}_${index}` : networkName;
        walletGroups[groupKey].networks[networkKey] = {
          address: wallet.address,
          privateKey: wallet.privateKey,
          publicKey: wallet.address
        };
      });

      return Object.values(walletGroups);
    } catch (error) {
      console.error('加载钱包失败:', error);
      return [];
    }
  }

  // 根据ID获取钱包
  getWalletById(walletId: string): MultiChainWallet | undefined {
    return this.wallets.get(walletId);
  }

  // 获取钱包在特定网络的地址
  getWalletAddress(walletId: string, networkId: string): string | undefined {
    const wallet = this.wallets.get(walletId);
    return wallet?.networks[networkId]?.address;
  }

  // 获取钱包在特定网络的私钥
  getWalletPrivateKey(walletId: string, networkId: string): string | undefined {
    const wallet = this.wallets.get(walletId);
    return wallet?.networks[networkId]?.privateKey;
  }

  // 添加网络到现有钱包
  async addNetworkToWallet(walletId: string, networkId: string): Promise<boolean> {
    const wallet = this.wallets.get(walletId);
    if (!wallet) {
      return false;
    }

    if (wallet.networks[networkId]) {
      return true; // 网络已存在
    }

    try {
      const networkWallet = await this.createWalletForNetwork(networkId);
      wallet.networks[networkId] = networkWallet;
      // 不再保存到localStorage
      return true;
    } catch (error) {
      console.error(`添加 ${networkId} 网络到钱包失败:`, error);
      return false;
    }
  }

  // 删除钱包
  deleteWallet(walletId: string): boolean {
    const deleted = this.wallets.delete(walletId);
    // 不再保存到localStorage
    return deleted;
  }

  // 更新钱包名称
  updateWalletName(walletId: string, newName: string): boolean {
    const wallet = this.wallets.get(walletId);
    if (wallet) {
      wallet.name = newName;
      // 不再保存到localStorage
      return true;
    }
    return false;
  }

  // 获取支持的网络列表
  getSupportedNetworks(): string[] {
    return Object.keys(NETWORKS);
  }

  // 获取网络信息
  getNetworkInfo(networkId: string) {
    return NETWORKS[networkId as keyof typeof NETWORKS];
  }

  // 生成钱包ID
  private generateWalletId(): string {
    return `wallet_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
  }

  // 已移除localStorage相关方法，现在只使用users.json存储

  // 验证网络是否支持
  isNetworkSupported(networkId: string): boolean {
    return networkId.toUpperCase() in NETWORKS;
  }

  // 获取钱包的网络列表
  getWalletNetworks(walletId: string): string[] {
    const wallet = this.wallets.get(walletId);
    return wallet ? Object.keys(wallet.networks) : [];
  }

  // 检查钱包是否包含特定网络
  hasNetwork(walletId: string, networkId: string): boolean {
    const wallet = this.wallets.get(walletId);
    return wallet ? networkId in wallet.networks : false;
  }
}

// 创建单例实例
const multiChainWalletService = new MultiChainWalletService();

export default multiChainWalletService;

// 导出便捷函数
export const createMultiChainWallet = (params: CreateWalletParams) => 
  multiChainWalletService.createMultiChainWallet(params);

export const importWallet = (params: ImportWalletParams) => 
  multiChainWalletService.importWallet(params);

export const getAllWallets = (username: string) => multiChainWalletService.getAllWallets(username);

export const getWalletById = (walletId: string) => 
  multiChainWalletService.getWalletById(walletId);

export const getWalletAddress = (walletId: string, networkId: string) => 
  multiChainWalletService.getWalletAddress(walletId, networkId);

export const addNetworkToWallet = (walletId: string, networkId: string) => 
  multiChainWalletService.addNetworkToWallet(walletId, networkId);

export const getSupportedNetworks = () => multiChainWalletService.getSupportedNetworks();
