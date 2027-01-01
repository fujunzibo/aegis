import express from 'express';
import cors from 'cors';
import https from 'https';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { openSecrets, sealSecrets } from '../extension/vault.js';
import { hashClientIp, signOnramperWidgetUrl } from './server/onramperSign.js';
import { createAegisOrderRouter } from './server/aegisOrderBook.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readProjectEnv(name) {
  if (process.env[name]) return process.env[name];
  try {
    const text = fs.readFileSync(path.join(__dirname, '../.env'), 'utf8');
    const line = text.split(/\r?\n/).find((item) => item.startsWith(`${name}=`));
    if (!line) return '';
    return line.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
  } catch {
    return '';
  }
}

// 助记词钱包生成函数 - 生成4种类型的多链钱包
const generateWalletsFromMnemonic = async (mnemonic, walletCount = 4) => {
  const wallets = [];
  
  // ETH、BTC、SOL，以及 Aegis 网络上的 AEG
  const networkTypes = ['ETHEREUM', 'BITCOIN', 'SOLANA', 'AEGIS'];
  
  for (let i = 0; i < walletCount && i < networkTypes.length; i++) {
    const wallet = await generateWalletFromMnemonic(mnemonic, i, networkTypes[i]);
    wallets.push(wallet);
  }
  
  return wallets;
};

const generateWalletFromMnemonic = async (mnemonic, index = 0, networkType = 'ETHEREUM') => {
  // 使用确定性算法生成钱包
  const seed = await generateSeedFromMnemonic(mnemonic, index);
  const wallet = await generateWalletFromSeed(seed, networkType);
  
  return {
    name: `${networkType}_${index + 1}`,
    address: wallet.address,
    privateKey: wallet.privateKey,
    mnemonic: index === 0 ? mnemonic : undefined, // 只在第一个钱包中保存助记词
    derivationPath: getDerivationPath(networkType, index), // 根据网络类型生成路径
    networkType: networkType
  };
};

// 根据网络类型生成派生路径
const getDerivationPath = (networkType, index) => {
  const paths = {
    'ETHEREUM': `m/44'/60'/0'/0/${index}`,
    'BITCOIN': `m/44'/0'/0'/0/${index}`,
    'SOLANA': `m/44'/501'/0'/0'/${index}`,
    'AEGIS': `m/44'/60'/0'/0/1`
  };
  return paths[networkType] || `m/44'/60'/0'/0/${index}`;
};

const generateSeedFromMnemonic = async (mnemonic, index) => {
  // 使用助记词和索引生成确定性种子
  const combined = mnemonic + index.toString() + 'salt';
  const crypto = await import('crypto');
  const hash = crypto.createHash('sha256').update(combined).digest('hex');
  return hash;
};

const generateWalletFromSeed = async (seed, networkType = 'ETHEREUM') => {
  // 使用种子生成确定性的私钥和地址
  const privateKey = await generatePrivateKeyFromSeed(seed);
  const address = await generateAddressFromPrivateKey(privateKey, networkType);
  
  return {
    address,
    privateKey
  };
};

const generatePrivateKeyFromSeed = async (seed) => {
  // 使用种子生成确定性的私钥
  let hash = seed;
  const crypto = await import('crypto');
  for (let i = 0; i < 1000; i++) {
    hash = crypto.createHash('sha256').update(hash).digest('hex');
  }
  return '0x' + hash.slice(0, 64);
};

const generateAddressFromPrivateKey = async (privateKey, networkType = 'ETHEREUM') => {
  const crypto = await import('crypto');
  const addressHash = crypto.createHash('sha256').update(privateKey).digest('hex');
  
  // 根据网络类型生成不同格式的地址
  switch (networkType) {
    case 'ETHEREUM':
      return '0x' + addressHash.slice(0, 40);
    case 'BITCOIN':
      // 简化的比特币地址生成（实际应用中需要使用更复杂的算法）
      return 'bc1q' + addressHash.slice(0, 36);
    case 'SOLANA':
      // 简化的Solana地址生成（实际应用中需要使用Base58编码）
      return addressHash.slice(0, 44);
    case 'AEGIS':
      return '0x' + addressHash.slice(0, 40);
    default:
      return '0x' + addressHash.slice(0, 40);
  }
};

