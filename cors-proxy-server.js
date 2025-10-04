// 简单的CORS代理服务器
import express from 'express';
import cors from 'cors';
import { createProxyMiddleware } from 'http-proxy-middleware';

const app = express();
const PORT = 3001;

// 启用CORS
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin']
}));

// 处理预检请求
app.options('*', cors());

// 代理CoinGecko API
app.use('/api/coingecko', createProxyMiddleware({
  target: 'https://api.coingecko.com',
  changeOrigin: true,
  pathRewrite: {
    '^/api/coingecko': '/api/v3'
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`🔄 Proxying CoinGecko: ${req.url}`);
    proxyReq.setHeader('User-Agent', 'MultiChainWallet/1.0');
    proxyReq.setHeader('X-CG-Demo-API-Key', 'CG-dfVTDPiBA4Dak4stwQt9UGKK');
  },
  onProxyRes: (proxyRes, req, res) => {
    console.log(`✅ CoinGecko response: ${proxyRes.statusCode}`);
    // 确保CORS头被设置
    proxyRes.headers['Access-Control-Allow-Origin'] = '*';
    proxyRes.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    proxyRes.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With, Accept, Origin';
  },
  onError: (err, req, res) => {
    console.error('❌ CoinGecko proxy error:', err.message);
    res.status(500).json({ 
      error: 'CoinGecko proxy error', 
      message: err.message 
    });
  }
}));

// 代理CoinCap API
app.use('/api/coincap', createProxyMiddleware({
  target: 'https://api.coincap.io',
  changeOrigin: true,
  pathRewrite: {
    '^/api/coincap': '/v2'
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`🔄 Proxying CoinCap: ${req.url}`);
    proxyReq.setHeader('User-Agent', 'MultiChainWallet/1.0');
  },
  onProxyRes: (proxyRes, req, res) => {
    console.log(`✅ CoinCap response: ${proxyRes.statusCode}`);
    proxyRes.headers['Access-Control-Allow-Origin'] = '*';
  },
  onError: (err, req, res) => {
    console.error('❌ CoinCap proxy error:', err.message);
    res.status(500).json({ 
      error: 'CoinCap proxy error', 
      message: err.message 
    });
  }
}));

// 代理CryptoCompare API
app.use('/api/cryptocompare', createProxyMiddleware({
  target: 'https://min-api.cryptocompare.com',
  changeOrigin: true,
  pathRewrite: {
    '^/api/cryptocompare': ''
  },
  onProxyReq: (proxyReq, req, res) => {
    console.log(`🔄 Proxying CryptoCompare: ${req.url}`);
    proxyReq.setHeader('User-Agent', 'MultiChainWallet/1.0');
  },
  onProxyRes: (proxyRes, req, res) => {
    console.log(`✅ CryptoCompare response: ${proxyRes.statusCode}`);
    proxyRes.headers['Access-Control-Allow-Origin'] = '*';
  },
  onError: (err, req, res) => {
    console.error('❌ CryptoCompare proxy error:', err.message);
    res.status(500).json({ 
      error: 'CryptoCompare proxy error', 
      message: err.message 
    });
  }
}));

// 健康检查端点
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    message: 'CORS proxy server is running'
  });
});

app.listen(PORT, () => {
  console.log(`🚀 CORS proxy server running on http://localhost:${PORT}`);
  console.log('Available endpoints:');
  console.log('- http://localhost:3001/api/coingecko/simple/price?ids=bitcoin&vs_currencies=usd');
  console.log('- http://localhost:3001/api/coincap/assets/bitcoin');
  console.log('- http://localhost:3001/api/cryptocompare/data/price?fsym=BTC&tsyms=USD');
  console.log('- http://localhost:3001/health');
});
