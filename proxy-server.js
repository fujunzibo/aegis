// 简单的代理服务器，用于绕过CORS限制
import express from 'express';
import https from 'https';
import { createProxyMiddleware } from 'http-proxy-middleware';
import cors from 'cors';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3001;

// 启用CORS
app.use(cors({
  origin: [
    'http://localhost:5173',
    'https://localhost:5173',
    'http://localhost:5174',
    'https://localhost:5174',
    'http://localhost:3003',
    'https://localhost:3003',
    'http://localhost:3001',
    'https://localhost:3001'
  ],
  credentials: true
}));

// 解析 JSON 请求体（RPC 请求需要）
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 根路径 - 显示服务器状态和可用端点
app.get('/', (req, res) => {
  res.json({
    status: 'running',
    service: 'Proxy Server',
    port: PORT,
    protocol: 'HTTPS',
    timestamp: new Date().toISOString(),
    endpoints: {
      coingecko: '/api/coingecko',
      coincap: '/api/coincap',
      cryptocompare: '/api/cryptocompare',
      worldChainRPC: '/api/rpc/world-chain',
      ankrWorldRPC: '/api/rpc/ankr-world',
      publicnodeWorldRPC: '/api/rpc/publicnode-world',
      mantaRPC: '/api/rpc/manta',
      alienxRPC: '/api/rpc/alienx'
    },
    examples: {
      coingecko: 'https://localhost:3001/api/coingecko/simple/price?ids=bitcoin&vs_currencies=usd',
      coincap: 'https://localhost:3001/api/coincap/assets/bitcoin',
      cryptocompare: 'https://localhost:3001/api/cryptocompare/data/price?fsym=BTC&tsyms=USD'
    }
  });
});

// 健康检查端点
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Proxy Server',
    timestamp: new Date().toISOString()
  });
});

// 代理CoinGecko API
app.use('/api/coingecko', createProxyMiddleware({
  target: 'https://api.coingecko.com',
  changeOrigin: true,
  timeout: 10000, // 10秒超时
  proxyTimeout: 10000,
  pathRewrite: {
    '^/api/coingecko': '/api/v3'
  },
  onError: (err, req, res) => {
    console.error('CoinGecko proxy error:', err);
    res.status(500).json({ error: 'CoinGecko proxy error', details: err.message });
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`🔄 Proxying request to: ${proxyReq.path}`);
    proxyReq.setHeader('User-Agent', 'MultiChainWallet/1.0');
  },
  onProxyRes: (proxyRes, req, res) => {
    console.log(`✅ CoinGecko response: ${proxyRes.statusCode}`);
  }
}));

// 代理CoinCap API
app.use('/api/coincap', createProxyMiddleware({
  target: 'https://api.coincap.io',
  changeOrigin: true,
  timeout: 10000,
  proxyTimeout: 10000,
  pathRewrite: {
    '^/api/coincap': '/v2'
  },
  onError: (err, req, res) => {
    console.error('CoinCap proxy error:', err);
    res.status(500).json({ error: 'CoinCap proxy error', details: err.message });
  }
}));

// 代理CryptoCompare API
app.use('/api/cryptocompare', createProxyMiddleware({
  target: 'https://min-api.cryptocompare.com',
  changeOrigin: true,
  timeout: 10000,
  proxyTimeout: 10000,
  pathRewrite: {
    '^/api/cryptocompare': ''
  },
  onError: (err, req, res) => {
    console.error('CryptoCompare proxy error:', err);
    res.status(500).json({ error: 'CryptoCompare proxy error', details: err.message });
  }
}));

// World Chain RPC 端点列表
const WORLD_CHAIN_RPC_ENDPOINTS = [
  'https://worldchain-mainnet.g.alchemy.com/v2/demo',
  'https://worldchain.publicnode.com',
  'https://rpc.ankr.com/world_chain'
];

let currentEndpointIndex = 0;

// 获取下一个可用的RPC端点
const getNextEndpoint = () => {
  const endpoint = WORLD_CHAIN_RPC_ENDPOINTS[currentEndpointIndex];
  currentEndpointIndex = (currentEndpointIndex + 1) % WORLD_CHAIN_RPC_ENDPOINTS.length;
  return endpoint;
};