const app = express();

// 配置CORS
app.use(cors({
  origin: [
    'http://localhost:5173', 
    'http://localhost:5174', 
    'https://localhost:5173',
    'https://localhost:5174',
    'http://127.0.0.1:5173',
    'https://127.0.0.1:5173',
    'http://localhost:3003', 
    'https://localhost:3003',
    'http://localhost:3001',
    'https://localhost:3001'
  ],
  credentials: true
}));

// 配置中间件
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 请求日志中间件
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  
  // 设置超时，确保响应不会挂起
  res.setTimeout(30000, () => {
    if (!res.headersSent) {
      console.error(`⏱️ 请求超时: ${req.method} ${req.url}`);
      res.status(504).json({ error: 'Request timeout' });
    }
  });
  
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

const DEFAULT_USERS = {};
const openSessions = new Map();

function publicWallets(wallets = []) {
  return (Array.isArray(wallets) ? wallets : []).map((wallet) => ({
    name: wallet?.name,
    address: wallet?.address
  }));
}

async function unlockStoredUser(user, password) {
  if (user?.vault) return openSecrets(user.vault, password);
  return null;
}

async function migratePlaintextUsers() {
  const users = readUsers();
  let changed = false;
  for (const [username, user] of Object.entries(users || {})) {
    if (!user || typeof user !== 'object' || user.vault || typeof user.password !== 'string' || !user.password) continue;
    const wallets = Array.isArray(user.wallets) ? user.wallets : [];
    users[username] = {
      vault: await sealSecrets(user.password, { mnemonic: user.mnemonic || '', wallets }),
      wallets: publicWallets(wallets)
    };
    changed = true;
  }
  if (changed) writeUsers(users);
}

function rememberSession(username, password, secrets) {
  openSessions.set(username, {
    password,
    mnemonic: secrets?.mnemonic,
    wallets: Array.isArray(secrets?.wallets) ? secrets.wallets : []
  });
}

async function persistSecrets(users, username, password, secrets) {
  const wallets = Array.isArray(secrets?.wallets) ? secrets.wallets : [];
  users[username] = {
    vault: await sealSecrets(password, { mnemonic: secrets?.mnemonic || '', wallets }),
    wallets: publicWallets(wallets)
  };
  rememberSession(username, password, secrets);
  writeUsers(users);
}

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
    const users = JSON.parse(data);
    console.log('Read users data:', { userCount: Object.keys(users || {}).length });
    return users;
  } catch (error) {
    console.error('Error reading users file:', error);
    return DEFAULT_USERS;
  }
}

// 写入用户数据
function writeUsers(users) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
    console.log('Wrote users data:', { userCount: Object.keys(users || {}).length });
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

// 健康检查端点
app.get('/api/health', (req, res) => {
  console.log('Health check endpoint hit');
  res.json({ 
    status: 'ok', 
    message: 'Server is running',
    timestamp: new Date().toISOString()
  });
});

// 读取 users.json 文件（Web 平台使用）
app.get('/api/data/users.json', (req, res) => {
  try {
    const users = readUsers();
    const visible = {};
    for (const [name, user] of Object.entries(users || {})) {
      visible[name] = { wallets: publicWallets(user?.wallets) };
    }
    res.setHeader('Content-Type', 'application/json');
    res.json(visible);
  } catch (error) {
    console.error('Error reading users.json:', error);
    res.status(500).json({ error: 'Failed to read users.json' });
  }
});

// 写入 users.json 文件（Web 平台使用）
app.put('/api/data/users.json', (req, res) => {
  try {
    res.status(403).json({ error: '请使用登录和钱包接口保存账户' });
  } catch (error) {
    console.error('Error writing users.json:', error);
    res.status(500).json({ error: 'Failed to write users.json' });
  }
});

