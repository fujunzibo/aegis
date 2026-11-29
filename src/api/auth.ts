import { ethers } from 'ethers';
import { WalletInfo } from '../types/auth';
import axios, { AxiosError } from 'axios';
import  store  from '../store';
import { setUser, setSelectedWallet } from '../store/slices/userSlice';
import { SERVER_CONFIG } from '../config/server';
import { Capacitor } from '@capacitor/core';
import { isInExtension, extensionApiSend } from './extensionApiBridge';
import { generateMnemonic, generateWalletsFromMnemonic, validateMnemonic } from '../utils/mnemonic';
import { sameWalletAddress } from '../utils/walletAddress';

const API_BASE_URL = SERVER_CONFIG.getApiBaseUrl();

// 用于日志记录的辅助函数
const logDebug = (action: string, data: Record<string, unknown>) => {
  console.log(`[${new Date().toISOString()}] ${action}:`, data);
};

// 检查网络连接
const checkNetworkConnection = async (): Promise<boolean> => {
  if (isInExtension()) {
    try {
      await extensionApiSend('API_HEALTH');
      return true;
    } catch {
      return false;
    }
  }
  try {
    console.log('🔍 [网络检查] 开始检查网络连接...', {
      platform: Capacitor.isNativePlatform() ? 'native' : 'web',
      apiBaseUrl: API_BASE_URL,
    });
    
    // 在移动端使用 fetch（会被本地服务器拦截），Web 端使用 axios
    if (Capacitor.isNativePlatform()) {
      const healthUrl = `${API_BASE_URL}/api/health`;
      console.log('📡 [网络检查] 发送健康检查请求:', healthUrl);
      
      const response = await fetch(healthUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });
      
      const isOk = response.ok;
      console.log('✅ [网络检查] 健康检查响应:', {
        ok: isOk,
        status: response.status,
        statusText: response.statusText,
      });
      
      return isOk;
    } else {
      const response = await axios.get(`${API_BASE_URL}/api/health`, { 
        timeout: 5000 
      });
      return response.status === 200;
    }
  } catch (error: any) {
    console.error('❌ [网络检查] 网络连接检查失败:', {
      error: error.message,
      stack: error.stack,
    });
    return false;
  }
};

