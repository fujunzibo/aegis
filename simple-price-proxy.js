import express from 'express';
import cors from 'cors';
import fetch from 'node-fetch';
import { getProxyConfig, isProxyEnvironment } from './proxy-config.js';

const app = express();
const PORT = 3001;

// 获取代理配置
const config = getProxyConfig();
const isProxy = isProxyEnvironment();

console.log(`🔧 Proxy environment detected: ${isProxy}`);
console.log(`⏱️  Using timeouts: CoinGecko=${config.timeouts.coinGecko}ms, CryptoCompare=${config.timeouts.cryptoCompare}ms, CoinCap=${config.timeouts.coinCap}ms`);

// 启用CORS
app.use(cors());
app.use(express.json());

// 健康检查端点
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    message: 'Simple price proxy server is running'
  });
});

// 实时价格数据端点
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
          'X-CG-Demo-API-Key': 'CG-dfVTDPiBA4Dak4stwQt9UGKK',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive'
        },
        timeout: config.timeouts.coinGecko,
        rejectUnauthorized: config.ssl.rejectUnauthorized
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
    
    // 如果实时API失败，尝试其他API源
    try {
      console.log(`🔄 Trying alternative API sources for: ${ids}`);
      
      // 尝试CryptoCompare API
      const cryptoCompareResponse = await fetch(`https://min-api.cryptocompare.com/data/pricemulti?fsyms=${ids}&tsyms=USD`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'MultiChainWallet/1.0',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive'
        },
        timeout: config.timeouts.cryptoCompare,
        rejectUnauthorized: config.ssl.rejectUnauthorized
      });
      
      if (cryptoCompareResponse.ok) {
        const cryptoCompareData = await cryptoCompareResponse.json();
        if (cryptoCompareData && !cryptoCompareData.Response) {
          const result = {};
          Object.keys(cryptoCompareData).forEach(symbol => {
            if (cryptoCompareData[symbol].USD) {
              result[symbol.toLowerCase()] = { usd: cryptoCompareData[symbol].USD };
            }
          });
          
          if (Object.keys(result).length > 0) {
            console.log(`✅ Returning CryptoCompare prices for: ${Object.keys(result).join(', ')}`);
            res.json(result);
            return;
          }
        }
      }
    } catch (cryptoCompareError) {
      console.log(`❌ CryptoCompare API failed: ${cryptoCompareError.message}`);
    }
    
    // 尝试CoinCap API
    try {
      const coinCapResponse = await fetch(`https://api.coincap.io/v2/assets?search=${ids}`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'MultiChainWallet/1.0',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive'
        },
        timeout: config.timeouts.coinCap,
        rejectUnauthorized: config.ssl.rejectUnauthorized
      });
      
      if (coinCapResponse.ok) {
        const coinCapData = await coinCapResponse.json();
        if (coinCapData.data && coinCapData.data.length > 0) {
          const result = {};
          coinCapData.data.forEach(asset => {
            const symbol = asset.symbol.toLowerCase();
            if (ids.includes(symbol) || ids.includes(asset.id)) {
              result[symbol] = { usd: parseFloat(asset.priceUsd) };
            }
          });
          
          if (Object.keys(result).length > 0) {
            console.log(`✅ Returning CoinCap prices for: ${Object.keys(result).join(', ')}`);
            res.json(result);
            return;
          }
        }
      }
    } catch (coinCapError) {
      console.log(`❌ CoinCap API failed: ${coinCapError.message}`);
    }
    
    // 如果所有实时API都失败，返回错误而不是模拟数据
    console.log(`❌ All real-time APIs failed for: ${ids}`);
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

// 其他CoinGecko端点
app.get('/api/coingecko/*', (req, res) => {
  console.log(`🔄 CoinGecko request: ${req.path}`);
  res.json({ message: 'CoinGecko endpoint not implemented' });
});

// CoinCap端点
app.get('/api/coincap/*', (req, res) => {
  console.log(`🔄 CoinCap request: ${req.path}`);
  res.json({ message: 'CoinCap endpoint not implemented' });
});

// CryptoCompare端点
app.get('/api/cryptocompare/*', (req, res) => {
  console.log(`🔄 CryptoCompare request: ${req.path}`);
  res.json({ message: 'CryptoCompare endpoint not implemented' });
});

app.listen(PORT, () => {
  console.log(`🚀 Simple price proxy server running on http://localhost:${PORT}`);
  console.log('Available endpoints:');
  console.log('- http://localhost:3001/health');
  console.log('- http://localhost:3001/api/coingecko/simple/price?ids=bitcoin&vs_currencies=usd');
});