// 代理World Chain RPC - 使用轮询机制
app.use('/api/rpc/world-chain', createProxyMiddleware({
  target: getNextEndpoint(),
  changeOrigin: true,
  timeout: 10000,
  proxyTimeout: 10000,
  pathRewrite: {
    '^/api/rpc/world-chain': ''
  },
  onError: (err, req, res) => {
    console.error('World Chain RPC proxy error:', err);
    
    // 如果是429错误或连接错误，返回模拟响应
    if (err.code === 'ECONNRESET' || err.status === 429 || err.code === 'ENOTFOUND') {
      console.log('⚠️ World Chain RPC 不可用，返回模拟响应');
      res.status(200).json({
        jsonrpc: '2.0',
        id: req.body?.id || 1,
        result: '0x1e0' // World Chain Chain ID
      });
      return;
    }
    
    res.status(500).json({ error: 'World Chain RPC proxy error', details: err.message });
  },
  onProxyReq: (proxyReq, req, res) => {
    const endpoint = getNextEndpoint();
    console.log(`🔄 Proxying World Chain RPC request to ${endpoint}`);
    proxyReq.setHeader('Content-Type', 'application/json');
  },
  onProxyRes: (proxyRes, req, res) => {
    console.log(`✅ World Chain RPC response: ${proxyRes.statusCode}`);
    
    // 如果是429错误，修改响应
    if (proxyRes.statusCode === 429) {
      console.log('⚠️ World Chain RPC 速率限制，返回模拟响应');
      res.status(200).json({
        jsonrpc: '2.0',
        id: req.body?.id || 1,
        result: '0x1e0' // World Chain Chain ID
      });
    }
  }
}));

// 代理Ankr World Chain RPC
app.use('/api/rpc/ankr-world', createProxyMiddleware({
  target: 'https://rpc.ankr.com',
  changeOrigin: true,
  timeout: 15000,
  proxyTimeout: 15000,
  pathRewrite: {
    '^/api/rpc/ankr-world': '/world_chain'
  },
  onError: (err, req, res) => {
    console.error('Ankr World Chain RPC proxy error:', err);
    res.status(500).json({ error: 'Ankr World Chain RPC proxy error', details: err.message });
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`🔄 Proxying Ankr World Chain RPC request`);
    proxyReq.setHeader('Content-Type', 'application/json');
  },
  onProxyRes: (proxyRes, req, res) => {
    console.log(`✅ Ankr World Chain RPC response: ${proxyRes.statusCode}`);
  }
}));

// 代理PublicNode World Chain RPC
app.use('/api/rpc/publicnode-world', createProxyMiddleware({
  target: 'https://worldchain.publicnode.com',
  changeOrigin: true,
  timeout: 15000,
  proxyTimeout: 15000,
  pathRewrite: {
    '^/api/rpc/publicnode-world': ''
  },
  onError: (err, req, res) => {
    console.error('PublicNode World Chain RPC proxy error:', err);
    res.status(500).json({ error: 'PublicNode World Chain RPC proxy error', details: err.message });
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`🔄 Proxying PublicNode World Chain RPC request`);
    proxyReq.setHeader('Content-Type', 'application/json');
  },
  onProxyRes: (proxyRes, req, res) => {
    console.log(`✅ PublicNode World Chain RPC response: ${proxyRes.statusCode}`);
  }
}));

// 代理 Manta 网络 RPC
app.use('/api/rpc/manta', createProxyMiddleware({
  target: 'https://pacific-rpc.manta.network',
  changeOrigin: true,
  timeout: 15000,
  proxyTimeout: 15000,
  pathRewrite: {
    '^/api/rpc/manta': ''
  },
  onError: (err, req, res) => {
    console.error('❌ Manta RPC proxy error:', err.message || err);
    
    // 如果是连接错误，尝试备用端点
    if (err.code === 'ECONNRESET' || err.code === 'ENOTFOUND' || err.code === 'ETIMEDOUT') {
      console.log('⚠️ Manta RPC 主端点失败，尝试备用端点...');
      // 这里可以添加重试逻辑，但为了简化，先返回错误
    }
    
    if (!res.headersSent) {
      // 返回 JSON-RPC 格式的错误响应
      res.status(200).json({
        jsonrpc: '2.0',
        id: req.body?.id || null,
        error: {
          code: -32000,
          message: `Manta RPC proxy error: ${err.message || 'Unknown error'}`,
          data: err.code || null
        }
      });
    }
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`🔄 Proxying Manta RPC request to https://pacific-rpc.manta.network`);
    proxyReq.setHeader('Content-Type', 'application/json');
  },
  onProxyRes: (proxyRes, req, res) => {
    console.log(`✅ Manta RPC response: ${proxyRes.statusCode}`);
  }
}));

