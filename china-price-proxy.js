import express from 'express';
import cors from 'cors';
import fetch from 'node-fetch';

const app = express();
const PORT = 3001;

// 启用CORS
app.use(cors());
app.use(express.json());

// 健康检查端点
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    message: 'China-optimized price proxy server is running'
  });
});

// 使用国内API的价格数据端点
app.get('/api/coingecko/simple/price', async (req, res) => {
  try {
    const ids = req.query.ids;
    const vs_currencies = req.query.vs_currencies || 'usd';
    
    console.log(`🔄 Price request for: ${ids}`);
    
    // 设置CORS头
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
    
    // 尝试使用国内API源
    try {
      console.log(`🔄 Trying Chinese API sources for: ${ids}`);
      
      // 尝试币安API（通常在中国访问更稳定）
      const binanceResponse = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${ids.toUpperCase()}USDT`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'MultiChainWallet/1.0'
        },
        timeout: 15000
      });
      
      if (binanceResponse.ok) {
        const binanceData = await binanceResponse.json();
        if (binanceData && binanceData.price) {
          const result = {};
          result[ids.toLowerCase()] = { usd: parseFloat(binanceData.price) };
          console.log(`✅ Returning Binance price for: ${ids}`);
          res.json(result);
          return;
        }
      }
    } catch (binanceError) {
      console.log(`❌ Binance API failed: ${binanceError.message}`);
    }
    
    // 尝试OKX API
    try {
      const okxResponse = await fetch(`https://www.okx.com/api/v5/market/ticker?instId=${ids.toUpperCase()}-USDT`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'MultiChainWallet/1.0'
        },
        timeout: 15000
      });
      
      if (okxResponse.ok) {
        const okxData = await okxResponse.json();
        if (okxData && okxData.data && okxData.data.length > 0) {
          const result = {};
          result[ids.toLowerCase()] = { usd: parseFloat(okxData.data[0].last) };
          console.log(`✅ Returning OKX price for: ${ids}`);
          res.json(result);
          return;
        }
      }
    } catch (okxError) {
      console.log(`❌ OKX API failed: ${okxError.message}`);
    }
    
    // 如果所有API都失败，返回错误
    console.log(`❌ All Chinese APIs failed for: ${ids}`);
    res.status(503).json({ 
      error: 'Real-time price data unavailable', 
      message: 'Unable to fetch real-time prices from any source. Please try again later.',
      requested_ids: ids
    });
    
  } catch (error) {
    console.error('❌ Price proxy error:', error.message);
    res.status(500).json({ 
      error: 'Price proxy error', 
      message: error.message 
    });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 China-optimized price proxy server running on http://localhost:${PORT}`);
  console.log('Available endpoints:');
  console.log('- http://localhost:3001/health');
  console.log('- http://localhost:3001/api/coingecko/simple/price?ids=bitcoin&vs_currencies=usd');
});
