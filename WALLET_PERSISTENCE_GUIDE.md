# 多链钱包持久化功能指南

## 概述

本项目已升级为支持多链钱包的完整解决方案，所有创建的钱包信息都会自动保存到 `src/data/users.json` 文件中，确保数据持久化。

## 功能特性

### 🔗 支持的网络 (17个)
- **EVM兼容网络** (14个): Ethereum, Polygon, Arbitrum, Optimism, Base, BNB Chain, Avalanche, Celo, zkSync Era, World Chain, Zora, Blast, Manta, AlienX
- **非EVM网络** (3个): Bitcoin, Solana, Sui

### 💾 数据持久化
- 所有钱包信息自动保存到 `users.json` 文件
- 每个网络的钱包都有独立的记录
- 支持钱包名称格式：`{钱包名}_{网络名}`

## 使用方法

### 1. 通过UI界面创建钱包

1. 登录到应用
2. 点击导航栏的"多链管理器"按钮
3. 选择"创建钱包"
4. 输入钱包名称（如：btc001）
5. 选择要支持的网络（可多选）
6. 点击"创建"

### 2. 通过UI界面导入钱包

1. 在"多链管理器"中选择"导入钱包"
2. 输入钱包名称和私钥
3. 选择网络类型
4. 点击"导入"

### 3. 通过控制台测试

在浏览器控制台中运行以下命令：

```javascript
// 运行完整演示
runMultiChainDemo()

// 测试钱包持久化功能
testWalletPersistence()

// 显示网络信息
showNetworkInfo()
```

## 数据存储格式

### users.json 文件结构

```json
{
  "用户名": {
    "password": "密码",
    "wallets": [
      {
        "name": "btc001_BITCOIN",
        "address": "比特币地址",
        "privateKey": "比特币私钥"
      },
      {
        "name": "btc001_SOLANA", 
        "address": "Solana地址",
        "privateKey": "Solana私钥"
      },
      {
        "name": "sol001_SOLANA",
        "address": "Solana地址", 
        "privateKey": "Solana私钥"
      },
      {
        "name": "sol001_SUI",
        "address": "Sui地址",
        "privateKey": "Sui私钥"
      }
    ]
  }
}
```

## 技术实现

### 核心服务

1. **MultiChainWalletService** (`src/services/multiChainWalletService.ts`)
   - 管理多链钱包的创建和导入
   - 自动调用API保存钱包信息到users.json

2. **createCustomWallet API** (`src/api/auth.ts`)
   - 支持自定义钱包信息（地址、私钥）的保存
   - 与现有用户系统完全集成

3. **网络特定服务**
   - `suiWalletService.ts` - Sui网络钱包服务
   - `solanaWalletService.ts` - Solana网络钱包服务  
   - `btcWalletService.ts` - Bitcoin网络钱包服务

### 钱包命名规则

- 多链钱包：`{钱包名}_{网络名}`
- 例如：btc001 钱包在 Bitcoin 网络下保存为 `btc001_BITCOIN`
- 例如：sol001 钱包在 Solana 网络下保存为 `sol001_SOLANA`

## 测试验证

### 1. 运行测试脚本

```bash
# 启动开发服务器
npm run dev

# 在浏览器控制台中运行
testWalletPersistence()
```

### 2. 检查数据保存

查看 `src/data/users.json` 文件，确认以下内容：

1. 钱包信息已保存到对应用户名下
2. 每个网络的钱包都有独立记录
3. 地址和私钥信息正确保存
4. 钱包名称格式正确

### 3. 验证功能

1. 创建钱包后刷新页面，钱包信息仍然存在
2. 不同用户的钱包信息独立存储
3. 支持的钱包类型包括：EVM、Bitcoin、Solana、Sui

## 安全注意事项

- 私钥信息存储在本地 `users.json` 文件中
- 生产环境中应使用加密存储
- 建议定期备份钱包信息
- 私钥泄露风险需要用户自行承担

## 故障排除

### 常见问题

1. **钱包创建失败**
   - 检查用户是否已登录
   - 确认网络连接正常
   - 查看控制台错误信息

2. **数据未保存**
   - 检查服务器是否运行
   - 确认API调用成功
   - 查看 `users.json` 文件权限

3. **钱包导入失败**
   - 检查私钥格式是否正确
   - 确认网络类型匹配
   - 验证私钥有效性

### 调试方法

1. 打开浏览器开发者工具
2. 查看控制台日志
3. 检查网络请求状态
4. 验证 `users.json` 文件内容

## 更新日志

- ✅ 添加多链钱包支持
- ✅ 实现钱包信息持久化
- ✅ 集成用户系统
- ✅ 支持17个区块链网络
- ✅ 添加测试和演示脚本

