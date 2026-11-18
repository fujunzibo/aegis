import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { generateMnemonic, generateWalletsFromMnemonic } from '../utils/mnemonic';

/**
 * 本地服务器服务 - 用于 Android/iOS 应用
 * 在移动端实现本地 API 服务器，存储 users.json 到设备文件系统
 */

// 文件路径配置
const DATA_DIR = 'data';
const USERS_FILE = 'users.json';
const USERS_FILE_PATH = `${DATA_DIR}/${USERS_FILE}`;

// 默认用户数据
const DEFAULT_USERS: Record<string, any> = {
  'test': {
    password: 'test123',
    wallets: [{
      name: 'Main Wallet',
      address: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
      privateKey: '0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    }]
  }
};

/**
 * 文件存储类 - 使用 Capacitor Filesystem
 */
class FileStorage {
  /**
   * 检查文件系统是否可用
   */
  async checkFilesystemAvailable(): Promise<boolean> {
    try {
      await Filesystem.readdir({
        path: '',
        directory: Directory.Data,
      });
      return true;
    } catch (error) {
      console.error('Filesystem not available:', error);
      return false;
    }
  }

  /**
   * 确保数据目录存在
   */
  async ensureDataDir(): Promise<void> {
    try {
      await Filesystem.mkdir({
        path: DATA_DIR,
        directory: Directory.Data,
        recursive: true,
      });
    } catch (error) {
      // 目录可能已存在，忽略错误
      console.log('Data directory already exists or created');
    }
  }

  /**
   * 从文件读取用户数据
   */
  async loadUsers(): Promise<Record<string, any>> {
    try {
      await this.ensureDataDir();
      
      console.log('📖 [文件存储] 读取文件:', USERS_FILE_PATH);
      const result = await Filesystem.readFile({
        path: USERS_FILE_PATH,
        directory: Directory.Data,
      });

      console.log('📄 [文件存储] 文件内容长度:', (result.data as string)?.length || 0);
      
      // Capacitor Filesystem 返回的数据格式处理
      let parsedData: any;
      const rawData = result.data as string;
      
      // 智能检测数据格式并解析
      // 策略：先尝试直接解析 JSON（可能是纯文本），如果失败再尝试 base64 解码
      try {
        // 尝试 1: 直接解析为 JSON（兼容旧版本或 Capacitor 直接返回字符串的情况）
        try {
          parsedData = JSON.parse(rawData);
          console.log('✅ [文件存储] 直接解析成功（纯文本格式）');
        } catch (directParseError) {
          // 尝试 2: Base64 解码（因为我们保存时使用 base64 编码）
          console.log('⚠️ [文件存储] 直接解析失败，尝试 base64 解码');
          try {
            const decodedString = decodeURIComponent(escape(atob(rawData)));
            parsedData = JSON.parse(decodedString);
            console.log('✅ [文件存储] Base64 解码并解析成功');
          } catch (base64Error: any) {
            console.error('❌ [文件存储] Base64 解码失败:', base64Error.message);
            console.error('❌ [文件存储] 原始数据前100字符:', rawData.substring(0, Math.min(100, rawData.length)));
            console.error('❌ [文件存储] 原始数据类型:', typeof rawData);
            throw new Error(`无法解析用户数据文件：${base64Error.message}`);
          }
        }
      } catch (error: any) {
        console.error('❌ [文件存储] 所有解析方式都失败:', error);
        throw error;
      }
      
      const data = parsedData;
      const firstUsername = Object.keys(data)[0];
      const firstUser = firstUsername ? data[firstUsername] : null;
      console.log('✅ [文件存储] 已加载用户数据:', {
        userCount: Object.keys(data).length,
        usernames: Object.keys(data),
        firstUserPassword: firstUser?.password ? `长度:${firstUser.password.length}, 预览:${firstUser.password.substring(0, 3)}***` : '无',
        firstUserPasswordFull: firstUser?.password, // 完整密码用于调试
      });
      return data;
    } catch (error: any) {
      console.error('❌ [文件存储] 读取文件错误:', error);
      if (error.message?.includes('does not exist')) {
        // 文件不存在，创建默认文件
        console.log('📝 [文件存储] 文件不存在，创建默认文件');
        await this.saveUsers(DEFAULT_USERS);
        return DEFAULT_USERS;
      }
      console.error('❌ [文件存储] 加载用户数据失败，使用默认数据');
      return DEFAULT_USERS;
    }
  }

  /**
   * 保存用户数据到文件
   */
  async saveUsers(users: Record<string, any>): Promise<void> {
    try {
      await this.ensureDataDir();
      
      const jsonData = JSON.stringify(users, null, 2);
      console.log('💾 [文件存储] 准备保存数据:', {
        path: USERS_FILE_PATH,
        userCount: Object.keys(users).length,
        dataSize: jsonData.length,
        usernames: Object.keys(users),
      });
      
      // 将字符串转换为 base64 编码（Capacitor Filesystem 需要 base64）
      // 使用 btoa 将 UTF-8 字符串编码为 base64
      const base64Data = btoa(unescape(encodeURIComponent(jsonData)));
      
      await Filesystem.writeFile({
        path: USERS_FILE_PATH,
        data: base64Data,
        directory: Directory.Data,
      });
      
      console.log('✅ [文件存储] 已保存用户数据到文件:', {
        path: USERS_FILE_PATH,
        userCount: Object.keys(users).length,
      });

      // 验证保存是否成功
      try {
        const verifyResult = await Filesystem.readFile({
          path: USERS_FILE_PATH,
          directory: Directory.Data,
        });
        
        // 智能解析验证数据
        let verifyData: any;
        const verifyRawData = verifyResult.data as string;
        try {
          verifyData = JSON.parse(verifyRawData);
        } catch {
          verifyData = JSON.parse(decodeURIComponent(escape(atob(verifyRawData))));
        }
        
        console.log('✅ [文件存储] 保存验证成功:', {
          userCount: Object.keys(verifyData).length,
          usernames: Object.keys(verifyData),
        });
      } catch (verifyError) {
        console.warn('⚠️ [文件存储] 保存验证失败（不影响保存）:', verifyError);
      }
    } catch (error) {
      console.error('❌ [文件存储] 保存用户数据失败:', error);
      throw error;
    }
  }
}

// 全局存储实例
const storage = new FileStorage();

/**
 * 本地服务器 - 处理 API 请求
 */
class LocalServer {
  private storage: FileStorage;
  private initialized: boolean = false;

  constructor() {
    this.storage = storage;
  }

  /**
   * 初始化本地服务器
   */
  async init(): Promise<void> {
    if (this.initialized) {
      return;
    }

    console.log('🚀 Initializing local server...');
    
    // 检查文件系统是否可用
    const isAvailable = await this.storage.checkFilesystemAvailable();
    if (!isAvailable) {
      throw new Error('Filesystem not available');
    }

    // 确保数据目录存在
    await this.storage.ensureDataDir();

    // 加载用户数据（如果文件不存在会创建默认文件）
    await this.storage.loadUsers();

    this.initialized = true;
    console.log('✅ Local server initialized');
  }

  /**
   * 处理 API 请求
   */
  async handleRequest(url: string, method: string, body?: any): Promise<any> {
    if (!this.initialized) {
      await this.init();
    }

    console.log(`📡 [本地服务器] API 请求: ${method} ${url}`, {
      hasBody: !!body,
      bodyKeys: body ? Object.keys(body) : [],
    });

    // 解析 URL
    const urlObj = new URL(url, 'http://localhost');
    const path = urlObj.pathname;

    try {
      // 路由处理
      if (path === '/api/health' && method === 'GET') {
        return { status: 'ok', message: 'Server is running' };
      } else if (path === '/api/register' && method === 'POST') {
        return await this.handleRegister(body);
      } else if (path === '/api/usernames' && method === 'GET') {
        return await this.handleListUsernames();
      } else if (path === '/api/unlock' && method === 'POST') {
        return await this.handleUnlock(body);
      } else if (path === '/api/login' && method === 'POST') {
        return await this.handleLogin(body);
      } else if (path.startsWith('/api/wallets/') && method === 'GET') {
        const username = path.split('/').pop();
        return await this.handleGetWallets(username || '');
      } else if (path.startsWith('/api/wallets/') && path.endsWith('/delete') && method === 'POST') {
        const parts = path.split('/');
        const username = parts[parts.length - 2];
        return await this.handleDeleteWallet(username || '', body);
      } else if (path.startsWith('/api/wallets/') && path.endsWith('/import') && method === 'POST') {
        const parts = path.split('/');
        const username = parts[parts.length - 2];
        return await this.handleImportWallet(username || '', body);
      } else if (path.startsWith('/api/wallets/') && method === 'POST') {
        const username = path.split('/').pop();
        return await this.handleCreateWallet(username || '', body);
      } else if (path === '/api/health' && method === 'GET') {
        return { status: 'ok', message: 'Local server is running' };
      } else if (path === '/api/auth/change-password' && method === 'POST') {
        return await this.handleChangePassword(body);
      } else if (path === '/api/auth/delete-account' && method === 'POST') {
        return await this.handleDeleteAccount(body);
      }

      throw new Error(`Unknown route: ${method} ${path}`);
    } catch (error: any) {
      console.error('❌ API Error:', error);
      throw error;
    }
  }

  /**
   * 处理用户注册
   */
  private async handleRegister(body: any): Promise<any> {
    const { username, password, mnemonic } = body;

    console.log('📝 [本地服务器] 注册请求:', { 
      username, 
      passwordLength: password?.length,
      hasMnemonic: !!mnemonic 
    });

    if (!username || !password) {
      console.error('❌ [本地服务器] 用户名或密码为空');
      throw new Error('Username and password are required');
    }

    const users = await this.storage.loadUsers();
    console.log('📂 [本地服务器] 注册前用户列表:', Object.keys(users));

    if (users[username]) {
      console.error('❌ [本地服务器] 用户名已存在:', username);
      throw new Error('Username already taken');
    }

    // 生成或使用提供的助记词
    let finalMnemonic = mnemonic;
    if (!finalMnemonic) {
      finalMnemonic = generateMnemonic();
      console.log('✅ [本地服务器] 生成新助记词，长度:', finalMnemonic.split(' ').length);
    }

    // 从助记词生成多链钱包（4个：ETH, BTC, SOL, SUI）
    const wallets = generateWalletsFromMnemonic(finalMnemonic, 4);
    console.log('✅ [本地服务器] 生成钱包数量:', wallets.length);

    users[username] = {
      password,
      wallets,
      mnemonic: finalMnemonic,
    };

    console.log('💾 [本地服务器] 保存用户数据:', {
      username,
      passwordLength: password.length,
      passwordPreview: password.substring(0, 3) + '***', // 只显示前3个字符用于调试
      passwordValue: password, // 完整密码用于调试（生产环境应移除）
      walletCount: wallets.length,
      totalUsers: Object.keys(users).length,
    });

    await this.storage.saveUsers(users);

    // 验证保存是否成功
    const savedUsers = await this.storage.loadUsers();
    const savedUser = savedUsers[username];
    console.log('✅ [本地服务器] 注册验证:', {
      userSaved: !!savedUser,
      passwordMatch: savedUser?.password === password,
      originalPassword: password,
      savedPassword: savedUser?.password,
      passwordLengthMatch: savedUser?.password?.length === password.length,
      walletCount: savedUser?.wallets?.length || 0,
    });
    
    // 如果密码不匹配，记录详细差异
    if (savedUser?.password !== password) {
      console.error('❌ [本地服务器] 注册验证失败：密码不匹配！');
      console.error('原始密码:', JSON.stringify(password));
      console.error('保存的密码:', JSON.stringify(savedUser?.password));
      console.error('密码长度:', {
        original: password.length,
        saved: savedUser?.password?.length,
      });
      // 字符级别比较
      for (let i = 0; i < Math.max(password.length, savedUser?.password?.length || 0); i++) {
        if (password[i] !== savedUser?.password?.[i]) {
          console.error(`密码差异位置 ${i}:`, {
            original: password[i] ? `${password[i]} (${password.charCodeAt(i)})` : 'undefined',
            saved: savedUser?.password?.[i] ? `${savedUser.password[i]} (${savedUser.password.charCodeAt(i)})` : 'undefined',
          });
          break;
        }
      }
    }

    return {
      message: 'User registered successfully',
      mnemonic: finalMnemonic,
      walletCount: wallets.length,
    };
  }

  private async handleListUsernames(): Promise<{ usernames: string[] }> {
    const users = await this.storage.loadUsers();
    return { usernames: Object.keys(users || {}) };
  }

  private async handleUnlock(body: any): Promise<any> {
    const { password } = body || {};
    if (!password) {
      throw new Error('Password is required');
    }
    const users = await this.storage.loadUsers();
    const username = Object.keys(users || {}).find((name) => users[name]?.password === password);
    if (!username) {
      throw new Error('Invalid credentials');
    }
    const user = users[username];
    const preferredWallet = user.wallets?.length
      ? { name: user.wallets[0].name, address: user.wallets[0].address }
      : null;
    return { message: 'Login successful', username, preferredWallet };
  }

  /**
   * 处理用户登录
   */
  private async handleLogin(body: any): Promise<any> {
    const { username, password } = body;

    console.log('🔐 [本地服务器] 登录请求:', { username, passwordLength: password?.length });

    if (!username || !password) {
      console.error('❌ [本地服务器] 用户名或密码为空');
      throw new Error('Username and password are required');
    }

    const users = await this.storage.loadUsers();
    console.log('📂 [本地服务器] 已加载用户数据:', {
      userCount: Object.keys(users).length,
      usernames: Object.keys(users),
    });

    const user = users[username];
    console.log('👤 [本地服务器] 查找用户:', {
      username,
      userFound: !!user,
      storedPassword: user?.password ? `长度:${user.password.length}, 预览:${user.password.substring(0, 3)}***` : '无',
      storedPasswordFull: user?.password, // 完整密码用于调试
      inputPassword: `长度:${password.length}, 预览:${password.substring(0, 3)}***`,
      inputPasswordFull: password, // 完整密码用于调试
    });

    if (!user) {
      console.error('❌ [本地服务器] 用户不存在:', username);
      console.error('❌ [本地服务器] 可用用户名:', Object.keys(users));
      throw new Error('Invalid credentials');
    }

    // 详细比较密码
    const passwordMatch = user.password === password;
    console.log('🔑 [本地服务器] 密码比较:', {
      match: passwordMatch,
      storedPassword: user.password,
      inputPassword: password,
      storedType: typeof user.password,
      inputType: typeof password,
      storedLength: user.password?.length,
      inputLength: password?.length,
    });
    
    // 如果不匹配，进行详细分析
    if (!passwordMatch) {
      console.error('❌ [本地服务器] 密码详细比较失败:');
      console.error('存储的密码:', JSON.stringify(user.password));
      console.error('输入的密码:', JSON.stringify(password));
      console.error('密码长度:', {
        stored: user.password?.length,
        input: password?.length,
        match: user.password?.length === password?.length,
      });
      
      // 字符级别比较
      const minLength = Math.min(user.password?.length || 0, password?.length || 0);
      const maxLength = Math.max(user.password?.length || 0, password?.length || 0);
      console.error('密码长度比较:', { minLength, maxLength, match: minLength === maxLength });
      
      if (minLength > 0) {
        for (let i = 0; i < minLength; i++) {
          if (user.password[i] !== password[i]) {
            console.error(`密码差异位置 ${i}:`, {
              stored: `${user.password[i]} (${user.password.charCodeAt(i)})`,
              input: `${password[i]} (${password.charCodeAt(i)})`,
            });
            break;
          }
        }
      }
    }

    if (!passwordMatch) {
      console.error('❌ [本地服务器] 密码不匹配');
      throw new Error('Invalid credentials');
    }

    // 获取首选钱包
    const preferredWallet = user.wallets && user.wallets.length > 0 ? {
      name: user.wallets[0].name,
      address: user.wallets[0].address,
    } : null;

    console.log('✅ [本地服务器] 登录成功:', {
      username,
      walletCount: user.wallets?.length || 0,
      preferredWallet: preferredWallet ? preferredWallet.name : '无',
    });

    return {
      message: 'Login successful',
      preferredWallet,
    };
  }

  /**
   * 获取用户钱包列表
   */
  private async handleGetWallets(username: string): Promise<any[]> {
    if (!username) {
      throw new Error('Username is required');
    }

    const users = await this.storage.loadUsers();
    const user = users[username];

    if (!user) {
      throw new Error('User not found');
    }

    return user.wallets || [];
  }

  /**
   * 创建钱包
   */
  private async handleCreateWallet(username: string, body: any): Promise<any> {
    if (!username) {
      throw new Error('Username is required');
    }

    const { wallet } = body;
    if (!wallet) {
      throw new Error('Wallet data is required');
    }

    const users = await this.storage.loadUsers();
    const user = users[username];

    if (!user) {
      throw new Error('User not found');
    }

    if (!user.wallets) {
      user.wallets = [];
    }

    user.wallets.push(wallet);
    await this.storage.saveUsers(users);

    return wallet;
  }

  private async handleDeleteWallet(username: string, body: any): Promise<any> {
    const walletIndex = Number(body?.index);
    const users = await this.storage.loadUsers();
    const user = users[username];
    if (!user || !Array.isArray(user.wallets)) {
      throw new Error('User not found');
    }
    if (!Number.isInteger(walletIndex) || walletIndex < 0 || walletIndex >= user.wallets.length) {
      throw new Error('Wallet not found');
    }
    user.wallets.splice(walletIndex, 1);
    await this.storage.saveUsers(users);
    return { success: true, wallets: user.wallets };
  }

  /**
   * 导入钱包
   */
  private async handleImportWallet(username: string, body: any): Promise<any> {
    if (!username) {
      throw new Error('Username is required');
    }

    const { wallet } = body;
    if (!wallet) {
      throw new Error('Wallet data is required');
    }

    const users = await this.storage.loadUsers();
    const user = users[username];

    if (!user) {
      throw new Error('User not found');
    }

    if (!user.wallets) {
      user.wallets = [];
    }

    user.wallets.push(wallet);
    await this.storage.saveUsers(users);

    return wallet;
  }

  /**
   * 修改密码
   */
  private async handleChangePassword(body: any): Promise<any> {
    const { username, currentPassword, newPassword } = body;

    if (!username || !currentPassword || !newPassword) {
      throw new Error('Username, current password and new password are required');
    }

    const users = await this.storage.loadUsers();
    const user = users[username];

    if (!user || user.password !== currentPassword) {
      throw new Error('Invalid current password');
    }

    user.password = newPassword;
    await this.storage.saveUsers(users);

    return { message: 'Password changed successfully' };
  }

  private async handleDeleteAccount(body: any): Promise<any> {
    const { username, password } = body || {};
    if (!username || !password) {
      throw new Error('Username and password are required');
    }
    const users = await this.storage.loadUsers();
    const user = users[username];
    if (!user || user.password !== password) {
      throw new Error('Invalid current password');
    }
    delete users[username];
    await this.storage.saveUsers(users);
    return { success: true };
  }

  /**
   * 获取 users.json 文件路径信息
   */
  getUsersJsonPath(): { path: string; fileName: string; fullPath: string } {
    // 在 Android 中，实际路径是 /data/data/aegisW.app/files/data/users.json
    return {
      path: 'data',
      fileName: 'users.json',
      fullPath: 'data/users.json',
    };
  }
}

// 全局本地服务器实例
const localServer = new LocalServer();

/**
 * 初始化本地服务器（在应用启动时调用）
 */
export async function initLocalServer(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await localServer.init();
  }
}

/**
 * 拦截 fetch 请求（用于 Android/iOS）
 */
export function interceptFetch(): void {
  if (!Capacitor.isNativePlatform()) {
    return; // 只在移动端拦截
  }

  const originalFetch = window.fetch;
  
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    
    console.log('🔍 [Fetch拦截器] 检查请求:', {
      url,
      hasApi: url.includes('/api/'),
      hasLocalhost: url.includes('localhost'),
      has127: url.includes('127.0.0.1'),
      startsWithApi: url.startsWith('/api/'),
    });
    
    // 检查是否是本地 API 请求
    // 匹配规则：包含 /api/ 且（包含 localhost/127.0.0.1 或以 /api/ 开头）
    const isApiRequest = url.includes('/api/') && (
      url.includes('localhost') || 
      url.includes('127.0.0.1') ||
      url.startsWith('/api/')
    );
    
    if (isApiRequest) {
      console.log('✅ [Fetch拦截器] 拦截 API 请求:', url);
      try {
        const method = init?.method || 'GET';
        let body: any;
        
        if (init?.body) {
          if (typeof init.body === 'string') {
            try {
              body = JSON.parse(init.body);
            } catch {
              body = init.body;
            }
          } else {
            body = init.body;
          }
        }
        
        const result = await localServer.handleRequest(url, method, body);
        
        // 根据结果确定状态码
        const status = method === 'POST' && url.includes('/register') ? 201 : 200;
        
        // 返回模拟的 Response 对象
        return new Response(JSON.stringify(result), {
          status,
          statusText: 'OK',
          headers: {
            'Content-Type': 'application/json',
          },
        });
      } catch (error: any) {
        console.error('❌ [Fetch拦截器] 处理请求失败:', error);
        // 返回错误响应
        const status = error.message?.includes('already taken') ? 400 : 
                      error.message?.includes('Invalid') ? 401 : 
                      error.message?.includes('not found') ? 404 : 500;
        
        return new Response(JSON.stringify({ 
          error: error.message || 'Internal server error' 
        }), {
          status,
          statusText: 'Error',
          headers: {
            'Content-Type': 'application/json',
          },
        });
      }
    }
    
    // 非 API 请求，使用原始 fetch
    console.log('🌐 [Fetch拦截器] 非 API 请求，使用原始 fetch:', url);
    return originalFetch(input, init);
  };

  console.log('✅ Fetch interceptor installed for local server');
}

/**
 * 获取 users.json 文件路径信息
 */
export function getUsersJsonPathInfo() {
  return localServer.getUsersJsonPath();
}

/**
 * 导出存储实例（用于导出功能）
 */
export { storage };

