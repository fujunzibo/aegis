import { Capacitor } from '@capacitor/core';
import { UserData, UsersStore, WalletInfo } from '../types/auth';

// 默认数据
const DEFAULT_USERS: UsersStore = {};

// 从 API 或 localStorage 读取用户数据
export const readUsersData = async (): Promise<UsersStore> => {
  // 原生平台不使用此函数，应该使用 localServerService
  if (Capacitor.isNativePlatform()) {
    console.warn('readUsersData: 原生平台应使用 localServerService');
    return DEFAULT_USERS;
  }

  // Web 平台：从 API 读取
  console.log('🌐 从 API 读取用户数据: /api/data/users.json');
  
  try {
    const response = await fetch('/api/data/users.json', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });
    
    if (response.ok) {
      const data = await response.json();
      console.log('✅ 从 API 读取用户数据成功，用户数量:', Object.keys(data).length);
      return data;
    } else {
      console.warn('API 读取失败，尝试从 localStorage 读取:', response.status);
      // 降级到 localStorage（向后兼容）
      const savedData = localStorage.getItem('web3wallet_users');
      if (savedData) {
        return JSON.parse(savedData);
      }
    }
  } catch (error) {
    console.error('从 API 读取用户数据失败:', error);
    // 降级到 localStorage（向后兼容）
    try {
      const savedData = localStorage.getItem('web3wallet_users');
      if (savedData) {
        console.log('✅ 从 localStorage 读取用户数据（降级）');
        return JSON.parse(savedData);
      }
    } catch (localError) {
      console.error('从 localStorage 读取也失败:', localError);
    }
  }
  return DEFAULT_USERS;
};

// 保存当前选择的钱包到 localStorage
export const saveCurrentWallet = (username: string, wallet: WalletInfo | null): void => {
  try {
    if (wallet) {
      localStorage.setItem(`wallet_${username}_current`, JSON.stringify({
        name: wallet.name,
        address: wallet.address
      }));
    } else {
      localStorage.removeItem(`wallet_${username}_current`);
    }
  } catch (error) {
    console.error('Error saving current wallet:', error);
  }
};

// 从 localStorage 读取上次选择的钱包
export const loadCurrentWallet = (username: string): WalletInfo | null => {
  try {
    const savedWallet = localStorage.getItem(`wallet_${username}_current`);
    if (savedWallet) {
      const parsed = JSON.parse(savedWallet) as WalletInfo;
      const safe = { name: parsed.name, address: parsed.address, privateKey: '' };
      localStorage.setItem(`wallet_${username}_current`, JSON.stringify({
        name: safe.name,
        address: safe.address
      }));
      return safe;
    }
  } catch (error) {
    console.error('Error loading current wallet:', error);
  }
  return null;
};

// 写入用户数据到 API 或 localStorage
export const writeUsersData = async (data: UsersStore): Promise<void> => {
  // 原生平台不使用此函数，应该使用 localServerService
  if (Capacitor.isNativePlatform()) {
    console.warn('writeUsersData: 原生平台应使用 localServerService');
    return;
  }

  // Web 平台：写入到 API
  console.log('🌐 写入用户数据到 API: /api/data/users.json');
  
  try {
    const response = await fetch('/api/data/users.json', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (response.ok) {
      console.log('✅ 用户数据已保存到服务器，用户数量:', Object.keys(data).length);
      // 同时保存到 localStorage 作为缓存（向后兼容）
      localStorage.setItem('web3wallet_users', JSON.stringify(data));
    } else {
      const errorText = await response.text();
      console.error('❌ API 写入失败:', response.status, errorText);
      throw new Error(`API 写入失败 (${response.status}): ${errorText || response.statusText}`);
    }
  } catch (error) {
    console.error('写入到 API 失败:', error);
    // 降级到 localStorage（向后兼容）
    try {
      localStorage.setItem('web3wallet_users', JSON.stringify(data));
      console.warn('⚠️ 已降级保存到 localStorage');
    } catch (localError) {
      console.error('写入到 localStorage 也失败:', localError);
      throw localError;
    }
  }
};

// 更新特定用户的数据
export const updateUserData = async (username: string, userData: UserData): Promise<void> => {
  const users = await readUsersData();
  users[username] = userData;
  await writeUsersData(users);
};

// 删除用户数据
export const deleteUserData = async (username: string): Promise<void> => {
  const users = await readUsersData();
  delete users[username];
  await writeUsersData(users);
};