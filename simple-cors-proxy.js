// 简单的CORS代理服务器，不使用http-proxy-middleware
import express from 'express';
import cors from 'cors';
import fetch from 'node-fetch';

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
app.get('/api/coingecko/*', async (req, res) => {
  try {
    const path = req.path.replace('/api/coingecko', '');
    const queryString = req.url.includes('?') ? req.url.split('?')[1] : '';
    const url = `https://api.coingecko.com/api/v3${path}${queryString ? '?' + queryString : ''}`;
    
    console.log(`🔄 Proxying CoinGecko: ${url}`);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'MultiChainWallet/1.0',
        'X-CG-Demo-API-Key': 'CG-dfVTDPiBA4Dak4stwQt9UGKK'
      }
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const data = await response.json();
    console.log(`✅ CoinGecko response: ${response.status}`);
    
    // 设置CORS头
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
    
    res.json(data);
    
  } catch (error) {
    console.error('❌ CoinGecko proxy error:', error.message);
    res.status(500).json({ 
      error: 'CoinGecko proxy error', 
      message: error.message 
    });
  }
});

// 代理CoinCap API
app.get('/api/coincap/*', async (req, res) => {
  try {
    const path = req.path.replace('/api/coincap', '');
    const queryString = req.url.includes('?') ? req.url.split('?')[1] : '';
    const url = `https://api.coincap.io/v2${path}${queryString ? '?' + queryString : ''}`;
    
    console.log(`🔄 Proxying CoinCap: ${url}`);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'MultiChainWallet/1.0'
      }
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const data = await response.json();
    console.log(`✅ CoinCap response: ${response.status}`);
    
    // 设置CORS头
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
    
    res.json(data);
    
  } catch (error) {
    console.error('❌ CoinCap proxy error:', error.message);
    res.status(500).json({ 
      error: 'CoinCap proxy error', 
      message: error.message 
    });
  }
});

// 代理CryptoCompare API
app.get('/api/cryptocompare/*', async (req, res) => {
  try {
    const path = req.path.replace('/api/cryptocompare', '');
    const queryString = req.url.includes('?') ? req.url.split('?')[1] : '';
    const url = `https://min-api.cryptocompare.com${path}${queryString ? '?' + queryString : ''}`;
    
    console.log(`🔄 Proxying CryptoCompare: ${url}`);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'MultiChainWallet/1.0'
      }
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const data = await response.json();
    console.log(`✅ CryptoCompare response: ${response.status}`);
    
    // 设置CORS头
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
    
    res.json(data);
    
  } catch (error) {
    console.error('❌ CryptoCompare proxy error:', error.message);
    res.status(500).json({ 
      error: 'CryptoCompare proxy error', 
      message: error.message 
    });
  }
});

// 健康检查端点
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    message: 'Simple CORS proxy server is running'
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Simple CORS proxy server running on http://localhost:${PORT}`);
  console.log('Available endpoints:');
  console.log('- http://localhost:3001/api/coingecko/simple/price?ids=bitcoin&vs_currencies=usd');
  console.log('- http://localhost:3001/api/coincap/assets/bitcoin');
  console.log('- http://localhost:3001/api/cryptocompare/data/price?fsym=BTC&tsyms=USD');
  console.log('- http://localhost:3001/health');
});