export const register = async (username: string, password: string, mnemonic?: string): Promise<{ success: boolean; mnemonic?: string; walletCount?: number }> => {
  logDebug('Registering user', { username, hasMnemonic: !!mnemonic });

  if (isInExtension()) {
    try {
      const finalMnemonic = mnemonic || generateMnemonic();
      const wallets = generateWalletsFromMnemonic(finalMnemonic, 4);
      const r = await extensionApiSend<{ success?: boolean; mnemonic?: string; walletCount?: number; error?: string }>('API_REGISTER', { username, password, mnemonic: finalMnemonic, wallets });
      if (r.error) throw new Error(r.error);
      return { success: true, mnemonic: r.mnemonic ?? finalMnemonic, walletCount: r.walletCount ?? 4 };
    } catch (e: unknown) {
      throw new Error(e instanceof Error ? e.message : 'Registration failed');
    }
  }

  try {
    let response: any;
    
    // 在移动端使用 fetch（会被本地服务器拦截），Web 端使用 axios
    if (Capacitor.isNativePlatform()) {
      const fetchResponse = await fetch(`${API_BASE_URL}/api/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, password, mnemonic }),
      });
      
      const data = await fetchResponse.json();
      response = {
        status: fetchResponse.status === 200 ? 201 : fetchResponse.status,
        data,
      };
      
      if (!fetchResponse.ok) {
        throw new Error(data.error || 'Registration failed');
      }
    } else {
      const axiosResponse = await axios.post(`${API_BASE_URL}/api/register`, { 
        username, 
        password,
        mnemonic
      }, {
        headers: {
          'Content-Type': 'application/json'
        }
      });
      response = axiosResponse;
    }
    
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
    const err = error as any;
    logDebug('Registration failed', { 
      username, 
      error: err.response?.data || err.message || err
    });
    throw new Error((err.response?.data as { error: string })?.error || err.message || 'Registration failed');
  }
};

export const getMnemonic = async (username: string, password: string): Promise<string> => {
  if (!username || !password) throw new Error('Invalid credentials');
  if (isInExtension()) {
    const result = await extensionApiSend<{ mnemonic?: string; error?: string }>('API_GET_MNEMONIC', { username, password });
    if (result.error || !result.mnemonic) throw new Error(result.error || '没有保存助记词');
    return result.mnemonic;
  }
  const response = await fetch(`${API_BASE_URL}/api/mnemonic`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.mnemonic) {
    throw new Error(data.error || '没有保存助记词');
  }
  return data.mnemonic as string;
};

export const verifyPassword = async (username: string, password: string): Promise<void> => {
  if (!username || !password) throw new Error('Invalid credentials');
  if (isInExtension()) {
    const r = await extensionApiSend<{ success?: boolean; error?: string }>('API_LOGIN', { username, password });
    if (r.error || !r.success) throw new Error(r.error || 'Invalid credentials');
    return;
  }
  const isConnected = await checkNetworkConnection();
  if (!isConnected) throw new Error('无法连接到服务器，请检查网络连接');
  const response = await fetch(`${API_BASE_URL}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await response.json().catch(() => ({} as { error?: string }));
  if (!response.ok) throw new Error(data?.error || 'Invalid credentials');
};

export const unlockWithPassphrase = async (password: string): Promise<{ success: boolean; username: string }> => {
  if (isInExtension()) {
    const r = await extensionApiSend<{ success?: boolean; username?: string; error?: string }>('API_UNLOCK', { password });
    if (r.error || !r.success || !r.username) throw new Error(r.error || 'Invalid credentials');
    return { success: true, username: r.username };
  }

  const isConnected = await checkNetworkConnection();
  if (!isConnected) throw new Error('无法连接到服务器，请检查网络连接');

  const response = await fetch(`${API_BASE_URL}/api/unlock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  });
  const data = await response.json();
  if (!response.ok || !data?.username) {
    throw new Error(data?.error || 'Invalid credentials');
  }
  return { success: true, username: data.username };
};

export const login = async (username: string, password: string): Promise<boolean> => {
  logDebug('Login attempt', { username });

  if (isInExtension()) {
    try {
      const r = await extensionApiSend<{ success?: boolean; error?: string }>('API_LOGIN', { username, password });
      if (r.error) throw new Error(r.error);
      return !!r.success;
    } catch (e: unknown) {
      throw new Error(e instanceof Error ? e.message : '登录失败');
    }
  }

  // 首先检查网络连接
  const isConnected = await checkNetworkConnection();
  if (!isConnected) {
    throw new Error('无法连接到服务器，请检查网络连接');
  }

  try {
    let response: any;
    
    // 在移动端使用 fetch（会被本地服务器拦截），Web 端使用 axios
    if (Capacitor.isNativePlatform()) {
      const fetchResponse = await fetch(`${API_BASE_URL}/api/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, password }),
        signal: AbortSignal.timeout(10000),
      });
      
      const data = await fetchResponse.json();
      response = {
        status: fetchResponse.status,
        data,
      };
      
      if (!fetchResponse.ok) {
        throw new Error(data.error || 'Login failed');
      }
    } else {
      const axiosResponse = await axios.post(`${API_BASE_URL}/api/login`, { 
        username, 
        password 
      }, {
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 10000 // 10秒超时
      });
      response = axiosResponse;
    }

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
    const err = error as any;
    logDebug('Login failed', { 
      username, 
      error: err.response?.data || err.message || err
    });
    throw new Error((err.response?.data as { error: string })?.error || err.message || 'Login failed');
  }
};

export const listUsernames = async (): Promise<string[]> => {
  if (isInExtension()) {
    try {
      const r = await extensionApiSend<{ usernames?: string[] }>('API_LIST_USERNAMES');
      return Array.isArray(r.usernames) ? r.usernames : [];
    } catch {
      return [];
    }
  }
  try {
    const response = await fetch(`${API_BASE_URL}/api/usernames`);
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data.usernames) ? data.usernames : [];
  } catch {
    return [];
  }
};

