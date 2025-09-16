import { createWallet as createEVMWallet } from '../utils/web3';
import { createSolanaWallet, importSolanaWalletFromPrivateKey } from './solanaWalletService';
import { createBTCWallet, importBTCWalletFromPrivateKey } from './btcWalletService';
import { createSuiWallet, importSuiWalletFromPrivateKey } from './suiWalletService';
import { NETWORKS } from '../utils/constants';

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
}

export interface ImportWalletParams {
  name: string;
  network: string;
  privateKey: string;
}

// 多链钱包服务类
class MultiChainWalletService {
  private wallets: Map<string, MultiChainWallet> = new Map();

  constructor() {
    this.loadWalletsFromStorage();
  }

  // 创建多链钱包
  async createMultiChainWallet(params: CreateWalletParams): Promise<MultiChainWallet> {
    const walletId = this.generateWalletId();
    const networks: { [networkId: string]: { address: string; privateKey: string; publicKey?: string } } = {};

    // 为每个网络创建钱包
    for (const networkId of params.networks) {
      try {
        const networkWallet = await this.createWalletForNetwork(networkId);
        networks[networkId] = networkWallet;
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

    this.wallets.set(walletId, wallet);
    this.saveWalletsToStorage();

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
      
      const wallet: MultiChainWallet = {
        id: walletId,
        name: params.name,
        networks: {
          [params.network]: networkWallet
        },
        createdAt: Date.now()
      };

      this.wallets.set(walletId, wallet);
      this.saveWalletsToStorage();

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
        return createEVMWallet(); // 这里需要实现EVM钱包导入
    }
  }

  // 获取所有钱包
  getAllWallets(): MultiChainWallet[] {
    return Array.from(this.wallets.values());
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
      this.saveWalletsToStorage();
      return true;
    } catch (error) {
      console.error(`添加 ${networkId} 网络到钱包失败:`, error);
      return false;
    }
  }

  // 删除钱包
  deleteWallet(walletId: string): boolean {
    const deleted = this.wallets.delete(walletId);
    if (deleted) {
      this.saveWalletsToStorage();
    }
    return deleted;
  }

  // 更新钱包名称
  updateWalletName(walletId: string, newName: string): boolean {
    const wallet = this.wallets.get(walletId);
    if (wallet) {
      wallet.name = newName;
      this.saveWalletsToStorage();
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

  // 从本地存储加载钱包
  private loadWalletsFromStorage(): void {
    try {
      const stored = localStorage.getItem('multiChainWallets');
      if (stored) {
        const wallets = JSON.parse(stored);
        this.wallets = new Map(wallets);
      }
    } catch (error) {
      console.error('加载钱包失败:', error);
    }
  }

  // 保存钱包到本地存储
  private saveWalletsToStorage(): void {
    try {
      const walletsArray = Array.from(this.wallets.entries());
      localStorage.setItem('multiChainWallets', JSON.stringify(walletsArray));
    } catch (error) {
      console.error('保存钱包失败:', error);
    }
  }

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

export const getAllWallets = () => multiChainWalletService.getAllWallets();

export const getWalletById = (walletId: string) => 
  multiChainWalletService.getWalletById(walletId);

export const getWalletAddress = (walletId: string, networkId: string) => 
  multiChainWalletService.getWalletAddress(walletId, networkId);

export const addNetworkToWallet = (walletId: string, networkId: string) => 
  multiChainWalletService.addNetworkToWallet(walletId, networkId);

export const getSupportedNetworks = () => multiChainWalletService.getSupportedNetworks();
