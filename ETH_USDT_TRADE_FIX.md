# ETH兑换USDT交易错误修复

## 问题分析

在ETH网络上进行ETH兑换USDT交易时出现"Parameter decoding error: Returned values aren't valid, did it run Out of Gas?"错误。

## 根本原因

1. **ETH代币地址配置错误** - ETH的地址被设置为`0x0000000000000000000000000000000000000000`，但代码期望的是`'native'`
2. **Uniswap V3交易参数错误** - 对于原生ETH交易，`tokenIn`参数应该使用零地址`0x0000000000000000000000000000000000000000`，而不是WETH地址

## 修复内容

### 1. 修复ETH代币配置
```typescript
// 修复前
ETH_ETHEREUM: {
  symbol: 'ETH',
  name: 'Ethereum',
  address: '0x0000000000000000000000000000000000000000', // 错误
  decimals: 18,
  network: 'ETHEREUM'
}

// 修复后
ETH_ETHEREUM: {
  symbol: 'ETH',
  name: 'Ethereum',
  address: 'native', // 正确
  decimals: 18,
  network: 'ETHEREUM'
}
```

### 2. 修复Uniswap V3交易参数
```typescript
// 修复前
const params = {
  tokenIn: WRAPPED_ADDRESS, // 错误：使用WETH地址
  tokenOut: tokenOut.address,
  // ...
};

// 修复后
const params = {
  tokenIn: '0x0000000000000000000000000000000000000000', // 正确：原生ETH使用零地址
  tokenOut: tokenOut.address,
  // ...
};
```

### 3. 增强调试信息
- 添加了详细的交易参数日志
- 添加了费率检测结果日志
- 添加了交易详情输出

## 技术说明

### Uniswap V3原生ETH处理
- 当`tokenIn`是原生ETH时，必须使用零地址`0x0000000000000000000000000000000000000000`
- 交易会通过`value`参数发送ETH
- 内部会自动包装为WETH进行交换

### 费率检测
- 对于原生ETH交易，使用WETH地址查询流动性池费率
- 但交易参数中的`tokenIn`必须是零地址

## 验证方法

1. **检查代币配置** - 确认ETH地址为`'native'`
2. **查看控制台日志** - 观察交易参数和费率检测结果
3. **测试交易** - 尝试进行ETH到USDT的交换

## 预期结果

修复后，ETH兑换USDT的交易应该能够正常执行，不再出现参数解码错误。

## 注意事项

- 确保账户有足够的ETH余额支付Gas费用
- 确保USDT代币地址正确（已验证为`0xdAC17F958D2ee523a2206206994597C13D831ec7`）
- 建议设置合理的滑点容忍度（0.5%-1%）
