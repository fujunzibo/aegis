# 池子查询错误修复

## 问题分析

ETH兑换USDT交易失败，主要错误：

1. **Uniswap V3池子查询失败** - `could not decode result data (value="0x")`
2. **交易被EVM回滚** - 池子不存在或地址错误导致

## 根本原因

1. **池子地址计算错误** - `computePoolAddress`函数使用了错误的计算逻辑
2. **UniswapV3DexService不稳定** - 池子查询经常失败
3. **价格服务依赖问题** - 价格获取失败影响交易

## 修复内容

### 1. 修复池子地址计算
修复了`UniswapV3DexService.ts`中的`computePoolAddress`函数：

```typescript
// 修复前 - 使用错误的计算逻辑
return ethers.getCreateAddress({
  from: UNISWAP_V3_CONSTANTS.ROUTER_ADDRESS,
  nonce: ethers.toBigInt(/* 错误计算 */)
});

// 修复后 - 使用Uniswap V3工厂合约
const factory = new ethers.Contract(factoryAddress, factoryABI, this.provider);
const poolAddress = await factory.getPool(tokenA, tokenB, fee);
```

### 2. 增强调试信息
添加了详细的池子查询日志：

```typescript
console.log(`代币地址: ${tokenA.symbol}=${tokenAAddress}, ${tokenB.symbol}=${tokenBAddress}`);
console.log(`池子地址: ${poolAddress}`);
console.log(`池子状态: liquidity=${liquidity.toString()}, sqrtPriceX96=${slot0.sqrtPriceX96.toString()}`);
```

### 3. 优化DEX服务选择
修改了`DexFactory.ts`，让ETH网络优先使用DirectDexService：

```typescript
// 对于ETH网络，优先使用DirectDexService，因为它更稳定
if (chainId === 1) { // Ethereum mainnet
  console.log('Using DirectDexService for Ethereum mainnet');
  return 'direct';
}
```

### 4. 改进价格服务错误处理
增强了`price.ts`中的错误处理：

```typescript
try {
  const quote = await dexService.getQuote({...});
  const price = parseFloat(quote.estimatedAmount);
  if (isNaN(price) || price <= 0) {
    console.error(`Invalid price received for ${tokenSymbol} on ${network}`);
    return 0;
  }
  return price;
} catch (error) {
  console.error(`Failed to get price for ${tokenSymbol} on ${network}:`, error);
  return 0;
}
```

## 技术细节

### Uniswap V3池子地址获取
- 使用工厂合约地址：`0x1F98431c8aD98523631AE4a59f267346ea31F984`
- 调用`getPool(tokenA, tokenB, fee)`方法
- 验证池子地址不为零地址

### DEX服务优先级
1. **DirectDexService** - 用于ETH网络，更稳定
2. **UniswapV3DexService** - 用于其他网络
3. **其他专用服务** - 根据网络选择

## 验证方法

1. **检查控制台日志** - 查看池子查询结果
2. **观察DEX服务选择** - 确认使用DirectDexService
3. **验证价格获取** - 确认价格服务正常工作
4. **测试交易执行** - 尝试ETH到USDT交换

## 预期结果

修复后应该看到：
- ✅ 使用DirectDexService进行ETH网络交易
- ✅ 池子查询成功或优雅降级
- ✅ 价格服务正常工作
- ✅ 交易执行成功

## 常见问题排查

如果仍然出现问题：

1. **检查网络连接** - 确保RPC节点正常
2. **验证代币地址** - 确认USDT地址正确
3. **检查流动性** - 确认ETH/USDT池子有流动性
4. **查看详细日志** - 观察池子查询和交易执行过程

## 备用方案

如果UniswapV3DexService仍有问题，系统会自动：
1. 回退到DirectDexService
2. 使用简化的价格计算
3. 提供基本的交易功能
