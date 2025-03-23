import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// 配置CORS
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:3003', 'http://localhost:3001'],
  credentials: true
}));

// 配置中间件
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 请求日志中间件
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  console.log('Body:', req.body);
  next();
});

// 数据文件路径
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const CONNECTIONS_FILE = path.join(DATA_DIR, 'connections.json');

// 确保数据目录存在
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  console.log('Created data directory:', DATA_DIR);
}

// 默认用户数据
const DEFAULT_USERS = {
  'test': {
    password: 'test123',
    wallets: [{
      name: 'Main Wallet',
      address: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
      privateKey: '0x0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    }]
  }
};

// 默认连接数据
const DEFAULT_CONNECTIONS = {};

// 如果users.json不存在，创建它
if (!fs.existsSync(USERS_FILE)) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(DEFAULT_USERS, null, 2));
  console.log('Created users file with default data:', USERS_FILE);
}

// 如果connections.json不存在，创建它
if (!fs.existsSync(CONNECTIONS_FILE)) {
  fs.writeFileSync(CONNECTIONS_FILE, JSON.stringify(DEFAULT_CONNECTIONS, null, 2));
  console.log('Created connections file with default data:', CONNECTIONS_FILE);
}

// 读取用户数据
function readUsers() {
  try {
    const data = fs.readFileSync(USERS_FILE, 'utf8');
    console.log('Read users data:', data);
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading users file:', error);
    return DEFAULT_USERS;
  }
}

// 写入用户数据
function writeUsers(users) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
    console.log('Wrote users data:', JSON.stringify(users, null, 2));
  } catch (error) {
    console.error('Error writing users file:', error);
    throw error;
  }
}

// 读取连接数据
function readConnections() {
  try {
    const data = fs.readFileSync(CONNECTIONS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading connections file:', error);
    return DEFAULT_CONNECTIONS;
  }
}

// 写入连接数据
function writeConnections(connections) {
  try {
    fs.writeFileSync(CONNECTIONS_FILE, JSON.stringify(connections, null, 2));
  } catch (error) {
    console.error('Error writing connections file:', error);
    throw error;
  }
}

// API路由

// RPC端点
app.post('/rpc', async (req, res) => {
  const { jsonrpc, method, params, id } = req.body;

  if (jsonrpc !== '2.0') {
    return res.json({
      jsonrpc: '2.0',
      error: { code: -32600, message: 'Invalid Request' },
      id
    });
  }

  try {
    let result;
    switch (method) {
      case 'connect': {
        const { appId, appName } = params;
        const connections = readConnections();
        
        // 检查是否已经连接
        if (connections[appId]) {
          result = { address: connections[appId].address };
        } else {
          // 创建待处理的连接请求
          connections[appId] = {
            appName,
            status: 'pending',
            timestamp: Date.now()
          };
          writeConnections(connections);
          
          // 等待用户确认
          let attempts = 0;
          while (attempts < 300) { // 最多等待30秒
            const currentConnections = readConnections();
            if (currentConnections[appId].status === 'approved') {
              result = { address: currentConnections[appId].address };
              break;
            } else if (currentConnections[appId].status === 'rejected') {
              throw new Error('用户拒绝连接');
            }
            await new Promise(resolve => setTimeout(resolve, 100));
            attempts++;
          }
          
          if (attempts >= 300) {
            throw new Error('连接请求超时');
          }
        }
        break;
      }

      case 'disconnect': {
        const { appId } = params;
        const connections = readConnections();
        delete connections[appId];
        writeConnections(connections);
        result = true;
        break;
      }

      case 'getAddress': {
        const { appId } = params;
        const connections = readConnections();
        const connection = connections[appId];
        if (!connection || connection.status !== 'approved') {
          throw new Error('未连接');
        }
        result = connection.address;
        break;
      }

      default:
        throw new Error('方法不存在');
    }

    res.json({
      jsonrpc: '2.0',
      result,
      id
    });
  } catch (error) {
    res.json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: error.message
      },
      id
    });
  }
});

// 更新连接状态
app.post('/api/connections/:appId/update', (req, res) => {
  try {
    const { appId } = req.params;
    const { status, address } = req.body;
    
    const connections = readConnections();
    if (!connections[appId]) {
      return res.status(404).json({ error: '连接请求不存在' });
    }

    connections[appId] = {
      ...connections[appId],
      status,
      address,
      updatedAt: Date.now()
    };

    writeConnections(connections);
    res.json({ message: '连接状态已更新' });
  } catch (error) {
    res.status(500).json({ error: '内部服务器错误' });
  }
});

