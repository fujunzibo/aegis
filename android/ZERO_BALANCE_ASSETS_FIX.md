# 空钱包资产显示修复

## 问题描述

**问题：** 新建的空钱包中显示有资产（余额为0的资产也被显示）

**原因：** 
在资产更新逻辑中，无论余额是否为0，都会将资产添加到 Redux 状态中。虽然在显示时有过滤逻辑（`balance > 0`），但如果资产被添加到状态，可能会在某些地方显示出来。

## 修复方案

修改所有钱包服务的资产更新逻辑，**只在余额大于0时才添加到 Redux 状态中**。

### 修复的文件

1. **`src/services/walletService.ts`**
   - EVM 网络原生代币（ETH、BNB、MATIC等）
   - ERC20 代币

2. **`src/services/solanaWalletService.ts`**
   - SOL 原生代币
   - SPL 代币

3. **`src/services/suiWalletService.ts`**
   - SUI 原生代币
   - Sui 代币

4. **`src/services/btcWalletService.ts`**
   - 已经不会添加资产（余额始终为0）

### 修复逻辑

**修改前：**
```typescript
// 无论余额是否为0，都添加到 Redux
store.dispatch(updateAsset({
  symbol: 'ETH',
  balance: nativeBalance, // 可能是 '0'
  // ...
}));
```

**修改后：**
```typescript
// 只更新余额大于0的资产
const balanceNum = parseFloat(balance || '0');
if (balanceNum > 0) {
  store.dispatch(updateAsset({
    symbol: 'ETH',
    balance: nativeBalance,
    // ...
  }));
  console.log('ETH余额:', nativeBalance);
} else {
  console.log(`⏭️ 跳过余额为0的资产: ETH, 余额: ${nativeBalance}`);
}
```

### 修复效果

1. **空钱包不再显示资产**
   - 余额为0的资产不会被添加到 Redux 状态
   - 界面不会显示空钱包中的资产

2. **性能优化**
   - 减少不必要的状态更新
   - 减少不必要的渲染

3. **日志改进**
   - 添加了跳过余额为0资产的日志
   - 便于调试和监控

## 测试建议

1. **创建新钱包**
   - 注册新用户
   - 创建新钱包
   - 确认资产列表为空（不显示任何资产）

2. **接收资产后**
   - 向钱包地址转入资产
   - 刷新余额
   - 确认只显示余额大于0的资产

3. **清空资产后**
   - 转出所有资产
   - 刷新余额
   - 确认资产列表为空

## APK 位置

```
D:\wallet51.2\android\app\build\outputs\apk\debug\app-debug.apk
```

## 安装新 APK

```bash
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

## 验证步骤

1. 安装新 APK
2. 登录或注册新用户
3. 进入资产页面
4. 确认空钱包不显示任何资产
5. 如果有资产，确认只显示余额大于0的资产

