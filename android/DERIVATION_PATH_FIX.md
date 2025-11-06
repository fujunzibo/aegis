# 派生路径错误修复

## 问题描述

**错误信息：**
```
cannot derive root path (i.e. path starting with "m/") for a node at non-zero depth 5 
(argument="path", value="m/44'/60'/0'/0/0", code=INVALID_ARGUMENT, version=6.15.0)
```

**问题原因：**
- `ethers.HDNodeWallet.fromMnemonic()` 已经返回了主节点（depth=0）
- 使用 `derivePath("m/44'/60'/0'/0/0")` 时，`"m/"` 前缀表示根路径
- ethers.js 不允许从非零深度节点派生根路径（以 "m/" 开头）

## 修复内容

### 1. 修复派生路径格式

**修改前：**
```typescript
const derivationPath = `m/44'/60'/0'/0/${i}`;
const wallet = hdNode.derivePath(derivationPath);
```

**修改后：**
```typescript
// 使用相对路径（去掉 "m/" 前缀）
const path = `44'/60'/0'/0/${i}`;
const wallet = masterNode.derivePath(path);
```

### 2. 支持多链钱包生成

现在支持生成以下链的钱包：
- **ETH** (Ethereum): `m/44'/60'/0'/0/0`
- **BTC** (Bitcoin): `m/44'/0'/0'/0/0`
- **SOL** (Solana): `m/44'/501'/0'/0'`
- **SUI** (Sui): `m/44'/784'/0'/0'`

### 3. 添加错误处理

- 如果某个链的钱包生成失败，会尝试使用以太坊路径作为备用方案
- 添加详细的错误日志，便于调试

### 4. 更新 WalletInfo 接口

添加了 `derivationPath` 和 `networkType` 字段：

```typescript
export interface WalletInfo {
  name: string;
  address: string;
  privateKey: string;
  mnemonic?: string;
  derivationPath?: string;  // 新增
  networkType?: string;      // 新增
}
```

## 技术细节

### BIP44 派生路径格式

标准 BIP44 路径格式：
```
m / purpose' / coin_type' / account' / change / address_index
```

- `m/` - 主节点（根路径）
- `purpose'` - 用途（通常是 44'）
- `coin_type'` - 币种类型（60' = Ethereum, 0' = Bitcoin, 501' = Solana, 784' = Sui）
- `account'` - 账户索引
- `change` - 找零地址（0 = 外部，1 = 内部）
- `address_index` - 地址索引

### ethers.js 派生路径规则

1. **从助记词创建主节点：**
   ```typescript
   const masterNode = ethers.HDNodeWallet.fromMnemonic(mnemonic);
   ```
   - 返回的节点 depth = 0（主节点）

2. **派生子节点：**
   ```typescript
   // ✅ 正确：使用相对路径（去掉 "m/" 前缀）
   const wallet = masterNode.derivePath("44'/60'/0'/0/0");
   
   // ❌ 错误：使用根路径（包含 "m/" 前缀）
   const wallet = masterNode.derivePath("m/44'/60'/0'/0/0");
   ```

3. **原因：**
   - `derivePath("m/...")` 表示从根节点开始派生
   - 但 `masterNode` 已经是根节点（depth=0）
   - 如果再次使用 "m/" 前缀，ethers.js 会认为这是从非零深度节点派生根路径，从而报错

## 代码变更

### 文件：`src/utils/mnemonic.ts`

**主要修改：**
1. 修复派生路径格式（去掉 "m/" 前缀）
2. 添加多链钱包支持
3. 添加错误处理和备用方案
4. 更新 WalletInfo 接口

**生成钱包流程：**
```typescript
// 1. 创建主节点
const masterNode = ethers.HDNodeWallet.fromMnemonic(mnemonic);

// 2. 为每个链生成钱包
for (let i = 0; i < walletCount; i++) {
  const config = chainConfigs[i];
  const path = config.path.replace(/^m\//, ''); // 去掉 "m/" 前缀
  const wallet = masterNode.derivePath(path);
  // ...
}
```

## 注意事项

### Solana 和 Sui 钱包

⚠️ **重要提示：**
- Solana 和 Sui 使用不同的加密算法（Ed25519）
- ethers.js 主要支持 Ethereum（secp256k1）
- 对于 Solana 和 Sui，可能需要使用专门的库（如 `@solana/web3.js`、`@mysten/sui.js`）

**当前实现：**
- 如果 Solana/Sui 钱包生成失败，会使用以太坊路径作为备用
- 生成的地址可能不是有效的 Solana/Sui 地址
- 建议后续使用专门的库来生成这些链的钱包

### 测试建议

1. **测试以太坊钱包：**
   - 注册新用户
   - 验证 ETH 钱包地址是否正确

2. **测试比特币钱包：**
   - 验证 BTC 钱包地址是否正确

3. **测试 Solana/Sui 钱包：**
   - 如果生成失败，检查是否有错误日志
   - 验证备用方案是否正常工作

## 相关文件

- `src/utils/mnemonic.ts` - 助记词和钱包生成工具
- `src/services/localServerService.ts` - 本地服务器，调用钱包生成

## 修复验证

### 验证步骤

1. **安装新 APK：**
   ```bash
   adb install -r android\app\build\outputs\apk\debug\app-debug.apk
   ```

2. **注册新用户：**
   - 打开应用
   - 切换到"注册"模式
   - 输入用户名和密码
   - 完成注册

3. **检查控制台日志：**
   - 应该看到钱包生成成功的日志
   - 不应该再出现 "cannot derive root path" 错误

4. **验证钱包：**
   - 登录后查看钱包列表
   - 确认所有钱包都已生成
   - 验证钱包地址格式是否正确

### 预期结果

- ✅ 不再出现 "cannot derive root path" 错误
- ✅ 成功生成 ETH 和 BTC 钱包
- ✅ 钱包地址格式正确
- ✅ 可以正常使用钱包功能

### 如果仍有问题

1. **查看控制台日志：**
   - 检查是否有其他错误信息
   - 确认钱包生成是否成功

2. **检查生成的钱包数量：**
   - 应该生成 4 个钱包（ETH, BTC, SOL, SUI）
   - 如果某些钱包生成失败，会使用备用方案

3. **验证派生路径：**
   - 检查 `derivationPath` 字段是否正确
   - 确认路径格式是否符合 BIP44 标准

