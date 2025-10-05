# Uniswap交易地址完整指南

## 🔍 核心概念

Uniswap V3交易需要**多个地址**协同工作，不是所有交易都用同一个地址。

## 📋 必需的地址类型

### 1. **Router地址** (主要交易入口)
- **作用**: 处理所有交易逻辑
- **功能**: 路径查找、滑点保护、代币交换
- **地址**: `0xE592427A0AEce92De3Edee1F18E0157C05861564`

### 2. **Quoter地址** (价格查询)
- **作用**: 获取交易报价
- **功能**: 计算输入/输出金额、价格影响
- **地址**: `0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6`

### 3. **Factory地址** (池管理)
- **作用**: 创建和管理流动性池
- **功能**: 池地址计算、手续费等级管理
- **地址**: `0x1F98431c8aD98523631AE4a59f267346ea31F984`

### 4. **Pool地址** (动态生成)
- **作用**: 具体的流动性池合约
- **功能**: 存储流动性、执行代币交换
- **生成**: 通过Factory合约根据代币对计算

## 🌐 不同网络的地址

### Ethereum主网
```javascript
{
  router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
  quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
  factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984'
}
```

### Optimism
```javascript
{
  router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
  quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
  factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984'
}
```

### Arbitrum
```javascript
{
  router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
  quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
  factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984'
}
```

### Polygon
```javascript
{
  router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
  quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
  factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984'
}
```

### Base
```javascript
{
  router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
  quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
  factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984'
}
```

## 🔄 交易流程中的地址使用

### 1. **价格查询阶段**
```javascript
// 使用Quoter地址获取报价
const quoter = new web3.eth.Contract(QUOTER_ABI, QUOTER_ADDRESS);
const quote = await quoter.methods.quoteExactInputSingle({
  tokenIn: USDC_ADDRESS,
  tokenOut: WETH_ADDRESS,
  fee: 3000,
  amountIn: amount,
  sqrtPriceLimitX96: 0
}).call();
```

### 2. **代币授权阶段**
```javascript
// 使用代币合约地址进行授权
const tokenContract = new web3.eth.Contract(ERC20_ABI, USDC_ADDRESS);
await tokenContract.methods.approve(ROUTER_ADDRESS, amount).send();
```

### 3. **执行交易阶段**
```javascript
// 使用Router地址执行交易
const router = new web3.eth.Contract(ROUTER_ABI, ROUTER_ADDRESS);
await router.methods.exactInputSingle({
  tokenIn: USDC_ADDRESS,
  tokenOut: WETH_ADDRESS,
  fee: 3000,
  recipient: walletAddress,
  deadline: deadline,
  amountIn: amount,
  amountOutMinimum: minAmountOut,
  sqrtPriceLimitX96: 0
}).send();
```

## 🎯 关键要点

### ✅ 正确理解
- **Router地址**: 所有交易都通过这个地址执行
- **Quoter地址**: 所有价格查询都通过这个地址
- **Factory地址**: 用于计算Pool地址
- **Pool地址**: 每个代币对都有不同的Pool地址

### ❌ 常见误解
- ❌ 所有交易都用同一个地址
- ❌ 只需要Router地址就够了
- ❌ Pool地址是固定的

## 🔧 实际应用

在您的项目中，交易流程是：

1. **查询价格** → 使用Quoter地址
2. **检查授权** → 使用代币合约地址
3. **执行授权** → 使用代币合约地址授权给Router
4. **执行交易** → 使用Router地址
5. **Pool交互** → Router自动与相应的Pool地址交互

## 📊 地址关系图

```
用户钱包
    ↓
代币合约 (授权)
    ↓
Router地址 (0xE592...61564) ← 所有交易入口
    ↓
Factory地址 (0x1F98...1F984) ← 计算Pool地址
    ↓
Pool地址 (动态生成) ← 具体流动性池
```

## 🚀 总结

**不是所有交易都用同一个地址！** 需要根据功能使用不同的地址：
- 价格查询 → Quoter地址
- 代币授权 → 代币合约地址
- 执行交易 → Router地址
- 流动性池 → Pool地址（动态计算）

