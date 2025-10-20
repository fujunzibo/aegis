# 在线构建指南 - 无需安装Android Studio

## 🌐 方案1：使用Cordova Build Service

### 步骤1：准备项目
```bash
# 确保项目已准备好
cd mobile-apps
cordova prepare
```

### 步骤2：使用在线构建
```bash
# 安装Cordova Build Service CLI
npm install -g cordova-build-service

# 构建Android应用
cordova-build-service build android

# 构建iOS应用
cordova-build-service build ios
```

## 🌐 方案2：使用PhoneGap Build

### 步骤1：注册账号
1. 访问 https://build.phonegap.com/
2. 注册免费账号

### 步骤2：上传项目
1. 将项目打包成ZIP文件
2. 上传到PhoneGap Build
3. 选择平台（Android/iOS）
4. 等待构建完成

### 步骤3：下载APK
1. 构建完成后下载APK文件
2. 安装到Android设备测试

## 🌐 方案3：使用Ionic Appflow

### 步骤1：注册账号
1. 访问 https://ionicframework.com/appflow
2. 注册免费账号

### 步骤2：连接Git仓库
1. 将项目推送到GitHub
2. 在Ionic Appflow中连接仓库
3. 配置构建环境

### 步骤3：构建应用
1. 选择平台和配置
2. 触发构建
3. 下载构建结果

## 🛠️ 方案4：使用GitHub Actions（免费）

### 步骤1：创建GitHub仓库
```bash
# 初始化Git仓库
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/yourusername/wallet51-mobile.git
git push -u origin main
```

### 步骤2：创建GitHub Actions配置
创建 `.github/workflows/build.yml` 文件：

```yaml
name: Build Mobile App

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  build-android:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v2
    
    - name: Setup Node.js
      uses: actions/setup-node@v2
      with:
        node-version: '16'
    
    - name: Setup Java
      uses: actions/setup-java@v2
      with:
        java-version: '11'
        distribution: 'adopt'
    
    - name: Setup Android SDK
      uses: android-actions/setup-android@v2
    
    - name: Install Cordova
      run: npm install -g cordova
    
    - name: Install dependencies
      run: npm install
    
    - name: Build Android
      run: |
        cd mobile-apps
        cordova build android --release
    
    - name: Upload APK
      uses: actions/upload-artifact@v2
      with:
        name: android-apk
        path: mobile-apps/platforms/android/app/build/outputs/apk/release/
```

## 📱 方案5：使用Expo（React Native替代）

如果WebView方案遇到问题，可以考虑使用Expo：

### 步骤1：安装Expo CLI
```bash
npm install -g @expo/cli
```

### 步骤2：创建Expo项目
```bash
npx create-expo-app Wallet51Mobile
cd Wallet51Mobile
```

### 步骤3：集成WebView
```bash
npx expo install react-native-webview
```

### 步骤4：构建应用
```bash
# 构建Android
npx expo build:android

# 构建iOS
npx expo build:ios
```

## 🎯 推荐方案

**对于初学者：** 使用方案2（PhoneGap Build）
**对于开发者：** 使用方案4（GitHub Actions）
**对于企业：** 使用方案1（Cordova Build Service）

## 💡 提示

1. **免费方案**：GitHub Actions和PhoneGap Build都有免费额度
2. **学习成本**：在线构建服务学习成本最低
3. **灵活性**：本地构建最灵活，但需要更多配置

选择最适合您需求的方案即可！
