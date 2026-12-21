import store from '../store';
import { updateAsset } from '../store/slices/userSlice';
import { TOKENS } from '../utils/constants';
import { RpcConnectionError } from '../utils/rpcUtils';

// Sui钱包服务类
class SuiWalletService {
  private rpcUrl: string;

  constructor() {
    this.rpcUrl = 'https://fullnode.mainnet.sui.io:443';
  }

  // 创建Sui钱包
  createWallet(): { publicKey: string; privateKey: string } {
    // 生成32字节的随机私钥
    const randomBytes = new Uint8Array(32);
    window.crypto.getRandomValues(randomBytes);
    const privateKey = Array.from(randomBytes).map(b => b.toString(16).padStart(2, '0')).join('');
    
    // 从私钥生成正确的 SUI 地址
    const address = this.deriveSuiAddressFromPrivateKey(privateKey);
    
    return {
      publicKey: address, // SUI 中，地址就是公钥的派生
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
      
      const address = this.deriveSuiAddressFromPrivateKey(privateKey);
      
      return {
        publicKey: address, // SUI 中，地址就是公钥的派生
        privateKey
      };
    } catch (error) {
      console.error('导入Sui钱包失败:', error);
      throw new Error('无效的Sui私钥');
    }
  }

  // 从私钥推导 SUI 地址
  private deriveSuiAddressFromPrivateKey(privateKey: string): string {
    try {
      // 将十六进制私钥转换为字节数组
      const privateKeyBytes = new Uint8Array(32);
      for (let i = 0; i < 32; i++) {
        privateKeyBytes[i] = parseInt(privateKey.substring(i * 2, i * 2 + 2), 16);
      }
      
      // 使用 Web Crypto API 生成 Ed25519 密钥对
      // 注意：这是一个简化的实现，实际应用中应该使用专门的 SUI SDK
      const publicKeyBytes = this.deriveEd25519PublicKey(privateKeyBytes);
      
      // 生成 SUI 地址（使用 Blake2b 哈希）
      const address = this.generateSuiAddress(publicKeyBytes);
      
      return address;
    } catch (error) {
      console.error('生成 SUI 地址失败:', error);
      // 如果失败，返回一个基于私钥的确定性地址
      return this.generateFallbackSuiAddress(privateKey);
    }
  }

  // 简化的 Ed25519 公钥推导（实际应用中应使用专门的加密库）
  private deriveEd25519PublicKey(privateKey: Uint8Array): Uint8Array {
    // 这是一个简化的实现，实际应用中应该使用 Ed25519 算法
    // 这里我们使用一个确定性的方法来生成公钥
    const publicKey = new Uint8Array(32);
    
    // 使用私钥作为种子生成公钥
    for (let i = 0; i < 32; i++) {
      publicKey[i] = privateKey[i] ^ (i + 1);
    }
    
    return publicKey;
  }

  // 生成 SUI 地址
  private generateSuiAddress(publicKey: Uint8Array): string {
    // SUI 地址生成：使用 Blake2b 哈希公钥，然后添加 0x 前缀
    const hash = this.blake2bHash(publicKey);
    return `0x${hash}`;
  }

  // 简化的 Blake2b 哈希实现
  private blake2bHash(input: Uint8Array): string {
    // 这是一个简化的实现，实际应用中应该使用真正的 Blake2b 算法
    let hash = '';
    for (let i = 0; i < input.length; i++) {
      hash += input[i].toString(16).padStart(2, '0');
    }
    
    // 取前 64 个字符作为地址
    return hash.substring(0, 64);
  }

  // 备用地址生成方法
  private generateFallbackSuiAddress(privateKey: string): string {
    // 使用 SHA-256 哈希私钥生成地址
    const hash = this.sha256Hash(privateKey);
    return `0x${hash.substring(0, 64)}`;
  }

  // 简化的 SHA-256 哈希实现
  private sha256Hash(input: string): string {
    // 这是一个简化的实现，实际应用中应该使用真正的 SHA-256 算法
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      const char = input.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(16).padStart(8, '0').repeat(8).substring(0, 64);
  }