const SOLANA_RPC_UPSTREAMS = [
  'https://solana.publicnode.com',
  'https://rpc.ankr.com/solana',
  'https://solana.drpc.org'
];

app.post('/api/rpc/solana', async (req, res) => {
  let lastError = 'Solana RPC unavailable';
  for (const upstream of SOLANA_RPC_UPSTREAMS) {
    try {
      const response = await fetch(upstream, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.body ?? {})
      });
      const data = await response.json();
      if (response.ok && !data?.error) {
        return res.json(data);
      }
      lastError = data?.error?.message || `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
  }
  return res.status(502).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: lastError },
    id: req.body?.id ?? null
  });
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
app.post('/api/register', async (req, res) => {
  console.log('Register endpoint hit');
  try {
    const { username, password, mnemonic } = req.body;
    console.log('Registration request:', { username, hasMnemonic: !!mnemonic });

    const users = readUsers();
    if (users[username]) {
      console.log('Username already taken:', username);
      return res.status(400).json({ error: 'Username already taken' });
    }

    // 如果没有提供助记词，生成一个新的
    let finalMnemonic = mnemonic;
    if (!finalMnemonic) {
      // 使用BIP39标准助记词词库
      const words = [
        'abandon', 'ability', 'able', 'about', 'above', 'absent', 'absorb', 'abstract', 'absurd', 'abuse',
        'access', 'accident', 'account', 'accuse', 'achieve', 'acid', 'acoustic', 'acquire', 'across', 'act',
        'action', 'actor', 'actress', 'actual', 'adapt', 'add', 'addict', 'address', 'adjust', 'admit',
        'adult', 'advance', 'advice', 'aerobic', 'affair', 'afford', 'afraid', 'again', 'age', 'agent',
        'agree', 'ahead', 'aim', 'air', 'airport', 'aisle', 'alarm', 'album', 'alcohol', 'alert',
        'alien', 'all', 'alley', 'allow', 'almost', 'alone', 'alpha', 'already', 'also', 'alter',
        'always', 'amateur', 'amazing', 'among', 'amount', 'amused', 'analyst', 'anchor', 'ancient', 'anger',
        'angle', 'angry', 'animal', 'ankle', 'announce', 'annual', 'another', 'answer', 'antenna', 'antique',
        'anxiety', 'any', 'apart', 'apology', 'appear', 'apple', 'approve', 'april', 'arch', 'arctic',
        'area', 'arena', 'argue', 'arm', 'armed', 'armor', 'army', 'around', 'arrange', 'arrest'
      ];
      
      finalMnemonic = Array.from({length: 12}, () => words[Math.floor(Math.random() * words.length)]).join(' ');
      console.log('Generated new mnemonic for user:', username);
    }

    // 使用助记词生成4种类型的多链钱包
    const wallets = await generateWalletsFromMnemonic(finalMnemonic, 4);
    console.log('Generated multi-chain wallets from mnemonic:', wallets.length);
    console.log('Wallet types:', wallets.map(w => w.networkType));

    await persistSecrets(users, username, password, { mnemonic: finalMnemonic, wallets });
    console.log('User registered successfully:', username, 'with', wallets.length, 'wallets');
    res.status(201).json({ 
      message: 'User registered successfully',
      mnemonic: finalMnemonic,
      walletCount: wallets.length
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 从助记词生成单个钱包API
app.post('/api/generate-wallet-from-mnemonic', async (req, res) => {
  console.log('Generate wallet from mnemonic endpoint hit');
  try {
    const { mnemonic, networkType, index } = req.body;
    console.log('Generate wallet request:', { networkType, index, hasMnemonic: !!mnemonic });

    // 验证助记词
    if (!mnemonic || mnemonic.trim().split(' ').length !== 12) {
      return res.status(400).json({ error: 'Invalid mnemonic phrase' });
    }

    // 从助记词生成指定类型的钱包
    const wallet = await generateWalletFromMnemonic(mnemonic, index || 0, networkType || 'ETHEREUM');
    
    console.log('Wallet generated successfully:', { networkType: wallet.networkType, address: wallet.address });
    
    res.status(200).json({ 
      message: 'Wallet generated successfully',
      address: wallet.address,
      privateKey: wallet.privateKey,
      networkType: wallet.networkType,
      derivationPath: wallet.derivationPath
    });
  } catch (error) {
    console.error('Generate wallet error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 钱包恢复API
app.post('/api/recover-wallets', async (req, res) => {
  console.log('Recover wallets endpoint hit');
  try {
    const { username, mnemonic } = req.body;
    console.log('Recover wallets request:', { username, hasMnemonic: !!mnemonic });

    const users = readUsers();
    if (!users[username]) {
      return res.status(404).json({ error: 'User not found' });
    }

    // 验证助记词
    if (!mnemonic || mnemonic.trim().split(' ').length !== 12) {
      return res.status(400).json({ error: 'Invalid mnemonic phrase' });
    }

    // 从助记词恢复4种类型的多链钱包
    const open = openSessions.get(username);
    if (!open) {
      return res.status(401).json({ error: '钱包已锁定' });
    }
    const recoveredWallets = await generateWalletsFromMnemonic(mnemonic, 4);
    await persistSecrets(users, username, open.password, { mnemonic, wallets: recoveredWallets });
    console.log('Wallets recovered successfully for user:', username);
    
    res.status(200).json({ 
      message: 'Wallets recovered successfully',
      wallets: recoveredWallets,
      walletCount: recoveredWallets.length
    });
  } catch (error) {
    console.error('Recover wallets error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

function savedMnemonic(secrets) {
  const savedOnWallet = (secrets?.wallets || []).find((wallet) => typeof wallet?.mnemonic === 'string' && wallet.mnemonic.trim());
  return String(secrets?.mnemonic || savedOnWallet?.mnemonic || '').trim();
}

app.post('/api/mnemonic', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }
    const users = readUsers();
    const secrets = await unlockStoredUser(users[username], password);
    if (!secrets) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    rememberSession(username, password, secrets);
    const mnemonic = savedMnemonic(secrets);
    if (!mnemonic) {
      return res.status(404).json({ error: '没有保存助记词' });
    }
    res.json({ mnemonic });
  } catch (error) {
    console.error('Read mnemonic error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/onramper/widget', (req, res) => {
  try {
    const apiKey = readProjectEnv('ONRAMPER_API_KEY') || readProjectEnv('VITE_ONRAMPER_API_KEY');
    if (!apiKey) {
      return res.status(400).json({ error: '请先在 .env 填写 VITE_ONRAMPER_API_KEY' });
    }
    const fields = { ...(req.body?.fields || {}), apiKey };
    const signingKey = readProjectEnv('ONRAMPER_SIGNING_KEY');
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (signingKey && (fields.wallets || fields.networkWallets)) {
      fields.endUserIpHash = hashClientIp(forwarded || req.ip || '');
      const url = signOnramperWidgetUrl(signingKey, fields);
      return res.json({ url, addressLocked: true });
    }
    const url = new URL(String(apiKey).startsWith('pk_test_') ? 'https://buy.onramper.dev' : 'https://buy.onramper.com');
    url.searchParams.set('apiKey', apiKey);
    if (fields.enableCountrySelector) url.searchParams.set('enableCountrySelector', fields.enableCountrySelector);
    return res.json({ url: url.toString(), addressLocked: false });
  } catch (error) {
    console.error('Onramper widget error:', error instanceof Error ? error.message : 'sign failed');
    return res.status(500).json({ error: 'Onramper 签名失败，请检查 ONRAMPER_SIGNING_KEY' });
  }
});

// 用户登录
app.post('/api/login', async (req, res) => {
  console.log('Login endpoint hit');
  try {
    const { username, password } = req.body;
    console.log('Login attempt:', { username });

    const users = readUsers();
    const user = users[username];
    const secrets = await unlockStoredUser(user, password);

    if (!secrets) {
      console.log('Login failed - Invalid credentials:', username);
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    if (!user.vault) await persistSecrets(users, username, password, secrets);
    else rememberSession(username, password, secrets);

    const wallets = secrets.wallets || [];
    const preferredWallet = wallets.length > 0 ? {
      name: wallets[0].name,
      address: wallets[0].address
    } : null;

    console.log('Login successful:', username);
    res.json({ 
      message: 'Login successful',
      username,
      preferredWallet
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/unlock', async (req, res) => {
  try {
    const { password } = req.body || {};
    if (!password) {
      return res.status(400).json({ error: 'Password is required' });
    }
    const users = readUsers();
    let username = '';
    let secrets = null;
    for (const name of Object.keys(users || {})) {
      secrets = await unlockStoredUser(users[name], password);
      if (secrets) {
        username = name;
        break;
      }
    }
    if (!username || !secrets) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    rememberSession(username, password, secrets);
    const wallets = secrets.wallets || [];
    const preferredWallet = wallets.length ? {
      name: wallets[0].name,
      address: wallets[0].address
    } : null;
    res.json({
      message: 'Login successful',
      username,
      preferredWallet
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/usernames', (_req, res) => {
  try {
    const users = readUsers();
    res.json({ usernames: Object.keys(users || {}) });
  } catch (error) {
    console.error('List usernames error:', error);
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

    const open = openSessions.get(username);
    const wallets = open?.wallets || publicWallets(user.wallets);
    console.log('Found wallets for user:', { username, count: wallets.length });
    
    if (!res.headersSent) {
      if (!open) return res.status(401).json({ error: '钱包已锁定' });
      res.json(wallets);
    }
  } catch (error) {
    console.error('Get wallets error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error', details: error.message });
    }
  }
});

// 创建新钱包
app.post('/api/wallets/:username', async (req, res) => {
  console.log('Create wallet endpoint hit');
  try {
    const { username } = req.params;
    const { wallet } = req.body;
    console.log('Creating wallet for user:', { username, walletName: wallet?.name });

    const users = readUsers();
    const open = openSessions.get(username);

    if (!open || !users[username]) {
      console.log('User not found:', username);
      return res.status(401).json({ error: '钱包已锁定' });
    }

    if (open.wallets.some(w => w.name === wallet.name)) {
      console.log('Wallet name already exists:', wallet.name);
      return res.status(400).json({ error: 'Wallet name already exists' });
    }

    open.wallets = [...open.wallets, wallet];
    await persistSecrets(users, username, open.password, open);

    console.log('Wallet created successfully:', { username, walletName: wallet.name });
    res.status(201).json(wallet);
  } catch (error) {
    console.error('Create wallet error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 修改密码
app.post('/api/auth/change-password', async (req, res) => {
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

    const secrets = await unlockStoredUser(user, currentPassword);
    if (!secrets) {
      console.log('Invalid current password for user:', username);
      return res.status(401).json({ error: 'Invalid current password' });
    }

    await persistSecrets(users, username, newPassword, secrets);

    console.log('Password changed successfully for user:', username);
    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/auth/delete-account', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const users = readUsers();
    const user = users[username];
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    const secrets = await unlockStoredUser(user, password);
    if (!secrets) {
      return res.status(401).json({ error: 'Invalid current password' });
    }
    delete users[username];
    openSessions.delete(username);
    writeUsers(users);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/wallets/:username/delete', async (req, res) => {
  try {
    const { username } = req.params;
    const walletIndex = Number(req.body?.index);
    const users = readUsers();
    const open = openSessions.get(username);
    if (!open || !users[username]) {
      return res.status(401).json({ error: '钱包已锁定' });
    }
    if (!Number.isInteger(walletIndex) || walletIndex < 0 || walletIndex >= open.wallets.length) {
      return res.status(404).json({ error: 'Wallet not found' });
    }
    open.wallets.splice(walletIndex, 1);
    await persistSecrets(users, username, open.password, open);
    res.json({ success: true, wallets: open.wallets });
  } catch (error) {
    console.error('Delete wallet error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 导入已有钱包
app.post('/api/wallets/:username/import', async (req, res) => {
  console.log('Import wallet endpoint hit');
  try {
    const { username } = req.params;
    const { wallet } = req.body;
    console.log('Importing wallet for user:', { username, walletName: wallet?.name });

    const users = readUsers();
    const open = openSessions.get(username);

    if (!open || !users[username]) {
      console.log('User not found:', username);
      return res.status(401).json({ error: '钱包已锁定' });
    }

    if (open.wallets.some(w => w.name === wallet.name)) {
      console.log('Wallet name already exists:', wallet.name);
      return res.status(400).json({ error: 'Wallet name already exists' });
    }

    if (open.wallets.some(w => w.address === wallet.address)) {
      console.log('Wallet address already exists:', wallet.address);
      return res.status(400).json({ error: 'Wallet already imported' });
    }

    open.wallets = [...open.wallets, wallet];
    await persistSecrets(users, username, open.password, open);

    console.log('Wallet imported successfully:', { username, walletName: wallet.name });
    res.status(201).json(wallet);
  } catch (error) {
    console.error('Import wallet error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.use('/api/aegis', createAegisOrderRouter());

// 全局错误处理中间件（必须在所有路由之后）
app.use((err, req, res, next) => {
  console.error('❌ 全局错误处理:', err);
  if (!res.headersSent) {
    res.status(500).json({ 
      error: 'Internal server error', 
      message: err.message || 'Unknown error',
      path: req.path
    });
  }
});

const NFT_MARKET_FILE = path.join(DATA_DIR, 'nft-markets.json');
const OFFICIAL_NFT_MARKETS = {
  '2000251': '0x07598dD524E116d5018aF655D0fD0E0f07A751ed',
  '200025': '0x4A7e4e1Bec71E8D85625E362c4d05F5b43119b90'
};

function readNftMarkets() {
  try {
    return { ...JSON.parse(fs.readFileSync(NFT_MARKET_FILE, 'utf8')), ...OFFICIAL_NFT_MARKETS };
  } catch {
    return { ...OFFICIAL_NFT_MARKETS };
  }
}

app.get('/api/nft-market/:chainId', (req, res) => {
  const markets = readNftMarkets();
  res.json({ address: markets[String(req.params.chainId)] || '' });
});

app.post('/api/nft-market/:chainId', (req, res) => {
  const address = String(req.body?.address || '');
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    res.status(400).json({ error: 'invalid market address' });
    return;
  }
  const markets = readNftMarkets();
  const chainId = String(req.params.chainId);
  if (OFFICIAL_NFT_MARKETS[chainId]) {
    res.json({ address: OFFICIAL_NFT_MARKETS[chainId] });
    return;
  }
  if (!markets[chainId]) {
    let stored = {};
    try {
      stored = JSON.parse(fs.readFileSync(NFT_MARKET_FILE, 'utf8'));
    } catch {
      stored = {};
    }
    stored[chainId] = address;
    fs.writeFileSync(NFT_MARKET_FILE, JSON.stringify(stored, null, 2));
    markets[chainId] = address;
  }
  res.json({ address: markets[chainId] });
});

// 处理未匹配的路由（必须在所有路由之后）
app.use((req, res) => {
  console.warn(`⚠️ 未匹配的路由: ${req.method} ${req.path}`);
  res.status(404).json({ 
    error: 'Not Found', 
    message: `Route ${req.method} ${req.path} not found`
  });
});

const PORT = 3003;

// SSL证书路径
const CERT_DIR = path.join(__dirname, '..', 'certs');
const KEY_PATH = path.join(CERT_DIR, 'server.key');
const CERT_PATH = path.join(CERT_DIR, 'server.crt');

// 自动生成证书（如果不存在）
async function ensureCertificates() {
  const certExists = fs.existsSync(KEY_PATH) && fs.existsSync(CERT_PATH);
  
  if (!certExists) {
    console.log('🔐 SSL证书不存在，尝试自动生成...');
    try {
      // 动态导入并运行证书生成脚本
      const { execSync } = await import('child_process');
      
      // 创建证书目录
      if (!fs.existsSync(CERT_DIR)) {
        fs.mkdirSync(CERT_DIR, { recursive: true });
      }

      // 检查OpenSSL
      try {
        execSync('openssl version', { stdio: 'ignore' });
      } catch {
        throw new Error('OpenSSL未安装');
      }

      // 生成私钥
      execSync(`openssl genrsa -out "${KEY_PATH}" 2048`, { stdio: 'inherit' });

      // 生成证书签名请求
      execSync(`openssl req -new -key "${KEY_PATH}" -out "${CERT_DIR}/server.csr" -subj "/C=US/ST=State/L=City/O=Aegis/CN=localhost"`, { stdio: 'inherit' });

      // 创建配置文件
      const configContent = `[req]
distinguished_name = req_distinguished_name
req_extensions = v3_req

[v3_req]
subjectAltName = @alt_names

[alt_names]
DNS.1 = localhost
DNS.2 = *.localhost
IP.1 = 127.0.0.1
IP.2 = ::1
`;
      fs.writeFileSync(path.join(CERT_DIR, 'cert.conf'), configContent);

      // 生成自签名证书
      execSync(`openssl x509 -req -days 3650 -in "${CERT_DIR}/server.csr" -signkey "${KEY_PATH}" -out "${CERT_PATH}" -extensions v3_req -extfile "${CERT_DIR}/cert.conf"`, { stdio: 'inherit' });

      // 清理临时文件
      try {
        fs.unlinkSync(path.join(CERT_DIR, 'server.csr'));
        fs.unlinkSync(path.join(CERT_DIR, 'cert.conf'));
      } catch (e) {}

      console.log('✅ SSL证书已自动生成！');
    } catch (error) {
      console.error('❌ 自动生成证书失败:', error.message);
      console.error('');
      console.error('请手动运行以下命令生成证书：');
      console.error('  Windows: generate-cert.bat');
      console.error('  Linux/Mac: chmod +x generate-cert.sh && ./generate-cert.sh');
      console.error('');
      console.error('⚠️  系统要求使用HTTPS，无法启动HTTP服务器！');
      process.exit(1);
    }
  }
}

// 检查证书是否存在（在确保证书后）
const certExists = fs.existsSync(KEY_PATH) && fs.existsSync(CERT_PATH);

if (!certExists) {
  ensureCertificates().then(() => {
    // 证书生成后，重新检查
    if (!fs.existsSync(KEY_PATH) || !fs.existsSync(CERT_PATH)) {
      console.error('❌ 证书生成失败，无法启动服务器！');
      process.exit(1);
    }
    startHttpsServer();
  }).catch((error) => {
    console.error('❌ 证书生成过程出错:', error);
    process.exit(1);
  });
} else {
  startHttpsServer();
}

function startHttpsServer() {
  migratePlaintextUsers().then(() => listenHttps()).catch((error) => {
    console.error('Failed to seal stored accounts:', error instanceof Error ? error.message : 'migrate failed');
    process.exit(1);
  });
}

function listenHttps() {

  // 读取SSL证书
  const options = {
    key: fs.readFileSync(KEY_PATH),
    cert: fs.readFileSync(CERT_PATH)
  };

  // 启动HTTPS服务器（强制要求）
  https.createServer(options, app).listen(PORT, () => {
    console.log('===============================');
    console.log(`🔒 HTTPS Server running at https://localhost:${PORT}`);
    console.log(`CORS enabled for https://localhost:5173`);
    console.log(`Data directory: ${DATA_DIR}`);
    console.log(`Certificate: ${CERT_PATH}`);
    console.log('Server started successfully (HTTPS)');
    console.log('===============================');
  });
}