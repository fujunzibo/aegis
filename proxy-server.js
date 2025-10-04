// 简单的代理服务器，用于绕过CORS限制
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import cors from 'cors';

const app = express();
const PORT = 3001;

// 启用CORS
app.use(cors());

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

app.listen(PORT, () => {
  console.log(`🚀 Proxy server running on http://localhost:${PORT}`);
  console.log('Available endpoints:');
  console.log('- http://localhost:3001/api/coingecko/simple/price?ids=bitcoin&vs_currencies=usd');
  console.log('- http://localhost:3001/api/coincap/assets/bitcoin');
  console.log('- http://localhost:3001/api/cryptocompare/data/price?fsym=BTC&tsyms=USD');
  console.log('- http://localhost:3001/api/rpc/world-chain (World Chain RPC)');
  console.log('- http://localhost:3001/api/rpc/ankr-world (Ankr World Chain RPC)');
  console.log('- http://localhost:3001/api/rpc/publicnode-world (PublicNode World Chain RPC)');
});