export const getWallets = async (username: string): Promise<WalletInfo[]> => {
  logDebug('Getting wallets', { username });

  if (isInExtension()) {
    try {
      const r = await extensionApiSend<{ wallets?: WalletInfo[]; error?: string }>('API_GET_WALLETS', { username });
      if (r.error) throw new Error(r.error);
      return r.wallets ?? [];
    } catch (e: unknown) {
      throw new Error(e instanceof Error ? e.message : 'Failed to get wallets');
    }
  }

  try {
    let data: WalletInfo[];
    
    // 在移动端使用 fetch（会被本地服务器拦截），Web 端使用 axios
    if (Capacitor.isNativePlatform()) {
      const fetchResponse = await fetch(`${API_BASE_URL}/api/wallets/${username}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json'
        },
      });
      
      if (!fetchResponse.ok) {
        const errorData = await fetchResponse.json();
        throw new Error(errorData.error || 'Failed to get wallets');
      }
      
      data = await fetchResponse.json();
    } else {
      const response = await axios.get(`${API_BASE_URL}/api/wallets/${username}`, {
        headers: {
          'Content-Type': 'application/json'
        }
      });
      data = response.data;
    }
    
    console.log('🔍 从服务器获取的钱包数据:', data);
    console.log('🔍 钱包数量:', data.length);
    data.forEach((wallet: WalletInfo, index: number) => {
      console.log(`🔍 钱包 ${index + 1}:`, {
        name: wallet.name,
        address: wallet.address,
        hasPrivateKey: !!wallet.privateKey,
        privateKeyLength: wallet.privateKey ? wallet.privateKey.length : 0
      });
    });
    
    return data;
  } catch (error: unknown) {
    const err = error as any;
    logDebug('Get wallets failed', { username, error: err.response?.data || err.message || err });
    throw new Error((err.response?.data as { error: string })?.error || err.message || 'Failed to get wallets');
  }
};

export const createWallet = async (username: string, walletName: string): Promise<WalletInfo> => {
  logDebug('Creating wallet', { username, walletName });

  if (isInExtension()) {
    try {
      const wallet = ethers.Wallet.createRandom();
      const newWallet: WalletInfo = { name: walletName, address: wallet.address, privateKey: wallet.privateKey };
      await extensionApiSend('API_POST_WALLET', { username, wallet: newWallet });
      const currentWallet = store.getState().user.selectedWallet;
      if (!currentWallet) store.dispatch(setSelectedWallet(newWallet));
      return newWallet;
    } catch (e: unknown) {
      throw new Error(e instanceof Error ? e.message : 'Failed to create wallet');
    }
  }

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
    let data: WalletInfo;
    
    if (Capacitor.isNativePlatform()) {
      const fetchResponse = await fetch(`${API_BASE_URL}/api/wallets/${username}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ wallet: newWallet }),
      });
      
      if (!fetchResponse.ok) {
        const errorData = await fetchResponse.json();
        throw new Error(errorData.error || 'Failed to create wallet');
      }
      
      data = await fetchResponse.json();
    } else {
      const response = await axios.post(
        `${API_BASE_URL}/api/wallets/${username}`, 
        { wallet: newWallet },
        {
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );
      data = response.data;
    }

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
    
    return data;
  } catch (error: unknown) {
    const err = error as any;
    logDebug('Create wallet failed', { 
      username, 
      walletName, 
      error: err.response?.data || err.message || err
    });
    throw new Error((err.response?.data as { error: string })?.error || err.message || 'Failed to create wallet');
  }
};

