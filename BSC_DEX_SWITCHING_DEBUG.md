# BSC网络DEX服务切换调试

## 问题描述

用户切换到BSC网络进行币币交易时，系统仍然使用Uniswap V3的Quoter合约，而不是PancakeSwap的服务。

## 错误信息

```
Error getting Uniswap V3 quote: Error: execution reverted (no data present; likely require(false) occurred (action="call", data="0x", reason="require(false)", transaction={ "data": "0xf7729d43000000000000000000000000c02aaa39b223fe8d0a0e5c4f27ead9083c756cc200000000000000000000000055d398326f99059ff775485246999027b31979550000000000000000000000000000000000000000000000000000000000000bb800000000000000000000000000000000000000000000000000038d7ea4c680000000000000000000000000000000000000000000000000000000000000000000", "to": "0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6" }, invocation=null, revert=null, code=CALL_EXCEPTION, version=6.13.4)
```

## 问题分析

### 1. **错误根源**
- 系统仍然调用Uniswap V3的Quoter合约 (`0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6`)
- 这表明DEX服务选择逻辑没有正确工作
- BSC网络应该使用PancakeSwap服务

### 2. **可能的原因**

#### A. 代币数据的网络字段问题
- 代币数据的`network`字段可能没有正确设置为'BSC'
- 导致DEX服务选择逻辑回退到默认的DirectDexService
- DirectDexService可能仍然使用Uniswap V3

#### B. 资产数据来源问题
- 资产数据可能来自Redux store，而不是TOKENS配置
- Redux store中的资产数据网络字段可能不正确
- 导致代币匹配失败

#### C. DEX服务选择逻辑问题
- DexFactory可能没有正确识别BSC网络
- 网络到链ID的映射可能有问题
- DEX配置可能不正确

## 调试方案

### 1. **添加调试日志**

在`ExchangeForm.tsx`中添加了详细的调试信息：

```typescript
// 代币数据来源检查
console.log('🔍 代币数据来源检查:');
console.log('  - fromTokenData.network:', fromTokenData.network);
console.log('  - toTokenData.network:', toTokenData.network);

// DEX服务选择调试
console.log(`🔀 使用DEX服务: ${networkId} (Chain ID: ${chainId})`);
console.log(`🔍 调试信息: fromToken.network = ${fromToken.network}, networkId = ${networkId}, chainId = ${chainId}`);
console.log(`🔍 DEX服务类型: ${dexService.constructor.name}`);

// 资产数据网络字段检查
console.log('🔍 检查资产数据的网络字段:');
walletAssets.forEach(asset => {
  if (asset.symbol === 'BNB' || asset.symbol === 'USDT' || asset.symbol === 'USDC') {
    console.log(`  - ${asset.symbol}: network = ${asset.network}`);
  }
});
```

### 2. **验证步骤**

1. **启动应用并进入交易页面**
2. **切换到BSC网络**
3. **选择BNB代币进行交易**
4. **查看控制台日志**

### 3. **预期日志输出**

如果修复成功，应该看到：
```
🔍 代币数据来源检查:
  - fromTokenData.network: BSC
  - toTokenData.network: BSC
🔀 使用DEX服务: BSC (Chain ID: 56)
🔍 调试信息: fromToken.network = BSC, networkId = BSC, chainId = 56
🔍 DEX服务类型: PancakeSwapDexService
🥞 开始PancakeSwap交易...
```

如果仍有问题，可能看到：
```
🔍 代币数据来源检查:
  - fromTokenData.network: undefined 或 ETHEREUM
  - toTokenData.network: undefined 或 ETHEREUM
🔀 使用DEX服务: ETHEREUM (Chain ID: 1)
🔍 DEX服务类型: DirectDexService
```

## 可能的修复方案

### 1. **如果代币数据网络字段不正确**

需要检查资产数据的来源和网络字段设置：

```typescript
// 在walletService.ts中确保网络字段正确设置
store.dispatch(updateAsset({
  symbol: networkConfig.symbol,
  name: networkConfig.name,
  balance: nativeBalance,
  price: nativePrice,
  network: 'BSC', // 确保网络字段正确
  contractAddress: 'native',
  decimals: 18
}));
```

### 2. **如果DEX服务选择逻辑有问题**

需要检查DexFactory的逻辑：

```typescript
// 在DexFactory.ts中添加调试信息
private getDexType(chainId: number): string {
  console.log(`🔍 DexFactory: 获取链ID ${chainId} 的DEX类型`);
  
  const networkKey = Object.entries(NETWORKS).find(([, network]) => 
    network.chainId === chainId
  )?.[0];
  
  console.log(`🔍 DexFactory: 找到网络 ${networkKey}`);
  
  if (!networkKey || !DEX_CONFIGS[networkKey as keyof typeof DEX_CONFIGS]) {
    console.warn(`No DEX configuration found for chainId ${chainId}, using DirectDexService as fallback`);
    return 'direct';
  }
  
  const dexType = DEX_CONFIGS[networkKey as keyof typeof DEX_CONFIGS].type;
  console.log(`🔍 DexFactory: 选择DEX类型 ${dexType}`);
  
  return dexType;
}
```

### 3. **如果DirectDexService仍然使用Uniswap V3**

需要检查DirectDexService的实现，确保它根据网络选择正确的DEX：

```typescript
// 在DirectDexService中根据网络选择DEX
async getQuote(params: SwapParams): Promise<SwapQuote> {
  const network = params.tokenIn.network?.toUpperCase() || 'ETHEREUM';
  
  if (network === 'BSC') {
    // 使用PancakeSwap服务
    const pancakeswapService = PancakeSwapDexService.getInstance();
    return await pancakeswapService.getQuote(params);
  } else {
    // 使用Uniswap服务
    return await this.getUniswapQuote(params);
  }
}
```

## 下一步行动

1. **运行应用并查看调试日志**
2. **根据日志输出确定具体问题**
3. **实施相应的修复方案**
4. **验证修复效果**

## 总结

通过添加详细的调试日志，我们可以准确定位问题所在。最可能的原因是代币数据的网络字段没有正确设置为'BSC'，导致DEX服务选择逻辑回退到默认的DirectDexService，而DirectDexService仍然使用Uniswap V3的合约。