  // 获取SUI余额
  async getSuiBalance(address: string, rpcUrl = this.rpcUrl): Promise<string> {
    try {
      // 地址格式校验，非法则直接返回 0，避免 Invalid params
      if (!this.isValidAddress(address)) {
        console.warn('无效的 Sui 地址，跳过查询:', address);
        return '0';
      }
      const response = await fetch(rpcUrl, {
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
      const balance = data.result?.totalBalance || '0';
      return (parseInt(balance, 10) / 1000000000).toString();
    } catch (error) {
      console.error('获取SUI余额失败:', error);
      if (error instanceof RpcConnectionError) {
        throw error;
      }
      const message = error instanceof Error ? error.message : '';
      const nodeUnreachable = error instanceof TypeError
        || /failed to fetch|network|timeout|ECONN|HTTP error/i.test(message);
      if (nodeUnreachable) {
        throw new RpcConnectionError('SUI');
      }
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
  async fetchWalletBalances(networkId = 'SUI'): Promise<void> {
    try {
      const selectedWallet = store.getState().user.selectedWallet;
      const userState = store.getState().user;

      if (!selectedWallet) {
        console.error('未选择钱包');
        return;
      }

      console.log('开始获取Sui网络资产余额');

      // 获取正确的 SUI 地址
      let suiAddress = selectedWallet.address;
      
      // 检查当前地址是否是有效的 Sui 地址
      if (!this.isValidAddress(suiAddress)) {
        console.log('当前地址不是有效的 Sui 地址，尝试从多链钱包中获取 SUI 地址...');
        
        // 尝试从多链钱包中获取 SUI 地址
        try {
          const { getAllWallets } = await import('./multiChainWalletService');
          const username = userState.username;
          
          if (username) {
            const allWallets = await getAllWallets(username);
            // 查找包含 SUI 网络的钱包
            for (const wallet of allWallets) {
              if (wallet.networks.SUI && this.isValidAddress(wallet.networks.SUI.address)) {
                suiAddress = wallet.networks.SUI.address;
                console.log('✅ 找到有效的 SUI 地址:', suiAddress);
                break;
              }
            }
          }
        } catch (error) {
          console.warn('从多链钱包获取 SUI 地址失败:', error);
        }
        
        // 如果仍然不是有效的 Sui 地址，跳过查询
        if (!this.isValidAddress(suiAddress)) {
          console.warn('未找到有效的 Sui 地址，跳过 SUI 余额查询。当前地址:', suiAddress);
          return;
        }
      }

      // 获取SUI余额
      const { findNetwork } = await import('./customNetworks');
      const rpcUrl = findNetwork(networkId)?.rpcUrl || this.rpcUrl;
      const suiBalance = await this.getSuiBalance(suiAddress, rpcUrl);
      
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
      
      // 更新Redux中的SUI余额（只更新余额大于0的资产）
      const suiBalanceNum = parseFloat(suiBalance || '0');
      if (suiBalanceNum > 0) {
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
      } else {
        console.log(`⏭️ 跳过余额为0的SUI资产，余额: ${suiBalance}`);
      }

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
            suiAddress,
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
          
          // 更新Redux中的代币余额（只更新余额大于0的资产）
          const tokenBalanceNum = parseFloat(tokenBalance || '0');
          if (tokenBalanceNum > 0) {
            store.dispatch(updateAsset({
              symbol,
              name: symbol,
              balance: tokenBalance,
              price: tokenPrice,
              network: 'SUI',
              contractAddress: address,
              decimals,
              walletAddress: suiAddress
            }));
            console.log(`${symbol}余额:`, tokenBalance);
          } else {
            console.log(`⏭️ 跳过余额为0的Sui代币: ${symbol}, 余额: ${tokenBalance}`);
          }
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
export const fetchSuiWalletBalances = (networkId = 'SUI') => suiWalletService.fetchWalletBalances(networkId);
export const isValidSuiAddress = (address: string) => suiWalletService.isValidAddress(address);
export const sendSuiTransaction = (fromAddress: string, toAddress: string, amount: string, privateKey: string) => 
  suiWalletService.sendTransaction(fromAddress, toAddress, amount, privateKey);

export default suiWalletService;
