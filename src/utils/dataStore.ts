import { promises as fs } from 'fs';
import path from 'path';
import { UserData, UsersStore } from '../types/auth';

// 数据文件路径
const DATA_PATH = path.join(process.cwd(), 'src', 'data', 'users.json');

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

// 初始化数据文件
async function initializeDataFile() {
  try {
    // 确保data目录存在
    await fs.mkdir(path.join(process.cwd(), 'src', 'data'), { recursive: true });
    
    // 检查文件是否存在
    try {
      await fs.access(DATA_PATH);
    } catch {
      // 文件不存在，写入默认数据
      await fs.writeFile(DATA_PATH, JSON.stringify(DEFAULT_USERS, null, 2));
    }
  } catch (error) {
    console.error('Error initializing data file:', error);
  }
}

// 读取用户数据
async function readUsersData(): Promise<UsersStore> {
  try {
    await initializeDataFile();
    const data = await fs.readFile(DATA_PATH, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading users data:', error);
    return DEFAULT_USERS;
  }
}

// 写入用户数据
async function writeUsersData(data: UsersStore): Promise<void> {
  try {
    await fs.writeFile(DATA_PATH, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error('Error writing users data:', error);
    throw error;
  }
}

// 更新指定用户的数据
async function updateUserData(username: string, userData: UserData): Promise<void> {
  try {
    const users = await readUsersData();
    users[username] = userData;
    await writeUsersData(users);
  } catch (error) {
    console.error('Error updating user data:', error);
    throw error;
  }
}

// 删除用户数据
async function deleteUserData(username: string): Promise<void> {
  try {
    const users = await readUsersData();
    delete users[username];
    await writeUsersData(users);
  } catch (error) {
    console.error('Error deleting user data:', error);
    throw error;
  }
}

export {
  readUsersData,
  writeUsersData,
  updateUserData,
  deleteUserData,
  initializeDataFile
};