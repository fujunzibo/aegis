# 总资产计算详细说明

## 总资产计算流程

### 1. 数据来源
总资产的计算基于以下数据：
- **余额数据**：从区块链网络获取的代币余额
- **价格数据**：从WebSocket服务获取的实时价格

### 2. 数据获取过程

#### 2.1 余额获取 (`walletService.ts`)
```typescript
// 1. 获取原生代币余额
const nativeBalance = await getNativeBalance(web3, address, network);

// 2. 更新到Redux store
store.dispatch(updateAsset({
  symbol: networkConfig.symbol,
  name: networkConfig.name,
  balance: nativeBalance,
  network: upperNetworkId,
  contractAddress: 'native',
  decimals: 18
}));

// 3. 获取ERC20代币余额
const balances = await getBatchTokenBalances(web3, balanceRequests);

// 4. 更新到Redux store
networkTokens.forEach(token => {
  const balance = balances.get(`${token.symbol}_${upperNetworkId}`) || '0';
  store.dispatch(updateAsset({
    symbol: token.symbol,
    name: token.name,
    balance: balance,
    contractAddress: token.address,
    decimals: token.decimals,
    network: upperNetworkId
  }));
});
```

#### 2.2 价格获取 (`price.ts` + `websocketPriceService.ts`)
```typescript
// 1. 从WebSocket服务获取实时价格
let newPrice = websocketPriceService.getPrice(symbol);

// 2. 如果WebSocket没有数据，尝试动态代币检测
if (newPrice <= 0) {
  newPrice = await dynamicTokenService.getTokenPrice(symbol, chainId);
}

// 3. 如果所有方法都没有数据，使用默认价格
if (newPrice <= 0) {
  newPrice = getEnhancedDefaultPrice(symbol);
}
```

### 3. 数据转换过程 (`WalletOverview.tsx`)

#### 3.1 从Redux Store获取数据
```typescript
const userAssets = useSelector((state: RootState) => state.user.assets);
```

#### 3.2 过滤和转换资产
```typescript
const filteredAssets = userAssets
  .filter(userAsset => {
    const balance = parseFloat(userAsset.balance || '0');
    // 只显示余额大于 0 的资产
    if (balance <= 0) {
      return false;
    }
    // 网络过滤
    return selectedNetwork === ALL_NETWORKS_ID || userAsset.network === selectedNetwork;
  })
  .map(userAsset => {
    const normalizedSymbol = userAsset.symbol.toUpperCase();
    const marketInfo = marketData.find(market => market.symbol.toUpperCase() === normalizedSymbol);
    const price = userAsset.price || '0';
    const change24h = (userAsset as any).change24h || '0';
    
    // 计算单个资产价值
    const value = (parseFloat(userAsset.balance || '0') * parseFloat(price || '0')).toFixed(2);

    return {
      symbol: normalizedSymbol,
      name: marketInfo?.name || userAsset.name,
      balance: userAsset.balance || '0',
      price,
      value,  // 单个资产价值 = 余额 × 价格
      change24h,
      icon: marketInfo?.icon || userAsset.icon || networkIconMap[userAsset.network?.toUpperCase() || ''] || '',
      network: userAsset.network?.toUpperCase()
    };
  });
```

### 4. 总资产计算 (`WalletOverview.tsx`)

#### 4.1 计算逻辑
```typescript
const totalValue = useMemo(() => {
  const total = assets.reduce((sum, asset) => {
    const value = parseFloat(asset.value || '0');
    console.log(`💰 ${asset.symbol}: 余额=${asset.balance}, 价格=${asset.price}, 价值=${value}`);
    return sum + value;
  }, 0);
  console.log(`📊 总资产计算: ${total.toFixed(2)}`);
  return total;
}, [assets]);
```

#### 4.2 计算公式
```
总资产 = Σ(每个资产的价值)
每个资产的价值 = 余额 × 价格
```

### 5. 价格数据流

#### 5.1 WebSocket价格服务
```typescript
// websocketPriceService.ts
private updatePrice(symbol: string, price: number, change24h: number, volume24h: number) {
  const priceData: PriceData = {
    symbol: symbol.toUpperCase(),
    price,
    change24h,
    volume24h,
    timestamp: Date.now()
  };
  
  this.cache.prices.set(symbol.toUpperCase(), priceData);
  this.cache.lastUpdate = Date.now();
  
  // 特殊处理：确保WETH和ETH价格同步
  if (symbol.toUpperCase() === 'ETH') {
    const wethPriceData: PriceData = {
      symbol: 'WETH',
      price,
      change24h,
      volume24h,
      timestamp: Date.now()
    };
    this.cache.prices.set('WETH', wethPriceData);
  }
}
```

#### 5.2 价格获取优先级
1. **WebSocket实时价格** - 最高优先级
2. **动态代币检测** - 中等优先级
3. **默认价格** - 最低优先级

### 6. 数据更新机制

#### 6.1 余额更新
- 通过 `startBalanceUpdates` 定期更新
- 更新间隔：50分钟（3000000ms）
- 更新方式：重新获取区块链数据

#### 6.2 价格更新
- WebSocket实时更新
- 缓存时间：30秒
- 更新方式：WebSocket推送

### 7. 调试信息

#### 7.1 控制台日志
```typescript
// 单个资产价值计算
console.log(`💰 ${asset.symbol}: 余额=${asset.balance}, 价格=${asset.price}, 价值=${value}`);

// 总资产计算
console.log(`📊 总资产计算: ${total.toFixed(2)}`);

// 价格获取
console.log(`🔍 Getting price for ${symbol} on ${network}`);
console.log(`✅ Got WebSocket price for ${symbol}: $${newPrice}`);
```

#### 7.2 常见问题
1. **总资产为0**：检查价格数据是否正确获取
2. **价格不更新**：检查WebSocket连接状态
3. **余额不准确**：检查RPC连接和网络状态

### 8. 关键文件

- `src/components/Wallet/WalletOverview.tsx` - 总资产计算
- `src/services/walletService.ts` - 余额获取
- `src/services/price.ts` - 价格获取
- `src/services/websocketPriceService.ts` - WebSocket价格服务
- `src/store/slices/userSlice.ts` - Redux状态管理

### 9. 数据流向图

```
区块链网络 → walletService → Redux Store → WalletOverview → 总资产计算
     ↓
WebSocket价格服务 → price.ts → Redux Store → WalletOverview → 总资产计算
```

### 10. 总结

总资产的计算是一个多步骤的过程：
1. 从区块链获取余额数据
2. 从WebSocket获取价格数据
3. 将数据存储到Redux store
4. 在组件中计算每个资产的价值
5. 汇总所有资产价值得到总资产

关键是要确保价格数据能够正确获取和更新，这是总资产计算准确性的基础。
