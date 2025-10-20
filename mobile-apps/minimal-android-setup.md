# 最小化Android构建环境设置

## 🎯 目标
无需安装完整的Android Studio，仅安装必要的组件来构建APK。

## 📋 必需组件

### 1. Java JDK 11
**下载地址：** https://adoptium.net/temurin/releases/
- 选择 "OpenJDK 11 (LTS)"
- 选择 "Windows x64" 版本
- 下载并安装

### 2. Android SDK Command Line Tools
**下载地址：** https://developer.android.com/studio#command-tools
- 选择 "Command line tools only"
- 下载 `commandlinetools-win-*_latest.zip`
- 解压到 `C:\Android\Sdk\cmdline-tools\latest\`

### 3. Android Platform Tools
**下载地址：** https://developer.android.com/studio/releases/platform-tools
- 下载 `platform-tools_r34.0.4-windows.zip`
- 解压到 `C:\Android\Sdk\platform-tools\`

## ⚙️ 环境变量设置

### 方法1：通过PowerShell设置（临时）
```powershell
# 设置Java环境变量
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-11.0.20.8-hotspot"
$env:PATH += ";$env:JAVA_HOME\bin"

# 设置Android环境变量
$env:ANDROID_HOME = "C:\Android\Sdk"
$env:PATH += ";$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:ANDROID_HOME\platform-tools"

# 验证设置
java -version
adb version
```

### 方法2：通过系统设置（永久）
1. 右键"此电脑" → "属性" → "高级系统设置"
2. 点击"环境变量"
3. 在"系统变量"中添加：
   - `JAVA_HOME` = `C:\Program Files\Eclipse Adoptium\jdk-11.0.20.8-hotspot`
   - `ANDROID_HOME` = `C:\Android\Sdk`
4. 在"Path"中添加：
   - `%JAVA_HOME%\bin`
   - `%ANDROID_HOME%\cmdline-tools\latest\bin`
   - `%ANDROID_HOME%\platform-tools`

## 🔧 安装Android SDK组件

### 1. 接受许可证
```bash
# 创建许可证文件
mkdir C:\Android\Sdk\licenses
echo 24333f8a63b6825ea9c5514f83c2829b004d1fee > C:\Android\Sdk\licenses\android-sdk-license
echo 84831b9409646a918e30573bab4c9c91346d8abd > C:\Android\Sdk\licenses\android-sdk-preview-license
```

### 2. 安装必要的SDK组件
```bash
# 安装Android SDK Platform 34
sdkmanager "platforms;android-34"

# 安装Android SDK Build-Tools
sdkmanager "build-tools;34.0.0"

# 安装Android SDK Platform-Tools
sdkmanager "platform-tools"
```

## 🚀 构建APK

### 1. 验证环境
```bash
# 检查Java
java -version

# 检查Android SDK
sdkmanager --list

# 检查Cordova
cordova --version
```

### 2. 构建应用
```bash
# 进入项目目录
cd mobile-apps

# 构建Android应用
cordova build android

# 构建发布版本
cordova build android --release
```

### 3. 查找APK文件
构建完成后，APK文件位于：
- 调试版本：`platforms\android\app\build\outputs\apk\debug\app-debug.apk`
- 发布版本：`platforms\android\app\build\outputs\apk\release\app-release.apk`

## 🔍 故障排除

### 常见问题1：Java版本错误
```
错误：Unsupported major.minor version
解决：确保使用Java 11或更高版本
```

### 常见问题2：Android SDK未找到
```
错误：Failed to find 'ANDROID_HOME' environment variable
解决：检查环境变量设置
```

### 常见问题3：许可证未接受
```
错误：You have not accepted the license agreements
解决：运行 sdkmanager --licenses 并接受所有许可证
```

### 常见问题4：构建工具版本不匹配
```
错误：No matching client found for package name
解决：确保安装了正确版本的build-tools
```

## 📱 安装和测试

### 1. 连接Android设备
```bash
# 启用开发者选项和USB调试
# 连接设备后检查
adb devices
```

### 2. 安装APK
```bash
# 安装调试版本
adb install platforms\android\app\build\outputs\apk\debug\app-debug.apk

# 或直接运行
cordova run android
```

## 💡 优化建议

### 1. 使用Gradle Wrapper
```bash
# 在项目根目录创建gradle wrapper
gradle wrapper --gradle-version 7.5
```

### 2. 配置Gradle属性
创建 `platforms\android\gradle.properties`：
```properties
org.gradle.jvmargs=-Xmx2048m -XX:MaxPermSize=512m -XX:+HeapDumpOnOutOfMemoryError -Dfile.encoding=UTF-8
android.useAndroidX=true
android.enableJetifier=true
```

### 3. 优化构建时间
```bash
# 启用并行构建
echo org.gradle.parallel=true >> platforms\android\gradle.properties
echo org.gradle.daemon=true >> platforms\android\gradle.properties
```

## 🎉 完成！

按照以上步骤，您就可以在不安装Android Studio的情况下构建Android APK了！

**总安装大小：** 约500MB（相比Android Studio的3GB+）
**构建时间：** 首次构建约5-10分钟，后续构建约1-2分钟
