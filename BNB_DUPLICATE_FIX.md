# BNB重复资产问题修复

## 问题描述

在资产列表中出现了重复的BNB资产显示：
- BNB (BNB) BSC 0.35936715资产

## 问题原因

在项目配置中同时定义了`BNB`和`BSC`两个网络，它们都指向同一个链ID (56)，导致系统认为这是两个不同的网络，从而创建了重复的资产条目。

## 修复内容

### 1. **网络配置统一** (`src/utils/constants.ts`)

**修复前**:
```typescript
BNB: {
  name: 'BNB Chain',
  chainId: 56,
  rpcUrl: 'https://bsc-dataseed.binance.org',
  explorer: 'https://bscscan.com',
  symbol: 'BNB'
},
BSC: {
  name: 'BNB Smart Chain',
  chainId: 56,
  rpcUrl: 'https://bsc-dataseed.binance.org',
  explorer: 'https://bscscan.com',
  symbol: 'BNB',
  alternativeRpcUrls: [...]
}
```

**修复后**:
```typescript
BSC: {
  name: 'BNB Smart Chain',
  chainId: 56,
  rpcUrl: 'https://bsc-dataseed.binance.org',
  explorer: 'https://bscscan.com',
  symbol: 'BNB',
  alternativeRpcUrls: [...]
}
```

### 2. **DEX配置统一** (`src/utils/constants.ts`)

**修复前**:
```typescript
BNB: {
  type: 'pancakeswap_v2',
  router: '0x10ED43C718714eb63d5aA57B78B54704E256024E',
  // ...
},
BSC: {
  type: 'pancakeswap_v2',
  router: '0x10ED43C718714eb63d5aA57B78B54704E256024E',
  // ...
}
```

**修复后**:
```typescript
BSC: {
  type: 'pancakeswap_v2',
  router: '0x10ED43C718714eb63d5aA57B78B54704E256024E',
  // ...
}
```

### 3. **代币配置更新** (`src/configs/tokens.ts`)

**修复前**:
```typescript
// BNB Chain Tokens
ETH_BNB: {
  symbol: 'BNB',
  name: 'BNB',
  address: 'native',
  decimals: 18,
  network: 'BNB'
},
WBNB_BNB: {
  symbol: 'WBNB',
  name: 'Wrapped BNB',
  address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
  decimals: 18,
  network: 'BNB'
},
// ...
```

**修复后**:
```typescript
// BSC Tokens
BNB_BSC: {
  symbol: 'BNB',
  name: 'BNB',
  address: 'native',
  decimals: 18,
  network: 'BSC'
},
WBNB_BSC: {
  symbol: 'WBNB',
  name: 'Wrapped BNB',
  address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
  decimals: 18,
  network: 'BSC'
},
// ...
```

### 4. **网络选择器更新** (`src/components/NetworkSelector/networkConstants.ts`)

**修复前**:
```typescript
{
  id: 'BNB',
  name: 'BNB Chain',
  icon: '/icons/bsc.svg',
  chainId: Number(import.meta.env.VITE_BSC_CHAIN_ID),
  rpcUrl: import.meta.env.VITE_BSC_NETWORK,
  symbol: 'BNB',
  explorerUrl: 'https://bscscan.com'
},
{
  id: 'BSC',
  name: 'BNB Smart Chain',
  icon: '/icons/bsc.svg',
  chainId: 56,
  rpcUrl: 'https://bsc-dataseed.binance.org',
  symbol: 'BNB',
  explorerUrl: 'https://bscscan.com'
}
```

**修复后**:
```typescript
{
  id: 'BSC',
  name: 'BNB Smart Chain',
  icon: '/icons/bsc.svg',
  chainId: 56,
  rpcUrl: 'https://bsc-dataseed.binance.org',
  symbol: 'BNB',
  explorerUrl: 'https://bscscan.com'
}
```

### 5. **服务层更新**

**钱包服务** (`src/services/walletService.ts`):
```typescript
// 修复前
'BNB': 56,

// 修复后
'BSC': 56,
```

**RPC工具** (`src/utils/rpcUtils.ts`):
```typescript
// 修复前
BNB: {
  primary: 'https://bsc-dataseed.binance.org',
  // ...
},
BNB: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],

// 修复后
BSC: {
  primary: 'https://bsc-dataseed.binance.org',
  // ...
},
BSC: ['eth_getBalance', 'eth_call', 'eth_sendTransaction'],
```

**资产列表** (`src/components/Assets/AssetsList.tsx`):
```typescript
// 修复前
BNB: '/icons/bsc.svg',

// 修复后
BSC: '/icons/bsc.svg',
```

## 修复效果

### 修复前
- 资产列表中显示两个BNB资产
- 用户界面混乱
- 数据重复计算

### 修复后
- 只显示一个BNB资产
- 网络统一为BSC
- 数据计算准确

## 技术细节

### 问题根源
1. **重复网络定义**: 同一个链ID (56) 被定义为两个不同的网络
2. **配置不一致**: 不同文件中使用了不同的网络标识符
3. **类型冲突**: TypeScript类型定义不匹配

### 解决方案
1. **统一网络标识**: 只使用`BSC`作为BNB Smart Chain的标识符
2. **清理重复配置**: 移除所有`BNB`网络配置
3. **更新引用**: 将所有`BNB`网络引用更新为`BSC`
4. **类型修复**: 修复TypeScript类型错误

## 验证方法

1. **启动应用**: 运行`npm start`
2. **连接钱包**: 确保钱包中有BNB余额
3. **检查资产列表**: 确认只显示一个BNB资产
4. **网络选择**: 确认网络选择器中只有BSC选项

## 注意事项

1. **向后兼容**: 如果用户之前选择了BNB网络，需要重新选择BSC
2. **缓存清理**: 可能需要清理浏览器缓存
3. **数据迁移**: 现有的BNB资产数据会自动迁移到BSC网络

## 总结

通过统一网络标识符为`BSC`，成功解决了BNB资产重复显示的问题。现在系统中只有一个BNB Smart Chain网络配置，避免了重复资产的问题，提高了用户体验和数据准确性。