// 用户注册
app.post('/api/register', (req, res) => {
  console.log('Register endpoint hit');
  try {
    const { username, password } = req.body;
    console.log('Registration request:', { username, password });

    const users = readUsers();
    if (users[username]) {
      console.log('Username already taken:', username);
      return res.status(400).json({ error: 'Username already taken' });
    }

    users[username] = {
      password,
      wallets: []
    };

    writeUsers(users);
    console.log('User registered successfully:', username);
    res.status(201).json({ message: 'User registered successfully' });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 用户登录
app.post('/api/login', (req, res) => {
  console.log('Login endpoint hit');
  try {
    const { username, password } = req.body;
    console.log('Login attempt:', { username });

    const users = readUsers();
    const user = users[username];

    if (!user || user.password !== password) {
      console.log('Login failed - Invalid credentials:', username);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // 获取用户的首选钱包（第一个钱包）
    const preferredWallet = user.wallets.length > 0 ? {
      name: user.wallets[0].name,
      address: user.wallets[0].address
    } : null;

    console.log('Login successful:', username);
    res.json({ 
      message: 'Login successful',
      preferredWallet
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 获取用户钱包列表
app.get('/api/wallets/:username', (req, res) => {
  console.log('Get wallets endpoint hit');
  try {
    const { username } = req.params;
    console.log('Getting wallets for user:', username);

    const users = readUsers();
    const user = users[username];

    if (!user) {
      console.log('User not found:', username);
      return res.status(404).json({ error: 'User not found' });
    }

    console.log('Found wallets for user:', { username, count: user.wallets.length });
    res.json(user.wallets);
  } catch (error) {
    console.error('Get wallets error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 创建新钱包
app.post('/api/wallets/:username', (req, res) => {
  console.log('Create wallet endpoint hit');
  try {
    const { username } = req.params;
    const { wallet } = req.body;
    console.log('Creating wallet for user:', { username, walletName: wallet.name });

    const users = readUsers();
    const user = users[username];

    if (!user) {
      console.log('User not found:', username);
      return res.status(404).json({ error: 'User not found' });
    }

    // 检查钱包名称是否已存在
    if (user.wallets.some(w => w.name === wallet.name)) {
      console.log('Wallet name already exists:', wallet.name);
      return res.status(400).json({ error: 'Wallet name already exists' });
    }

    user.wallets.push(wallet);
    writeUsers(users);

    console.log('Wallet created successfully:', { username, walletName: wallet.name });
    res.status(201).json(wallet);
  } catch (error) {
    console.error('Create wallet error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 修改密码
app.post('/api/auth/change-password', (req, res) => {
  console.log('Change password endpoint hit');
  try {
    const { username, currentPassword, newPassword } = req.body;
    console.log('Changing password for user:', username);

    const users = readUsers();
    const user = users[username];

    if (!user) {
      console.log('User not found:', username);
      return res.status(404).json({ error: 'User not found' });
    }

    // 验证当前密码
    if (user.password !== currentPassword) {
      console.log('Invalid current password for user:', username);
      return res.status(401).json({ error: 'Invalid current password' });
    }

    // 更新密码
    user.password = newPassword;
    writeUsers(users);

    console.log('Password changed successfully for user:', username);
    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 导入已有钱包
app.post('/api/wallets/:username/import', (req, res) => {
  console.log('Import wallet endpoint hit');
  try {
    const { username } = req.params;
    const { wallet } = req.body;
    console.log('Importing wallet for user:', { username, walletName: wallet.name });

    const users = readUsers();
    const user = users[username];

    if (!user) {
      console.log('User not found:', username);
      return res.status(404).json({ error: 'User not found' });
    }

    // 检查钱包名称是否已存在
    if (user.wallets.some(w => w.name === wallet.name)) {
      console.log('Wallet name already exists:', wallet.name);
      return res.status(400).json({ error: 'Wallet name already exists' });
    }

    // 检查钱包地址是否已存在
    if (user.wallets.some(w => w.address === wallet.address)) {
      console.log('Wallet address already exists:', wallet.address);
      return res.status(400).json({ error: 'Wallet already imported' });
    }

    user.wallets.push(wallet);
    writeUsers(users);

    console.log('Wallet imported successfully:', { username, walletName: wallet.name });
    res.status(201).json(wallet);
  } catch (error) {
    console.error('Import wallet error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 404处理
app.use((req, res) => {
  console.log('404 - Not found:', req.url);
  res.status(404).json({ error: 'Not found' });
});

const PORT = 3003;
app.listen(PORT, () => {
  console.log('===============================');
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`CORS enabled for http://localhost:5173`);
  console.log(`Data directory: ${DATA_DIR}`);
  console.log('Server started successfully');
  console.log('===============================');

  // 打印初始用户数据
  console.log('Initial users data:', readUsers());
});