// 创建自定义钱包（支持指定私钥和地址）
export const createCustomWallet = async (username: string, walletInfo: WalletInfo): Promise<WalletInfo> => {
  logDebug('Creating custom wallet', { username, walletName: walletInfo.name });

  if (isInExtension()) {
    try {
      await extensionApiSend('API_POST_WALLET', { username, wallet: walletInfo });
      return walletInfo;
    } catch (e: unknown) {
      throw new Error(e instanceof Error ? e.message : 'Failed to create custom wallet');
    }
  }

  try {
    // 保存到服务器
    let data: WalletInfo;
    
    if (Capacitor.isNativePlatform()) {
      const fetchResponse = await fetch(`${API_BASE_URL}/api/wallets/${username}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ wallet: walletInfo }),
      });
      
      if (!fetchResponse.ok) {
        const errorData = await fetchResponse.json();
        throw new Error(errorData.error || 'Failed to create custom wallet');
      }
      
      data = await fetchResponse.json();
    } else {
      const response = await axios.post(
        `${API_BASE_URL}/api/wallets/${username}`, 
        { wallet: walletInfo },
        {
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );
      data = response.data;
    }

    logDebug('Custom wallet created successfully', { 
      username, 
      walletName: walletInfo.name, 
      address: walletInfo.address 
    });
    
    return data;
  } catch (error: unknown) {
    const err = error as any;
    logDebug('Create custom wallet failed', { 
      username, 
      walletName: walletInfo.name, 
      error: err.response?.data || err.message || err
    });
    throw new Error((err.response?.data as { error: string })?.error || err.message || 'Failed to create custom wallet');
  }
};

export const deleteAccount = async (username: string, password: string): Promise<void> => {
  if (isInExtension()) {
    await extensionApiSend('API_DELETE_ACCOUNT', { username, password });
    return;
  }

  const response = await fetch(`${API_BASE_URL}/api/auth/delete-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  if (!response.ok) {
    let message = '删除账号失败';
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // 保留默认错误
    }
    throw new Error(message);
  }
};

export const changePassword = async (username: string, currentPassword: string, newPassword: string): Promise<void> => {
  logDebug('Changing password', { username });

  if (isInExtension()) {
    try {
      await extensionApiSend('API_CHANGE_PASSWORD', { username, currentPassword, newPassword });
    } catch (e: unknown) {
      throw new Error(e instanceof Error ? e.message : '修改密码失败');
    }
    return;
  }

  try {
    if (Capacitor.isNativePlatform()) {
      const fetchResponse = await fetch(`${API_BASE_URL}/api/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, currentPassword, newPassword }),
      });
      
      if (!fetchResponse.ok) {
        const errorData = await fetchResponse.json();
        throw new Error(errorData.error || '修改密码失败');
      }
    } else {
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
    }
  } catch (error: unknown) {
    const err = error as any;
    logDebug('Change password failed', {
      username,
      error: err.response?.data || err.message || err
    });
    throw new Error((err.response?.data as { error: string })?.error || err.message || '修改密码失败');
  }
};

export const deleteWallet = async (username: string, index: number): Promise<WalletInfo[]> => {
  if (isInExtension()) {
    const result = await extensionApiSend<{ wallets?: WalletInfo[] }>('API_DELETE_WALLET', { username, index });
    return result.wallets || [];
  }

  const response = await fetch(`${API_BASE_URL}/api/wallets/${encodeURIComponent(username)}/delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ index })
  });
  if (!response.ok) {
    let message = 'Failed to delete wallet';
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // 保留默认错误
    }
    throw new Error(message);
  }
  const data = await response.json();
  return data.wallets || [];
};

