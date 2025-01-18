import express from 'express';
//import cors from 'cors';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import { UserData } from '../types/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 数据文件路径
const DATA_DIR = path.join(__dirname, '..', 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

// 确保数据目录存在
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// 初始数据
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

// 如果users.json不存在，创建它
if (!fs.existsSync(USERS_FILE)) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(DEFAULT_USERS, null, 2));
}

function readUsers() {
  try {
    const data = fs.readFileSync(USERS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading users file:', error);
    return DEFAULT_USERS;
  }
}

function writeUsers(users: any) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
  } catch (error) {
    console.error('Error writing users file:', error);
    throw error;
  }
}

const app = express();

// app.use(cors({
//   origin: 'http://localhost:5173',
//   methods: ['GET', 'POST', 'PUT', 'DELETE'],
//   allowedHeaders: ['Content-Type'],
//   credentials: true
// }));

app.use(express.json());

// 记录请求的中间件
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// 用户注册
app.post('/api/register', (req, res) => {
  try {
    const { username, password } = req.body;
    console.log('Registration request:', { username });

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
  try {
    const { username, password } = req.body;
    console.log('Login attempt:', { username });

    const users = readUsers();
    const user = users[username];

    if (!user || user.password !== password) {
      console.log('Login failed:', { username });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    console.log('Login successful:', { username });
    res.json({ message: 'Login successful' });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 获取用户钱包列表
app.get('/api/wallets/:username', (req, res) => {
  try {
    const { username } = req.params;
    console.log('Getting wallets for user:', username);

    const users = readUsers();
    const user = users[username];

    if (!user) {
      console.log('User not found:', username);
      return res.status(404).json({ error: 'User not found' });
    }

    console.log('Retrieved wallets for user:', { username, walletsCount: user.wallets.length });
    res.json(user.wallets);
  } catch (error) {
    console.error('Get wallets error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 创建新钱包
app.post('/api/wallets/:username', (req, res) => {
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

const PORT = 3000;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`CORS enabled for http://localhost:5173`);
  console.log(`Data directory: ${DATA_DIR}`);
});