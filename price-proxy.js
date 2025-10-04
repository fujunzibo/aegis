// 专门用于价格API的简单代理服务器
import express from 'express';
import cors from 'cors';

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

// 健康检查端点
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    message: 'Price proxy server is running'
  });
});

// 价格数据端点（优先获取实时数据）
app.get('/api/coingecko/simple/price', async (req, res) => {
  try {
    const ids = req.query.ids;
    const vs_currencies = req.query.vs_currencies || 'usd';
    
    console.log(`🔄 Price request for: ${ids}`);
    
    // 设置CORS头
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
    
    // 首先尝试获取实时数据
    try {
      console.log(`🔄 Attempting real-time API call for: ${ids}`);
      const response = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=${vs_currencies}`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'MultiChainWallet/1.0',
          'X-CG-Demo-API-Key': 'CG-dfVTDPiBA4Dak4stwQt9UGKK'
        },
        timeout: 10000 // 10秒超时
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log(`✅ Returning real-time prices for: ${Object.keys(data).join(', ')}`);
        res.json(data);
        return;
      } else {
        console.log(`❌ Real-time API failed with status: ${response.status}`);
      }
    } catch (realTimeError) {
      console.log(`❌ Real-time API failed: ${realTimeError.message}`);
    }
    
    // 如果实时API失败，使用模拟价格数据
    console.log(`🔄 Falling back to mock prices for: ${ids}`);
    
    const mockPrices = {
      'bitcoin': { usd: 45000 },
      'ethereum': { usd: 3000 },
      'optimism': { usd: 2.5 },
      'solana': { usd: 100 },
      'polkadot': { usd: 7.5 },
      'matic-network': { usd: 0.8 },
      'uniswap': { usd: 12 },
      'crypto-com-chain': { usd: 0.15 },
      'cardano': { usd: 0.5 },
      'binancecoin': { usd: 300 },
      'ripple': { usd: 0.6 },
      'dogecoin': { usd: 0.08 },
      'chainlink': { usd: 15 },
      'avalanche-2': { usd: 25 },
      'cosmos': { usd: 8 },
      'near': { usd: 3 },
      'tether': { usd: 1.0 },
      'usd-coin': { usd: 1.0 },
      'dai': { usd: 1.0 },
      'wrapped-bitcoin': { usd: 45000 },
      'aave': { usd: 100 },
      'compound-governance-token': { usd: 50 },
      'synthetix-network-token': { usd: 3 },
      'yearn-finance': { usd: 5000 },
      'maker': { usd: 2000 },
      'sushi': { usd: 1.5 },
      '1inch': { usd: 0.5 },
      'the-graph': { usd: 0.2 },
      'weth': { usd: 3000 },
      'celo': { usd: 0.4 },
      'litecoin': { usd: 80 },
      'bitcoin-cash': { usd: 250 },
      'tron': { usd: 0.1 },
      'monero': { usd: 150 },
      'dash': { usd: 30 },
      'zcash': { usd: 25 },
      'ethereum-classic': { usd: 20 },
      'stellar': { usd: 0.12 }
    };
    
    const result = {};
    if (ids) {
      const idList = ids.split(',');
      idList.forEach(id => {
        if (mockPrices[id]) {
          result[id] = mockPrices[id];
        } else {
          result[id] = { usd: Math.random() * 100 }; // 随机价格作为备选
        }
      });
    }
    
    console.log(`✅ Returning mock prices for: ${Object.keys(result).join(', ')}`);
    res.json(result);
    
  } catch (error) {
    console.error('❌ Price proxy error:', error.message);
    res.status(500).json({ 
      error: 'Price proxy error', 
      message: error.message 
    });
  }
});

// 其他CoinGecko端点
app.get('/api/coingecko/*', (req, res) => {
  console.log(`🔄 CoinGecko request: ${req.path}`);
  
  // 返回空数据或默认值
  const result = {};
  
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
  
  res.json(result);
});

// CoinCap端点
app.get('/api/coincap/*', (req, res) => {
  console.log(`🔄 CoinCap request: ${req.path}`);
  
  const result = {
    data: {
      price: '0'
    }
  };
  
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
  
  res.json(result);
});

// CryptoCompare端点
app.get('/api/cryptocompare/*', (req, res) => {
  console.log(`🔄 CryptoCompare request: ${req.path}`);
  
  const result = {
    USD: 0
  };
  
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
  
  res.json(result);
});

app.listen(PORT, () => {
  console.log(`🚀 Price proxy server running on http://localhost:${PORT}`);
  console.log('Available endpoints:');
  console.log('- http://localhost:3001/api/coingecko/simple/price?ids=bitcoin&vs_currencies=usd');
  console.log('- http://localhost:3001/health');
});