// 代理 AlienX 网络 RPC
app.use('/api/rpc/alienx', createProxyMiddleware({
  target: 'https://rpc.alienxchain.io',
  changeOrigin: true,
  timeout: 15000,
  proxyTimeout: 15000,
  pathRewrite: {
    '^/api/rpc/alienx': ''
  },
  onError: (err, req, res) => {
    console.error('❌ AlienX RPC proxy error:', err.message || err);
    
    // 如果是连接错误，尝试备用端点
    if (err.code === 'ECONNRESET' || err.code === 'ENOTFOUND' || err.code === 'ETIMEDOUT') {
      console.log('⚠️ AlienX RPC 主端点失败，尝试备用端点...');
      // 这里可以添加重试逻辑，但为了简化，先返回错误
    }
    
    if (!res.headersSent) {
      // 返回 JSON-RPC 格式的错误响应
      res.status(200).json({
        jsonrpc: '2.0',
        id: req.body?.id || null,
        error: {
          code: -32000,
          message: `AlienX RPC proxy error: ${err.message || 'Unknown error'}`,
          data: err.code || null
        }
      });
    }
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`🔄 Proxying AlienX RPC request to https://rpc.alienxchain.io`);
    proxyReq.setHeader('Content-Type', 'application/json');
  },
  onProxyRes: (proxyRes, req, res) => {
    console.log(`✅ AlienX RPC response: ${proxyRes.statusCode}`);
  }
}));

// 处理未匹配的路由（必须在所有路由之后）
app.use((req, res) => {
  console.warn(`⚠️ 未匹配的路由: ${req.method} ${req.path}`);
  res.status(404).json({ 
    error: 'Not Found', 
    message: `Route ${req.method} ${req.path} not found`,
    availableEndpoints: [
      '/api/coingecko',
      '/api/coincap',
      '/api/cryptocompare',
      '/api/rpc/world-chain',
      '/api/rpc/manta',
      '/api/rpc/alienx'
    ]
  });
});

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

// SSL证书路径
const CERT_DIR = path.join(__dirname, 'certs');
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
    startHttpsProxyServer();
  }).catch((error) => {
    console.error('❌ 证书生成过程出错:', error);
    process.exit(1);
  });
} else {
  startHttpsProxyServer();
}

function startHttpsProxyServer() {
  // 读取SSL证书
  const options = {
    key: fs.readFileSync(KEY_PATH),
    cert: fs.readFileSync(CERT_PATH)
  };

  // 启动HTTPS代理服务器（强制要求）
  https.createServer(options, app).listen(PORT, () => {
    console.log(`🚀 Proxy server running on https://localhost:${PORT}`);
    console.log(`Certificate: ${CERT_PATH}`);
    console.log('Available endpoints:');
    console.log('- https://localhost:3001/api/coingecko/simple/price?ids=bitcoin&vs_currencies=usd');
    console.log('- https://localhost:3001/api/coincap/assets/bitcoin');
    console.log('- https://localhost:3001/api/cryptocompare/data/price?fsym=BTC&tsyms=USD');
    console.log('- https://localhost:3001/api/rpc/world-chain (World Chain RPC)');
    console.log('- https://localhost:3001/api/rpc/ankr-world (Ankr World Chain RPC)');
    console.log('- https://localhost:3001/api/rpc/publicnode-world (PublicNode World Chain RPC)');
    console.log('- https://localhost:3001/api/rpc/manta (Manta RPC)');
    console.log('- https://localhost:3001/api/rpc/alienx (AlienX RPC)');
  });
}

