import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { verifyMessage } from 'ethers';
import { generateMnemonic, generateWalletsFromMnemonic } from '../utils/mnemonic';
import { openSecrets, sealSecrets, type VaultSecrets } from '../utils/vault';
import { accountOrders, applyOrder, emptyBook, orderMessage, viewBook } from '../server/aegisBookCore.js';

/**
 * 本地服务器服务 - 用于 Android/iOS 应用
 * 在移动端实现本地 API 服务器，存储 users.json 到设备文件系统
 */

// 文件路径配置
const DATA_DIR = 'data';
const USERS_FILE = 'users.json';
const USERS_FILE_PATH = `${DATA_DIR}/${USERS_FILE}`;
const ORDER_FILE_PATH = `${DATA_DIR}/aegis-orders.json`;

const DEFAULT_USERS: Record<string, any> = {};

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
            throw new Error(`无法解析用户数据文件：${base64Error.message}`);
          }
        }
      } catch (error: any) {
        console.error('❌ [文件存储] 所有解析方式都失败:', error);
        throw error;
      }
      
      const data = parsedData;
      console.log('✅ [文件存储] 已加载用户数据:', {
        userCount: Object.keys(data).length,
        usernames: Object.keys(data),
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
type OpenSession = { password: string; mnemonic?: string; wallets: any[] };

class LocalServer {
  private storage: FileStorage;
  private initialized: boolean = false;
  private sessions = new Map<string, OpenSession>();
  private orderState: { markets: Record<string, unknown>; leverage: Record<string, number> } | null = null;

  constructor() {
    this.storage = storage;
  }

  private publicWallets(wallets: any[] = []) {
    return wallets.map((wallet) => ({ name: wallet?.name, address: wallet?.address }));
  }

  private async unlockRecord(user: any, password: string): Promise<VaultSecrets | null> {
    if (user?.vault) return openSecrets(user.vault, password);
    return null;
  }

  private async migratePlaintextUsers(users: Record<string, any>): Promise<Record<string, any>> {
    let changed = false;
    for (const [username, user] of Object.entries(users || {})) {
      if (!user || typeof user !== 'object' || user.vault || typeof user.password !== 'string' || !user.password) continue;
      const wallets = Array.isArray(user.wallets) ? user.wallets : [];
      users[username] = {
        vault: await sealSecrets(user.password, { mnemonic: user.mnemonic || '', wallets }),
        wallets: this.publicWallets(wallets)
      };
      changed = true;
    }
    if (changed) await this.storage.saveUsers(users);
    return users;
  }

  private async writeSecrets(users: Record<string, any>, username: string, password: string, secrets: VaultSecrets) {
    const wallets = Array.isArray(secrets.wallets) ? secrets.wallets : [];
    users[username] = {
      vault: await sealSecrets(password, { mnemonic: secrets.mnemonic || '', wallets }),
      wallets: this.publicWallets(wallets)
    };
    this.sessions.set(username, { password, mnemonic: secrets.mnemonic, wallets });
    await this.storage.saveUsers(users);
  }

  private async requireOpen(username: string, users: Record<string, any>) {
    const open = this.sessions.get(username);
    if (!open || !users[username]) throw new Error('钱包已锁定');
    return open;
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
    const users = await this.storage.loadUsers();
    await this.migratePlaintextUsers(users);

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
      } else if (path === '/api/mnemonic' && method === 'POST') {
        return await this.handleGetMnemonic(body);
      } else if (path === '/api/onramper/widget' && method === 'POST') {
        return this.handleOnramperWidget(body);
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
      } else if (path === '/api/aegis/book' && method === 'GET') {
        return viewBook(await this.loadOrderState(), urlObj.searchParams.get('market') || '');
      } else if (path === '/api/aegis/orders' && method === 'GET') {
        return accountOrders(await this.loadOrderState(), urlObj.searchParams.get('market') || '', urlObj.searchParams.get('account') || '');
      } else if (path === '/api/aegis/order' && method === 'POST') {
        return await this.handleAegisOrder(body);
      }

      throw new Error(`Unknown route: ${method} ${path}`);
    } catch (error: any) {
      console.error('❌ API Error:', error);
      throw error;
    }
  }

  private async loadOrderState() {
    if (this.orderState) return this.orderState;
    try {
      await this.storage.ensureDataDir();
      const result = await Filesystem.readFile({ path: ORDER_FILE_PATH, directory: Directory.Data });
      const raw = String(result.data || '');
      try {
        this.orderState = JSON.parse(raw);
      } catch {
        this.orderState = JSON.parse(decodeURIComponent(escape(atob(raw))));
      }
    } catch {
      this.orderState = emptyBook();
    }
    return this.orderState;
  }

  private async saveOrderState(state: { markets: Record<string, unknown>; leverage: Record<string, number> }) {
    this.orderState = state;
    await this.storage.ensureDataDir();
    await Filesystem.writeFile({
      path: ORDER_FILE_PATH,
      data: btoa(unescape(encodeURIComponent(JSON.stringify(state)))),
      directory: Directory.Data
    });
  }

  private async handleAegisOrder(body: any) {
    const signer = verifyMessage(orderMessage(body || {}), String(body?.signature || ''));
    if (signer.toLowerCase() !== String(body?.account || '').toLowerCase()) {
      throw new Error('签名和账户不一致');
    }
    const applied = applyOrder(await this.loadOrderState(), body || {});
    await this.saveOrderState(applied.state);
    return { ok: true, ...applied.result };
  }

  private handleOnramperWidget(body: any): { url: string; addressLocked: boolean } {
    const apiKey = import.meta.env.VITE_ONRAMPER_API_KEY || '';
    if (!apiKey) throw new Error('请先在 .env 填写 VITE_ONRAMPER_API_KEY');
    const fields = { ...(body?.fields || {}) };
    const url = new URL(String(apiKey).startsWith('pk_test_') ? 'https://buy.onramper.dev' : 'https://buy.onramper.com');
    url.searchParams.set('apiKey', apiKey);
    for (const [key, value] of Object.entries(fields)) {
      if (value == null || value === '' || key === 'apiKey') continue;
      url.searchParams.set(key, String(value));
    }
    return { url: url.toString(), addressLocked: Boolean(fields.wallets || fields.networkWallets) };
  }

  private async handleGetMnemonic(body: any): Promise<{ mnemonic: string }> {
    const { username, password } = body || {};
    if (!username || !password) throw new Error('Username and password are required');
    const users = await this.storage.loadUsers();
    const secrets = await this.unlockRecord(users[username], password);
    if (!secrets) throw new Error('Invalid credentials');
    if (!users[username].vault) await this.writeSecrets(users, username, password, secrets);
    else this.sessions.set(username, { password, mnemonic: secrets.mnemonic, wallets: secrets.wallets || [] });
    const savedOnWallet = (secrets.wallets || []).find((wallet) => typeof wallet?.mnemonic === 'string' && wallet.mnemonic.trim());
    const mnemonic = String(secrets.mnemonic || savedOnWallet?.mnemonic || '').trim();
    if (!mnemonic) throw new Error('没有保存助记词');
    return { mnemonic };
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

    // 从助记词生成多链钱包（4个：ETH, BTC, SOL, AEG）
    const wallets = generateWalletsFromMnemonic(finalMnemonic, 4);
    console.log('✅ [本地服务器] 生成钱包数量:', wallets.length);

    await this.writeSecrets(users, username, password, { mnemonic: finalMnemonic, wallets });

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
    let matched = '';
    let secrets: VaultSecrets | null = null;
    for (const name of Object.keys(users || {})) {
      secrets = await this.unlockRecord(users[name], password);
      if (secrets) {
        matched = name;
        break;
      }
    }
    if (!matched || !secrets) throw new Error('Invalid credentials');
    if (!users[matched].vault) {
      await this.writeSecrets(users, matched, password, secrets);
    } else {
      this.sessions.set(matched, { password, mnemonic: secrets.mnemonic, wallets: secrets.wallets || [] });
    }
    const wallets = secrets.wallets || [];
    const preferredWallet = wallets.length ? { name: wallets[0].name, address: wallets[0].address } : null;
    return { message: 'Login successful', username: matched, preferredWallet };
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
    if (!user) throw new Error('Invalid credentials');
    const secrets = await this.unlockRecord(user, password);
    if (!secrets) throw new Error('Invalid credentials');
    if (!user.vault) {
      await this.writeSecrets(users, username, password, secrets);
    } else {
      this.sessions.set(username, { password, mnemonic: secrets.mnemonic, wallets: secrets.wallets || [] });
    }
    const wallets = secrets.wallets || [];
    const preferredWallet = wallets.length ? { name: wallets[0].name, address: wallets[0].address } : null;
    return { message: 'Login successful', preferredWallet };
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
    if (!user) throw new Error('User not found');
    const open = this.sessions.get(username);
    if (!open) throw new Error('钱包已锁定');
    return open.wallets;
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
    const open = await this.requireOpen(username, users);
    open.wallets = [...open.wallets, wallet];
    await this.writeSecrets(users, username, open.password, open);
    return wallet;
  }

  private async handleDeleteWallet(username: string, body: any): Promise<any> {
    const walletIndex = Number(body?.index);
    const users = await this.storage.loadUsers();
    const open = await this.requireOpen(username, users);
    if (!Number.isInteger(walletIndex) || walletIndex < 0 || walletIndex >= open.wallets.length) {
      throw new Error('Wallet not found');
    }
    open.wallets.splice(walletIndex, 1);
    await this.writeSecrets(users, username, open.password, open);
    return { success: true, wallets: open.wallets };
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
    const open = await this.requireOpen(username, users);
    open.wallets = [...open.wallets, wallet];
    await this.writeSecrets(users, username, open.password, open);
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
    const secrets = await this.unlockRecord(users[username], currentPassword);
    if (!secrets) throw new Error('Invalid current password');
    await this.writeSecrets(users, username, newPassword, secrets);
    return { message: 'Password changed successfully' };
  }

  private async handleDeleteAccount(body: any): Promise<any> {
    const { username, password } = body || {};
    if (!username || !password) {
      throw new Error('Username and password are required');
    }
    const users = await this.storage.loadUsers();
    const secrets = await this.unlockRecord(users[username], password);
    if (!secrets) throw new Error('Invalid current password');
    delete users[username];
    this.sessions.delete(username);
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

