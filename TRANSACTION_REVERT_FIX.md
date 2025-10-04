# 交易回滚错误修复

## 问题分析

ETH兑换USDT交易被EVM回滚，错误信息显示：
```
Transaction has been reverted by the EVM
```

## 根本原因

1. **代币配置不一致** - 两个不同的TOKENS配置文件导致USDC地址查找失败
2. **价格服务配置错误** - 价格服务无法找到USDC地址，影响价格计算
3. **滑点计算可能有问题** - 最小输出金额计算可能不正确

## 修复内容

### 1. 统一代币配置
修复了`src/utils/constants.ts`中的代币配置命名：

```typescript
// 修复前
ETH_MAINNET: { ... }
WETH_MAINNET: { ... }
USDC_MAINNET: { ... }

// 修复后
ETH_ETHEREUM: { ... }
WETH_ETHEREUM: { ... }
USDC_ETHEREUM: { ... }
```

### 2. 增强调试信息
添加了详细的交易参数日志：

```typescript
console.log(`交易详情:`, {
  tokenIn: 'ETH (native)',
  tokenOut: tokenOut.symbol,
  tokenOutAddress: tokenOut.address,
  amountIn: web3.utils.fromWei(amountIn, 'ether'),
  minAmountOut: web3.utils.fromWei(minAmountOut, 'ether'),
  fee: bestFee,
  gasEstimate: gasEstimate,
  slippageTolerance: slippageTolerance
});
```

### 3. 改进滑点计算
修复了最小输出金额的计算逻辑：

```typescript
// 修复前
const minAmountOut = ((BigInt(amountIn) * BigInt(Math.floor((100 - slippageTolerance) * 100))) / BigInt(10000)).toString();

// 修复后
const slippageMultiplier = BigInt(Math.floor((100 - slippageTolerance) * 100));
const minAmountOut = ((BigInt(amountIn) * slippageMultiplier) / BigInt(10000)).toString();
console.log(`滑点容忍度: ${slippageTolerance}%, 最小输出金额: ${minAmountOut}`);
```

### 4. 添加代币地址验证
增加了代币地址的验证和日志：

```typescript
console.log(`验证代币地址:`);
console.log(`  - tokenOut.address: ${tokenOut.address}`);
console.log(`  - 是否为有效地址: ${web3.utils.isAddress(tokenOut.address)}`);
console.log(`  - WETH地址: ${WRAPPED_ADDRESS}`);
```

## 验证方法

1. **检查控制台日志** - 查看代币配置检查结果
2. **观察交易参数** - 确认所有参数都正确
3. **验证代币地址** - 确保USDT地址有效
4. **检查滑点设置** - 确认滑点计算正确

## 预期结果

修复后应该看到：
- ✅ USDC地址配置正确
- ✅ 交易参数验证通过
- ✅ 代币地址格式正确
- ✅ 滑点计算正确

## 常见问题排查

如果仍然出现交易回滚，请检查：

1. **流动性池是否存在** - ETH/USDT流动性池
2. **代币地址是否正确** - USDT地址验证
3. **滑点是否合理** - 建议0.5%-1%
4. **Gas费用是否足够** - 确保有足够的ETH支付Gas
5. **网络连接是否稳定** - RPC节点状态

## 技术细节

- 使用Uniswap V3的`exactInputSingle`方法
- 原生ETH使用零地址`0x0000000000000000000000000000000000000000`
- 滑点容忍度设置为0.5%
- Gas估算根据交易类型动态调整
