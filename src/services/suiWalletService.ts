import store from '../store';
import { updateAsset } from '../store/slices/userSlice';
import { NETWORKS, TOKENS } from '../utils/constants';

// Sui钱包服务类
class SuiWalletService {
  private rpcUrl: string;

  constructor() {
    const networkConfig = NETWORKS.SUI;
    if (!networkConfig) {
      throw new Error('Sui网络配置未找到');
    }
    this.rpcUrl = networkConfig.rpcUrl;
  }

  // 创建Sui钱包
  createWallet(): { publicKey: string; privateKey: string } {
    // 生成32字节的随机私钥
    const randomBytes = new Uint8Array(32);
    window.crypto.getRandomValues(randomBytes);
    const privateKey = Array.from(randomBytes).map(b => b.toString(16).padStart(2, '0')).join('');
    
    // 从私钥生成公钥（简化实现）
    const publicKey = this.derivePublicKeyFromPrivateKey(privateKey);
    
    return {
      publicKey,
      privateKey
    };
  }

  // 从私钥导入Sui钱包
  importWalletFromPrivateKey(privateKey: string): { publicKey: string; privateKey: string } {
    try {
      // 验证私钥格式
      if (!/^[0-9a-fA-F]{64}$/.test(privateKey)) {
        throw new Error('无效的私钥格式');
      }
      
      const publicKey = this.derivePublicKeyFromPrivateKey(privateKey);
      
      return {
        publicKey,
        privateKey
      };
    } catch (error) {
      console.error('导入Sui钱包失败:', error);
      throw new Error('无效的Sui私钥');
    }
  }

  // 从私钥推导公钥（简化实现）
  private derivePublicKeyFromPrivateKey(privateKey: string): string {
    // 这里应该使用实际的椭圆曲线加密算法
    // 为了演示，我们使用简化的方法
    const hash = this.simpleHash(privateKey);
    return `0x${hash.substring(0, 40)}`;
  }

