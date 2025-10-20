# Wallet51 移动应用构建指南

## 项目概述
这是一个基于WebView技术的多链Web3钱包移动应用，支持Android和iOS平台。

## 环境要求

### Android开发环境
1. **Java JDK 11或更高版本**
   - 下载地址：https://www.oracle.com/java/technologies/downloads/
   - 或使用OpenJDK：https://adoptium.net/

2. **Android Studio**
   - 下载地址：https://developer.android.com/studio
   - 安装时选择Android SDK

3. **环境变量配置**
   ```bash
   # Windows (PowerShell)
   $env:ANDROID_HOME = "C:\Users\YourUsername\AppData\Local\Android\Sdk"
   $env:PATH += ";$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\tools"
   
   # Windows (CMD)
   set ANDROID_HOME=C:\Users\YourUsername\AppData\Local\Android\Sdk
   set PATH=%PATH%;%ANDROID_HOME%\platform-tools;%ANDROID_HOME%\tools
   ```

### iOS开发环境 (仅限macOS)
1. **Xcode 12.0或更高版本**
2. **iOS 12.0或更高版本**
3. **CocoaPods** (如果使用CocoaPods插件)

## 构建步骤

### 1. 准备环境
```bash
# 确保在项目根目录
cd mobile-apps

# 安装依赖
npm install
```

### 2. 构建Android应用
```bash
# 构建APK
cordova build android

# 构建发布版本
cordova build android --release

# 在设备上运行
cordova run android
```

### 3. 构建iOS应用 (仅限macOS)
```bash
# 构建iOS应用
cordova build ios

# 在模拟器中运行
cordova run ios

# 在设备上运行
cordova run ios --device
```

## 项目结构

```
mobile-apps/
├── config.xml              # Cordova配置文件
├── www/                    # Web应用文件
│   ├── index.html          # 主页面
│   ├── assets/             # 静态资源
│   └── icons/              # 应用图标
├── platforms/              # 平台特定代码
│   ├── android/            # Android项目
│   └── ios/                # iOS项目
└── plugins/                # Cordova插件
```

## 功能特性

### Web3钱包功能
- 多链支持（Ethereum, BSC, Polygon, Arbitrum等）
- 钱包创建和导入
- 代币交易和DEX交换
- NFT支持
- 跨链桥接

### 移动端优化
- 响应式设计
- 触摸友好的界面
- 相机集成（二维码扫描）
- 文件系统访问
- 网络状态监控

## 配置说明

### Android配置
- 最低SDK版本：21 (Android 5.0)
- 目标SDK版本：34 (Android 14)
- 权限：网络访问、相机、文件存储

### iOS配置
- 最低版本：iOS 12.0
- 权限：网络访问、相机使用
- 支持HTTP连接（用于开发环境）

## 调试和测试

### Android调试
```bash
# 查看设备日志
adb logcat

# 安装APK到设备
adb install platforms/android/app/build/outputs/apk/debug/app-debug.apk
```

### iOS调试
- 使用Xcode打开项目：`platforms/ios/Wallet51.xcworkspace`
- 在Xcode中运行和调试

## 发布准备

### Android发布
1. 生成签名密钥
2. 配置发布版本
3. 构建发布APK
4. 上传到Google Play Store

### iOS发布
1. 配置开发者证书
2. 设置App Store Connect
3. 构建发布版本
4. 上传到App Store

## 常见问题

### Android构建失败
- 检查Android SDK是否正确安装
- 确认环境变量设置正确
- 确保Java版本兼容

### iOS构建失败
- 确认Xcode版本
- 检查开发者证书
- 验证设备连接

## 技术支持

如有问题，请检查：
1. Cordova版本兼容性
2. 平台SDK版本
3. 插件兼容性
4. 网络连接状态

---

**注意**: 此应用基于WebView技术，需要确保Web应用在移动端正常运行。建议在发布前进行充分测试。
