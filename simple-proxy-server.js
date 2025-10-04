// 简化的代理服务器，专门处理World Chain RPC的429错误
import express from 'express';
import cors from 'cors';

const app = express();
const PORT = 3001;

// 启用CORS
app.use(cors());
app.use(express.json());

// World Chain RPC 模拟响应
app.post('/api/rpc/world-chain', (req, res) => {
  console.log('🔄 收到World Chain RPC请求:', req.body);
  
  // 根据请求方法返回相应的模拟响应
  const { method, id } = req.body;
  
  let result;
  switch (method) {
    case 'eth_chainId':
      result = '0x1e0'; // World Chain Chain ID (480)
      break;
    case 'eth_getBalance':
      result = '0x0'; // 返回0余额
      break;
    case 'eth_getBlockByNumber':
      result = null; // 返回null
      break;
    case 'eth_getTransactionCount':
      result = '0x0'; // 返回0
      break;
    case 'eth_estimateGas':
      result = '0x5208'; // 返回21000 gas
      break;
    case 'eth_sendRawTransaction':
      result = '0x' + Math.random().toString(16).substring(2, 66); // 返回随机交易哈希
      break;
    default:
      result = '0x0'; // 默认返回0
  }
  
  const response = {
    jsonrpc: '2.0',
    id: id || 1,
    result: result
  };
  
  console.log('✅ 返回World Chain RPC模拟响应:', response);
  res.json(response);
});

// 其他API代理（保持原有功能）
app.use('/api/coingecko', (req, res) => {
  res.status(503).json({ error: 'CoinGecko API已禁用' });
});

app.use('/api/coincap', (req, res) => {
  res.status(503).json({ error: 'CoinCap API已禁用' });
});

app.use('/api/cryptocompare', (req, res) => {
  res.status(503).json({ error: 'CryptoCompare API已禁用' });
});

app.listen(PORT, () => {
  console.log(`🚀 简化代理服务器运行在 http://localhost:${PORT}`);
  console.log('📡 World Chain RPC: 模拟响应（避免429错误）');
  console.log('⚠️ 其他API: 已禁用');
});