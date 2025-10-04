# 总资产为0问题修复总结

## 问题原因

总资产统计数据为0的根本原因是：**在更新Redux store中的资产数据时，没有包含价格信息**。

### 具体问题

1. **EVM网络** (`walletService.ts`)：
   - `updateAsset` 调用时只设置了 `balance`，没有设置 `price`
   - 导致 `userAsset.price` 为 `undefined` 或 `'0'`

2. **Solana网络** (`solanaWalletService.ts`)：
   - 同样只设置了 `balance`，没有设置 `price`

3. **Sui网络** (`suiWalletService.ts`)：
   - 同样只设置了 `balance`，没有设置 `price`

4. **BTC网络** (`btcWalletService.ts`)：
   - 目前没有调用 `updateAsset`，所以不影响

## 修复方案

### 1. EVM网络修复 (`walletService.ts`)

#### 原生代币价格获取
```typescript
// 获取原生代币价格
let nativePrice = '0';
try {
  const { getTokenPrice } = await import('./price');
  const tokenPrice = await getTokenPrice(networkConfig.symbol, upperNetworkId as any);
  nativePrice = tokenPrice > 0 ? tokenPrice.toString() : '0';
  console.log(`💰 获取 ${networkConfig.symbol} 价格: $${nativePrice}`);
} catch (error) {
  console.warn(`获取 ${networkConfig.symbol} 价格失败:`, error);
}

// 更新Redux中的原生代币余额
store.dispatch(updateAsset({
  symbol: networkConfig.symbol,
  name: networkConfig.name,
  balance: nativeBalance,
  price: nativePrice,  // 添加价格
  network: upperNetworkId,
  contractAddress: 'native',
  decimals: 18
}));
```

#### ERC20代币价格获取
```typescript
// 更新Redux中的代币余额
networkTokens.forEach(async (token) => {
  const balance = balances.get(`${token.symbol}_${upperNetworkId}`) || '0';
  
  // 获取代币价格
  let price = '0';
  try {
    const { getTokenPrice } = await import('./price');
    const tokenPrice = await getTokenPrice(token.symbol, upperNetworkId as any);
    price = tokenPrice > 0 ? tokenPrice.toString() : '0';
    console.log(`💰 获取 ${token.symbol} 价格: $${price}`);
  } catch (error) {
    console.warn(`获取 ${token.symbol} 价格失败:`, error);
  }
  
  store.dispatch(updateAsset({
    symbol: token.symbol,
    name: token.name,
    balance: balance,
    price: price,  // 添加价格
    contractAddress: token.address,
    decimals: token.decimals,
    network: upperNetworkId
  }));
});
```

### 2. Solana网络修复 (`solanaWalletService.ts`)

#### SOL价格获取
```typescript
// 获取SOL价格
let solPrice = '0';
try {
  const { getTokenPrice } = await import('./price');
  const tokenPrice = await getTokenPrice('SOL', 'SOLANA' as any);
  solPrice = tokenPrice > 0 ? tokenPrice.toString() : '0';
  console.log(`💰 获取 SOL 价格: $${solPrice}`);
} catch (error) {
  console.warn(`获取 SOL 价格失败:`, error);
}

// 更新Redux中的SOL余额
store.dispatch(updateAsset({
  symbol: 'SOL',
  name: 'Solana',
  balance: solBalance,
  price: solPrice,  // 添加价格
  network: 'SOLANA',
  contractAddress: 'native',
  decimals: 9
}));
```

#### SPL代币价格获取
```typescript
// 获取代币价格
let tokenPrice = '0';
try {
  const { getTokenPrice } = await import('./price');
  const price = await getTokenPrice(symbol, 'SOLANA' as any);
  tokenPrice = price > 0 ? price.toString() : '0';
  console.log(`💰 获取 ${symbol} 价格: $${tokenPrice}`);
} catch (error) {
  console.warn(`获取 ${symbol} 价格失败:`, error);
}

// 更新Redux中的代币余额
store.dispatch(updateAsset({
  symbol,
  name: symbol,
  balance: tokenBalance,
  price: tokenPrice,  // 添加价格
  network: 'SOLANA',
  contractAddress: address,
  decimals
}));
```

### 3. Sui网络修复 (`suiWalletService.ts`)

#### SUI价格获取
```typescript
// 获取SUI价格
let suiPrice = '0';
try {
  const { getTokenPrice } = await import('./price');
  const tokenPrice = await getTokenPrice('SUI', 'SUI' as any);
  suiPrice = tokenPrice > 0 ? tokenPrice.toString() : '0';
  console.log(`💰 获取 SUI 价格: $${suiPrice}`);
} catch (error) {
  console.warn(`获取 SUI 价格失败:`, error);
}

// 更新Redux中的SUI余额
store.dispatch(updateAsset({
  symbol: 'SUI',
  name: 'Sui',
  balance: suiBalance,
  price: suiPrice,  // 添加价格
  network: 'SUI',
  contractAddress: 'native',
  decimals: 9
}));
```

#### Sui代币价格获取
```typescript
// 获取代币价格
let tokenPrice = '0';
try {
  const { getTokenPrice } = await import('./price');
  const price = await getTokenPrice(symbol, 'SUI' as any);
  tokenPrice = price > 0 ? price.toString() : '0';
  console.log(`💰 获取 ${symbol} 价格: $${tokenPrice}`);
} catch (error) {
  console.warn(`获取 ${symbol} 价格失败:`, error);
}

// 更新Redux中的代币余额
store.dispatch(updateAsset({
  symbol,
  name: symbol,
  balance: tokenBalance,
  price: tokenPrice,  // 添加价格
  network: 'SUI',
  contractAddress: address,
  decimals
}));
```

## 修复效果

### 修复前
```typescript
// WalletOverview.tsx 中的计算
const price = userAsset.price || '0';  // 这里 price 为 '0'
const value = (parseFloat(userAsset.balance || '0') * parseFloat(price || '0')).toFixed(2);
// 结果：value = balance * 0 = 0
```

### 修复后
```typescript
// WalletOverview.tsx 中的计算
const price = userAsset.price || '0';  // 这里 price 为实际价格
const value = (parseFloat(userAsset.balance || '0') * parseFloat(price || '0')).toFixed(2);
// 结果：value = balance * actualPrice = 实际价值
```

## 调试信息

修复后，控制台会显示详细的价格获取信息：
```
💰 获取 ETH 价格: $2500.00
💰 获取 USDC 价格: $1.00
💰 获取 SOL 价格: $100.00
💰 获取 SUI 价格: $2.50
```

以及总资产计算信息：
```
💰 ETH: 余额=1.5, 价格=2500.00, 价值=3750.00
💰 USDC: 余额=1000, 价格=1.00, 价值=1000.00
📊 总资产计算: 4750.00
```

## 总结

通过在所有钱包服务的 `updateAsset` 调用中添加价格获取，现在总资产应该能够正确计算和显示。价格获取的优先级为：

1. WebSocket实时价格
2. 动态代币检测
3. 默认价格

这确保了即使某些价格源不可用，也能显示合理的总资产价值。
