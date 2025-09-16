# 多链钱包功能说明

本项目已升级为支持多链的钱包应用，可以在以太坊、Bitcoin、Solana、Sui、Arbitrum等多个区块链网络上使用。

## 支持的网络

### EVM兼容网络
- **Ethereum** - 以太坊主网
- **Polygon** - Polygon网络
- **Arbitrum** - Arbitrum One
- **Optimism** - Optimism主网
- **Base** - Base网络
- **BNB Chain** - BNB智能链
- **Avalanche** - Avalanche C-Chain
- **Celo** - Celo网络
- **zkSync Era** - zkSync Era
- **World Chain** - World Chain
- **Zora** - Zora Network
- **Blast** - Blast网络
- **Manta** - Manta Pacific
- **AlienX** - AlienX网络

### 非EVM网络
- **Bitcoin** - 比特币网络
- **Solana** - Solana区块链
- **Sui** - Sui区块链

## 主要功能

### 1. 多链钱包管理
- 创建支持多个网络的钱包
- 导入现有钱包到不同网络
- 统一管理所有网络的钱包地址
- 本地存储钱包信息

### 2. 网络切换
- 在多个区块链网络间无缝切换
- 自动适配不同网络的代币标准
- 支持原生代币和代币资产

### 3. 资产查看
- 查看所有网络的总资产价值
- 按网络分类显示资产
- 实时价格更新
- 支持300+种加密货币

### 4. 交易功能
- 支持各网络的代币转账
- 集成DEX进行代币交换
- 实时交易状态跟踪

## 技术架构

### 服务层
- `walletService.ts` - EVM兼容网络服务
- `solanaWalletService.ts` - Solana网络服务
- `btcWalletService.ts` - Bitcoin网络服务
- `suiWalletService.ts` - Sui网络服务
- `multiChainWalletService.ts` - 多链钱包管理器

### 组件层
- `MultiChainWalletManager.tsx` - 多链钱包管理界面
- `NetworkSelector.tsx` - 网络选择器
- `WalletOverview.tsx` - 钱包总览

### 配置
- `constants.ts` - 网络配置
- `tokens.ts` - 代币配置
- `networkConstants.ts` - 网络常量

## 使用方法

### 创建多链钱包
1. 点击导航栏的"多链管理器"按钮
2. 选择"创建钱包"
3. 输入钱包名称
4. 选择要支持的网络（可多选）
5. 点击"创建"

### 导入钱包
1. 在"多链管理器"中选择"导入钱包"
2. 输入钱包名称
3. 选择网络类型
4. 输入私钥
5. 点击"导入"

### 查看资产
1. 在"资产"页面查看总资产价值
2. 使用网络选择器切换不同网络
3. 查看各网络的代币余额

## 安全特性

- 私钥本地存储，不会上传到服务器
- 支持硬件钱包集成（计划中）
- 交易签名在本地完成
- 支持多重签名（计划中）

## 开发说明

### 添加新网络
1. 在 `src/utils/constants.ts` 中添加网络配置
2. 在 `src/configs/tokens.ts` 中添加代币配置
3. 在 `src/components/NetworkSelector/networkConstants.ts` 中添加UI配置
4. 创建对应的钱包服务（如需要）

### 添加新代币
1. 在 `src/configs/tokens.ts` 中添加代币信息
2. 确保代币合约地址正确
3. 设置正确的精度（decimals）

## 注意事项

- 某些网络可能需要特定的RPC节点配置
- 私钥格式因网络而异，请确保使用正确的格式
- 交易费用以各网络的原生代币支付
- 建议在测试网络上先进行测试

## 未来计划

- 支持更多区块链网络
- 硬件钱包集成
- 跨链桥接功能
- 去中心化身份（DID）支持
- 多签钱包功能