export const importWallet = async (username: string, walletName: string, privateKey: string): Promise<WalletInfo> => {
  logDebug('Importing wallet', { username, walletName });

  if (isInExtension()) {
    try {
      const pk = privateKey.startsWith('0x') ? privateKey : '0x' + privateKey;
      const wallet = new ethers.Wallet(pk);
      const walletInfo: WalletInfo = { name: walletName, address: wallet.address, privateKey: wallet.privateKey };
      await extensionApiSend('API_POST_WALLET', { username, wallet: walletInfo });
      const currentWallet = store.getState().user.selectedWallet;
      if (!currentWallet) store.dispatch(setSelectedWallet(walletInfo));
      return walletInfo;
    } catch (e: unknown) {
      throw new Error(e instanceof Error ? e.message : 'Failed to import wallet');
    }
  }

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
    let data: WalletInfo;
    
    if (Capacitor.isNativePlatform()) {
      const fetchResponse = await fetch(`${API_BASE_URL}/api/wallets/${username}/import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ wallet: importedWallet }),
      });
      
      if (!fetchResponse.ok) {
        const errorData = await fetchResponse.json();
        throw new Error(errorData.error || 'Failed to import wallet');
      }
      
      data = await fetchResponse.json();
    } else {
      const response = await axios.post(
        `${API_BASE_URL}/api/wallets/${username}/import`, 
        { wallet: importedWallet },
        {
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );
      data = response.data;
    }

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
    
    return data;
  } catch (error: unknown) {
    const err = error as any;
    logDebug('Import wallet failed', { 
      username, 
      walletName, 
      error: err.response?.data || err.message || err
    });
    
    if (err.message === 'Invalid private key format') {
      throw err;
    }
    
    throw new Error((err.response?.data as { error: string })?.error || err.message || 'Failed to import wallet');
  }
};

export const importWalletsFromMnemonic = async (username: string, mnemonic: string, name?: string): Promise<WalletInfo[]> => {
  const phrase = mnemonic.trim().replace(/\s+/g, ' ');
  if (!validateMnemonic(phrase)) {
    throw new Error('助记词无效');
  }
  const existing = await getWallets(username);
  const baseName = name?.trim();
  const generated = generateWalletsFromMnemonic(phrase, 4).map((wallet) => ({
    name: baseName ? `${baseName} ${wallet.networkType || ''}`.trim() : `导入 ${wallet.networkType || wallet.name}`,
    address: wallet.address,
    privateKey: wallet.privateKey,
    mnemonic: phrase,
    networkType: wallet.networkType
  }));
  const fresh = generated.filter((wallet) => !existing.some((item) => sameWalletAddress(item.address, wallet.address)));
  if (!fresh.length) {
    throw new Error('这组助记词对应的钱包已经在账户里');
  }
  const usedNames = new Set(existing.map((item) => item.name));
  for (const wallet of fresh) {
    let walletName = wallet.name;
    let suffix = 2;
    while (usedNames.has(walletName)) {
      walletName = `${wallet.name} ${suffix}`;
      suffix += 1;
    }
    usedNames.add(walletName);
    await createCustomWallet(username, { ...wallet, name: walletName });
  }
  return fresh.map(({ mnemonic: _phrase, networkType: _network, ...wallet }) => wallet);
};

export const recoverWallets = async (username: string, mnemonic: string): Promise<{ success: boolean; wallets?: WalletInfo[]; walletCount?: number }> => {
  logDebug('Recovering wallets', { username, hasMnemonic: !!mnemonic });

  if (isInExtension()) {
    try {
      const wallets = generateWalletsFromMnemonic(mnemonic, 4);
      const r = await extensionApiSend<{ success?: boolean; wallets?: WalletInfo[]; walletCount?: number; error?: string }>('API_RECOVER_WALLETS', { username, mnemonic, wallets });
      if (r.error) throw new Error(r.error);
      return { success: true, wallets: r.wallets ?? wallets, walletCount: r.walletCount ?? wallets.length };
    } catch (e: unknown) {
      throw new Error(e instanceof Error ? e.message : 'Wallet recovery failed');
    }
  }

  try {
    let response: any;
    
    // 在移动端使用 fetch（会被本地服务器拦截），Web 端使用 axios
    if (Capacitor.isNativePlatform()) {
      const fetchResponse = await fetch(`${API_BASE_URL}/api/recover-wallets`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, mnemonic }),
      });
      
      if (!fetchResponse.ok) {
        const errorData = await fetchResponse.json();
        throw new Error(errorData.error || 'Wallet recovery failed');
      }
      
      const data = await fetchResponse.json();
      response = {
        status: fetchResponse.status,
        data,
      };
    } else {
      const axiosResponse = await axios.post(`${API_BASE_URL}/api/recover-wallets`, { 
        username, 
        mnemonic 
      }, {
        headers: {
          'Content-Type': 'application/json'
        }
      });
      response = axiosResponse;
    }
    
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
    const err = error as any;
    logDebug('Wallet recovery failed', { 
      username, 
      error: err.response?.data || err.message || err
    });
    throw new Error((err.response?.data as { error: string })?.error || err.message || 'Wallet recovery failed');
  }
};