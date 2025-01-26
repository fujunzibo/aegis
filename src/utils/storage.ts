import { UserData, UsersStore, WalletInfo } from '../types/auth';

// 默认数据
const DEFAULT_USERS: UsersStore = {
  'test': {
    password: 'test123',
    wallets: [{
      name: 'Main Wallet',
      address: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
      privateKey: '0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    }]
  }
};

// 从 localStorage 读取用户数据
export const readUsersData = (): UsersStore => {
  try {
    const savedData = localStorage.getItem('web3wallet_users');
    if (savedData) {
      return JSON.parse(savedData);
    }
  } catch (error) {
    console.error('Error reading users data:', error);
  }
  return DEFAULT_USERS;
};

// 保存当前选择的钱包到 localStorage
export const saveCurrentWallet = (username: string, wallet: WalletInfo | null): void => {
  try {
    if (wallet) {
      localStorage.setItem(`wallet_${username}_current`, JSON.stringify(wallet));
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
      return JSON.parse(savedWallet);
    }
  } catch (error) {
    console.error('Error loading current wallet:', error);
  }
  return null;
};

// 写入用户数据到 localStorage
export const writeUsersData = (data: UsersStore): void => {
  try {
    localStorage.setItem('web3wallet_users', JSON.stringify(data));
  } catch (error) {
    console.error('Error writing users data:', error);
  }
};

// 更新特定用户的数据
export const updateUserData = (username: string, userData: UserData): void => {
  const users = readUsersData();
  users[username] = userData;
  writeUsersData(users);
};

// 删除用户数据
export const deleteUserData = (username: string): void => {
  const users = readUsersData();
  delete users[username];
  writeUsersData(users);
};