  // 简单的哈希函数（实际应用中应使用更安全的算法）
  private simpleHash(input: string): string {
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      const char = input.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // 转换为32位整数
    }
    return Math.abs(hash).toString(16).padStart(8, '0');
  }

  // 获取SUI余额
  async getSuiBalance(address: string): Promise<string> {
    try {
      // 地址格式校验，非法则直接返回 0，避免 Invalid params
      if (!this.isValidAddress(address)) {
        console.warn('无效的 Sui 地址，跳过查询:', address);
        return '0';
      }
      // 模拟API调用获取余额
      const response = await fetch(`${this.rpcUrl}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'suix_getBalance',
          params: [{ owner: address }]
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error.message);
      }

      // 转换余额（从MIST到SUI，1 SUI = 10^9 MIST）
      const balance = data.result?.totalBalance || data.result?.coinObjectCount || '0';
      return (parseInt(balance) / 1000000000).toString();
    } catch (error) {
      console.error('获取SUI余额失败:', error);
      return '0';
    }
  }

  // 获取代币余额
  async getTokenBalance(
    walletAddress: string,
    tokenAddress: string,
    decimals: number
  ): Promise<string> {
    try {
      if (!this.isValidAddress(walletAddress)) {
        console.warn('无效的 Sui 地址，跳过代币余额查询:', walletAddress);
        return '0';
      }
      const response = await fetch(`${this.rpcUrl}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'suix_getBalance',
          params: [{ owner: walletAddress, coinType: tokenAddress }]
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error.message);
      }

      const balance = data.result?.totalBalance || '0';
      return (parseInt(balance) / Math.pow(10, decimals)).toString();
    } catch (error) {
      console.error('获取代币余额失败:', error);
      return '0';
    }
  }

  // 获取Sui钱包所有资产余额
  async fetchWalletBalances(): Promise<void> {
    try {
      const selectedWallet = store.getState().user.selectedWallet;

      if (!selectedWallet) {
        console.error('未选择钱包');
        return;
      }

      console.log('开始获取Sui网络资产余额');

      // 获取SUI余额
      const suiBalance = await this.getSuiBalance(selectedWallet.address);
      
      // 获取SUI价格
      let suiPrice = '0';
      try {
        const { getTokenPrice } = await import('./price');
        const tokenPrice = await getTokenPrice('SUI', 'SUI' as any);
        suiPrice = tokenPrice > 0 ? tokenPrice.toString() : '0';
        console.log(`💰 获取 SUI 价格: $${suiPrice}`);
      } catch (error) {
        console.warn(`获取 SUI 价格失败:`, error);
      }
      
      // 更新Redux中的SUI余额
      store.dispatch(updateAsset({
        symbol: 'SUI',
        name: 'Sui',
        balance: suiBalance,
        price: suiPrice,
        network: 'SUI',
        contractAddress: 'native',
        decimals: 9
      }));

      console.log('SUI余额:', suiBalance);

      // 获取Sui代币列表
      const suiTokens = Object.values(TOKENS).filter(token => 
        typeof token === 'object' && 
        token !== null && 
        'network' in token && 
        token.network === 'SUI' && 
        token.address !== 'native'
      );

      // 获取代币余额
      for (const token of suiTokens) {
        if (typeof token === 'object' && token !== null) {
          const { symbol, address, decimals } = token as { 
            symbol: string; 
            address: string; 
            decimals: number;
            name?: string;
          };
          
          const tokenBalance = await this.getTokenBalance(
            selectedWallet.address,
            address,
            decimals
          );
          
          // 获取代币价格
          let tokenPrice = '0';
          try {
            const { getTokenPrice } = await import('./price');
            const price = await getTokenPrice(symbol, 'SUI' as any);
            tokenPrice = price > 0 ? price.toString() : '0';
            console.log(`💰 获取 ${symbol} 价格: $${tokenPrice}`);
          } catch (error) {
            console.warn(`获取 ${symbol} 价格失败:`, error);
          }
          
          // 更新Redux中的代币余额
          store.dispatch(updateAsset({
            symbol,
            name: symbol,
            balance: tokenBalance,
            price: tokenPrice,
            network: 'SUI',
            contractAddress: address,
            decimals
          }));
          
          console.log(`${symbol}余额:`, tokenBalance);
        }
      }

      console.log('Sui网络资产余额获取完成');
    } catch (error) {
      console.error('获取Sui钱包余额失败:', error);
      throw error;
    }
  }

  // 验证Sui地址是否有效
  isValidAddress(address: string): boolean {
    try {
      // Sui地址格式验证
      return /^0x[a-fA-F0-9]{64}$/.test(address);
    } catch {
      return false;
    }
  }

  // 发送SUI交易
  async sendTransaction(
    fromAddress: string,
    toAddress: string,
    amount: string,
    _privateKey: string
  ): Promise<string> {
    try {
      // 这里应该实现实际的交易发送逻辑
      // 包括交易构建、签名和广播
      console.log(`从 ${fromAddress} 发送 ${amount} SUI 到 ${toAddress}`);
      
      // 模拟交易哈希
      const txHash = `sui_tx_${Date.now().toString(16)}_${Math.random().toString(16).substring(2, 8)}`;
      
      return txHash;
    } catch (error) {
      console.error('发送SUI交易失败:', error);
      throw error;
    }
  }
}

// 创建单例实例
const suiWalletService = new SuiWalletService();

// 导出函数
export const createSuiWallet = () => suiWalletService.createWallet();
export const importSuiWalletFromPrivateKey = (privateKey: string) => 
  suiWalletService.importWalletFromPrivateKey(privateKey);
export const getSuiBalance = (address: string) => suiWalletService.getSuiBalance(address);
export const getSuiTokenBalance = (walletAddress: string, tokenAddress: string, decimals: number) => 
  suiWalletService.getTokenBalance(walletAddress, tokenAddress, decimals);
export const fetchSuiWalletBalances = () => suiWalletService.fetchWalletBalances();
export const isValidSuiAddress = (address: string) => suiWalletService.isValidAddress(address);
export const sendSuiTransaction = (fromAddress: string, toAddress: string, amount: string, privateKey: string) => 
  suiWalletService.sendTransaction(fromAddress, toAddress, amount, privateKey);

export default suiWalletService;
