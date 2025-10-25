import { ethers } from 'ethers';
import { WalletInfo } from '../types/auth';
import axios, { AxiosError } from 'axios';
import  store  from '../store';
import { setUser, setSelectedWallet } from '../store/slices/userSlice';
import { SERVER_CONFIG } from '../config/server';

const API_BASE_URL = SERVER_CONFIG.getApiBaseUrl();

// 用于日志记录的辅助函数
const logDebug = (action: string, data: Record<string, unknown>) => {
  console.log(`[${new Date().toISOString()}] ${action}:`, data);
};

// 检查网络连接
const checkNetworkConnection = async (): Promise<boolean> => {
  try {
    // 尝试访问一个简单的端点来检查网络连接
    const response = await axios.get(`${API_BASE_URL}/api/health`, { 
      timeout: 5000 
    });
    return response.status === 200;
  } catch (error) {
    console.error('网络连接检查失败:', error);
    return false;
  }
};

export const register = async (username: string, password: string, mnemonic?: string): Promise<{ success: boolean; mnemonic?: string; walletCount?: number }> => {
  logDebug('Registering user', { username, hasMnemonic: !!mnemonic });

  try {
    const response = await axios.post(`${API_BASE_URL}/api/register`, { 
      username, 
      password,
      mnemonic
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });
    
    if (response.status === 201) {
      logDebug('Registration successful', { username, walletCount: response.data.walletCount });
      return {
        success: true,
        mnemonic: response.data.mnemonic,
        walletCount: response.data.walletCount
      };
    }
    throw new Error('Registration failed with status: ' + response.status);
  } catch (error: unknown) {
    const axiosError = error as AxiosError;
    logDebug('Registration failed', { 
      username, 
      error: axiosError.response?.data || axiosError.message
    });
    throw new Error((axiosError.response?.data as { error: string })?.error || 'Registration failed');
  }
};

export const login = async (username: string, password: string): Promise<boolean> => {
  logDebug('Login attempt', { username });

  // 首先检查网络连接
  const isConnected = await checkNetworkConnection();
  if (!isConnected) {
    throw new Error('无法连接到服务器，请检查网络连接');
  }

  try {
    const response = await axios.post(`${API_BASE_URL}/api/login`, { 
      username, 
      password 
    }, {
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 10000 // 10秒超时
    });

    // 设置用户信息
    store.dispatch(setUser({ username }));

    // 获取用户的钱包列表
    try {
      const wallets = await getWallets(username);
      if (wallets && wallets.length > 0) {
        // 如果有首选钱包，使用首选钱包，否则使用第一个钱包
        const defaultWallet = response.data.preferredWallet || wallets[0];
        store.dispatch(setSelectedWallet(defaultWallet));
      }
    } catch (walletError) {
      console.error('获取钱包列表失败:', walletError);
    }

    logDebug('Login successful', { username });
    return true;
  } catch (error: unknown) {
    const axiosError = error as AxiosError;
    logDebug('Login failed', { 
      username, 
      error: axiosError.response?.data || axiosError.message
    });
    throw new Error((axiosError.response?.data as { error: string })?.error || 'Login failed');
  }
};

export const getWallets = async (username: string): Promise<WalletInfo[]> => {
  logDebug('Getting wallets', { username });

  try {
    const response = await axios.get(`${API_BASE_URL}/api/wallets/${username}`, {
      headers: {
        'Content-Type': 'application/json'
      }
    });
    
    console.log('🔍 从服务器获取的钱包数据:', response.data);
    console.log('🔍 钱包数量:', response.data.length);
    response.data.forEach((wallet: WalletInfo, index: number) => {
      console.log(`🔍 钱包 ${index + 1}:`, {
        name: wallet.name,
        address: wallet.address,
        hasPrivateKey: !!wallet.privateKey,
        privateKeyLength: wallet.privateKey ? wallet.privateKey.length : 0
      });
    });
    
    return response.data;
  } catch (error: unknown) {
    const axiosError = error as AxiosError;
    logDebug('Get wallets failed', { username, error: axiosError.response?.data || axiosError.message });
    throw new Error((axiosError.response?.data as { error: string })?.error || 'Failed to get wallets');
  }
};

