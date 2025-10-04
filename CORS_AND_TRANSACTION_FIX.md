# CORS和交易回滚问题修复

## 问题分析

1. **CORS错误** - `ethereum.publicnode.com` 的CORS策略阻止了请求
2. **交易回滚** - 交易被EVM回滚，可能原因包括流动性池不存在、滑点过大等

## 修复内容

### 1. 修复CORS问题
更换了不支持CORS的RPC节点：

```typescript
// 修复前 - 有CORS限制
rpcUrl: 'https://ethereum.publicnode.com'

// 修复后 - 支持CORS
rpcUrl: 'https://eth.llamarpc.com'
```

更新了以下文件：
- `src/utils/constants.ts` - 网络配置
- `src/utils/web3.ts` - Web3实例创建

### 2. 增强交易验证
添加了流动性池存在性检查：

```typescript
// 检查流动性池是否存在
try {
  const poolAddress = await router.methods.getPool(WRAPPED_ADDRESS, tokenOut.address, bestFee).call();
  console.log(`流动性池地址: ${poolAddress}`);
  
  if (!poolAddress || poolAddress.toString() === '0x0000000000000000000000000000000000') {
    throw new Error(`流动性池不存在: WETH/${tokenOut.symbol} (费率: ${bestFee})`);
  }
} catch (error) {
  console.error('流动性池检查失败:', error);
  throw new Error(`无法找到WETH/${tokenOut.symbol}的流动性池，请检查代币地址和网络`);
}
```

### 3. 添加详细的交易前检查
增加了全面的交易前验证：

```typescript
console.log('交易前检查:');
console.log(`  - 发送者地址: ${account.address}`);
console.log(`  - 发送金额: ${web3.utils.fromWei(amountIn, 'ether')} ETH`);
console.log(`  - 接收代币: ${tokenOut.symbol} (${tokenOut.address})`);
console.log(`  - 最小输出: ${web3.utils.fromWei(minAmountOut, 'ether')} ${tokenOut.symbol}`);
console.log(`  - Gas限制: ${gasEstimate}`);
console.log(`  - 费率: ${bestFee}`);

// 检查账户余额
const accountBalance = await web3.eth.getBalance(account.address);
console.log(`  - 账户ETH余额: ${web3.utils.fromWei(accountBalance, 'ether')} ETH`);

if (BigInt(accountBalance) < BigInt(amountIn)) {
  throw new Error(`账户ETH余额不足: 需要 ${web3.utils.fromWei(amountIn, 'ether')} ETH，实际 ${web3.utils.fromWei(accountBalance, 'ether')} ETH`);
}
```

## 技术细节

### RPC节点选择
- **原节点**: `ethereum.publicnode.com` - 有CORS限制
- **新节点**: `eth.llamarpc.com` - 支持CORS，稳定可靠

### 流动性池检查
- 使用Uniswap V3的`getPool`方法检查池子是否存在
- 验证池子地址不为零地址
- 提供详细的错误信息

### 交易前验证
- 账户余额检查
- 代币地址验证
- 参数完整性检查
- 详细的调试日志

## 验证方法

1. **检查网络连接** - 确认CORS错误已解决
2. **查看控制台日志** - 观察详细的交易前检查信息
3. **测试交易执行** - 尝试进行ETH到USDT的交换
4. **检查流动性池** - 确认WETH/USDT池子存在

## 预期结果

修复后应该：
- ✅ 无CORS错误
- ✅ 网络连接正常
- ✅ 流动性池检查通过
- ✅ 交易执行成功
- ✅ 详细的调试信息

## 常见问题排查

如果仍然出现问题：

1. **检查RPC节点状态** - 确认`eth.llamarpc.com`可用
2. **验证代币地址** - 确认USDT地址正确
3. **检查流动性** - 确认WETH/USDT池子有流动性
4. **查看详细日志** - 观察交易前检查结果
5. **检查账户余额** - 确认有足够的ETH

## 备用RPC节点

如果主要节点不可用，可以考虑以下备用节点：
- `https://rpc.ankr.com/eth`
- `https://eth-mainnet.public.blastapi.io`
- `https://ethereum.publicnode.com` (需要代理)

## 注意事项

- 新RPC节点支持CORS，无需代理
- 流动性池检查可以提前发现交易失败原因
- 详细的日志有助于问题诊断
- 建议在生产环境中使用付费RPC节点以获得更好的稳定性
