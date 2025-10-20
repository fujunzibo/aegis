# Wallet51 移动应用

基于WebView技术的多链Web3钱包移动应用，支持Android和iOS平台。

## 🚀 快速开始

### 1. 环境准备
确保已安装以下软件：
- Node.js (v16或更高版本)
- Cordova CLI: `npm install -g cordova`

### 2. 运行构建脚本
```bash
# Windows (PowerShell)
.\build-simple.ps1

# Windows (CMD)
build-simple.bat
```

### 3. 选择构建选项
- **选项1**: 构建Android应用 (需要Android SDK)
- **选项2**: 构建iOS应用 (需要Xcode, 仅限macOS)
- **选项3**: 准备Web应用文件
- **选项4**: 检查项目状态

## 📱 功能特性

### Web3钱包功能
- ✅ 多链支持 (Ethereum, BSC, Polygon, Arbitrum, Optimism等)
- ✅ 钱包创建和导入
- ✅ 代币交易和DEX交换
- ✅ NFT支持
- ✅ 跨链桥接
- ✅ 实时价格监控

### 移动端优化
- ✅ 响应式设计
- ✅ 触摸友好的界面
- ✅ 相机集成 (二维码扫描)
- ✅ 文件系统访问
- ✅ 网络状态监控
- ✅ 状态栏和启动屏幕

## 🛠️ 技术栈

- **前端**: React + TypeScript + Vite
- **移动端**: Apache Cordova
- **WebView**: 原生WebView组件
- **插件**: 相机、文件、网络、设备信息等

## 📁 项目结构

```
mobile-apps/
├── config.xml              # Cordova配置文件
├── www/                    # Web应用文件
│   ├── index.html          # 主页面
│   ├── assets/             # 静态资源 (CSS, JS)
│   └── icons/              # 应用图标
├── platforms/              # 平台特定代码
│   ├── android/            # Android项目
│   └── ios/                # iOS项目
├── plugins/                # Cordova插件
├── build-simple.ps1        # PowerShell构建脚本
├── build-simple.bat        # CMD构建脚本
├── BUILD_INSTRUCTIONS.md   # 详细构建指南
└── README.md               # 项目说明
```

## 🔧 开发指南

### 更新Web应用
1. 在主项目中运行 `npm run build`
2. 运行构建脚本选择"准备Web应用文件"
3. 重新构建移动应用

### 添加新插件
```bash
cordova plugin add <plugin-name>
```

### 调试
- **Android**: 使用 `adb logcat` 查看日志
- **iOS**: 使用Xcode调试工具

## 📋 系统要求

### Android
- 最低版本: Android 5.0 (API 21)
- 目标版本: Android 14 (API 34)
- 权限: 网络、相机、存储

### iOS
- 最低版本: iOS 12.0
- 权限: 网络、相机
- 开发工具: Xcode 12.0+

## 🚀 发布流程

### Android发布
1. 配置Android SDK环境变量
2. 生成签名密钥
3. 运行 `cordova build android --release`
4. 上传APK到Google Play Store

### iOS发布
1. 配置Xcode和开发者证书
2. 运行 `cordova build ios --release`
3. 使用Xcode上传到App Store Connect

## 🔍 故障排除

### 常见问题
1. **Android构建失败**: 检查Android SDK配置
2. **iOS构建失败**: 确认Xcode版本和证书
3. **WebView加载失败**: 检查网络连接和文件路径

### 获取帮助
- 查看 `BUILD_INSTRUCTIONS.md` 获取详细说明
- 检查Cordova官方文档
- 查看项目日志文件

## 📄 许可证

本项目基于MIT许可证开源。

## 🤝 贡献

欢迎提交Issue和Pull Request来改进项目。

---

**注意**: 此应用基于WebView技术，需要确保Web应用在移动端正常运行。建议在发布前进行充分测试。