export const createWallet = async (username: string, walletName: string): Promise<WalletInfo> => {
  logDebug('Creating wallet', { username, walletName });

  try {
    // 使用ethers生成新的Web3钱包
    const wallet = ethers.Wallet.createRandom();
    
    // 创建新钱包对象
    const newWallet: WalletInfo = {
      name: walletName,
      address: wallet.address,
      privateKey: wallet.privateKey
    };

    // 保存到服务器
    const response = await axios.post(
      `${API_BASE_URL}/api/wallets/${username}`, 
      { wallet: newWallet },
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    // 如果还没有选中的钱包，将新创建的钱包设置为当前钱包
    const currentWallet = store.getState().user.selectedWallet;
    if (!currentWallet) {
      store.dispatch(setSelectedWallet(newWallet));
    }

    logDebug('Wallet created successfully', { 
      username, 
      walletName, 
      address: newWallet.address 
    });
    
    return response.data;
  } catch (error: unknown) {
    const axiosError = error as AxiosError;
    logDebug('Create wallet failed', { 
      username, 
      walletName, 
      error: axiosError.response?.data || axiosError.message
    });
    throw new Error((axiosError.response?.data as { error: string })?.error || 'Failed to create wallet');
  }
};

// 创建自定义钱包（支持指定私钥和地址）
export const createCustomWallet = async (username: string, walletInfo: WalletInfo): Promise<WalletInfo> => {
  logDebug('Creating custom wallet', { username, walletName: walletInfo.name });

  try {
    // 保存到服务器
    const response = await axios.post(
      `${API_BASE_URL}/api/wallets/${username}`, 
      { wallet: walletInfo },
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    logDebug('Custom wallet created successfully', { 
      username, 
      walletName: walletInfo.name, 
      address: walletInfo.address 
    });
    
    return response.data;
  } catch (error: unknown) {
    const axiosError = error as AxiosError;
    logDebug('Create custom wallet failed', { 
      username, 
      walletName: walletInfo.name, 
      error: axiosError.response?.data || axiosError.message
    });
    throw new Error((axiosError.response?.data as { error: string })?.error || 'Failed to create custom wallet');
  }
};

export const changePassword = async (username: string, currentPassword: string, newPassword: string): Promise<void> => {
  logDebug('Changing password', { username });

  try {
    const response = await axios.post(`${API_BASE_URL}/api/auth/change-password`, {
      username,
      currentPassword,
      newPassword
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });

    if (response.status !== 200) {
      throw new Error('修改密码失败');
    }
  } catch (error: unknown) {
    const axiosError = error as AxiosError;
    logDebug('Change password failed', {
      username,
      error: axiosError.response?.data || axiosError.message
    });
    throw new Error((axiosError.response?.data as { error: string })?.error || '修改密码失败');
  }
};

export const importWallet = async (username: string, walletName: string, privateKey: string): Promise<WalletInfo> => {
  logDebug('Importing wallet', { username, walletName });

  try {
    // 验证私钥格式
    if (!privateKey.startsWith('0x')) {
      privateKey = '0x' + privateKey;
    }

    // 使用私钥创建钱包实例
    let wallet: ethers.Wallet;
    try {
      wallet = new ethers.Wallet(privateKey);
    } catch {
      throw new Error('Invalid private key format');
    }
    
    // 创建导入钱包对象
    const importedWallet: WalletInfo = {
      name: walletName,
      address: wallet.address,
      privateKey: wallet.privateKey
    };

    // 保存到服务器
    const response = await axios.post(
      `${API_BASE_URL}/api/wallets/${username}/import`, 
      { wallet: importedWallet },
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    // 如果还没有选中的钱包，将导入的钱包设置为当前钱包
    const currentWallet = store.getState().user.selectedWallet;
    if (!currentWallet) {
      store.dispatch(setSelectedWallet(importedWallet));
    }

    logDebug('Wallet imported successfully', { 
      username, 
      walletName, 
      address: importedWallet.address 
    });
    
    return response.data;
  } catch (error: unknown) {
    const axiosError = error as AxiosError;
    logDebug('Import wallet failed', { 
      username, 
      walletName, 
      error: axiosError.response?.data || axiosError.message
    });
    
    if (axiosError.message === 'Invalid private key format') {
      throw axiosError;
    }
    
    throw new Error((axiosError.response?.data as { error: string })?.error || 'Failed to import wallet');
  }
};

export const recoverWallets = async (username: string, mnemonic: string): Promise<{ success: boolean; wallets?: WalletInfo[]; walletCount?: number }> => {
  logDebug('Recovering wallets', { username, hasMnemonic: !!mnemonic });

  try {
    const response = await axios.post(`${API_BASE_URL}/api/recover-wallets`, { 
      username, 
      mnemonic 
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });
    
    if (response.status === 200) {
      logDebug('Wallets recovered successfully', { username, walletCount: response.data.walletCount });
      return {
        success: true,
        wallets: response.data.wallets,
        walletCount: response.data.walletCount
      };
    }
    throw new Error('Wallet recovery failed with status: ' + response.status);
  } catch (error: unknown) {
    const axiosError = error as AxiosError;
    logDebug('Wallet recovery failed', { 
      username, 
      error: axiosError.response?.data || axiosError.message
    });
    throw new Error((axiosError.response?.data as { error: string })?.error || 'Wallet recovery failed');
  }
};