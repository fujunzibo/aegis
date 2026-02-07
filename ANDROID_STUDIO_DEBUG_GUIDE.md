# Android Studio 调试指南

本指南将帮助您在 Android Studio 中打开和调试这个 Capacitor 应用。

## 前置要求

1. **Android Studio** (建议使用最新版本，如 Hedgehog 或 Iguana)
2. **JDK 17** (项目已配置使用 Java 17)
3. **Android SDK** (通过 Android Studio 安装)
4. **Gradle** (Android Studio 会自动管理)

## 步骤 1: 构建 Web 资源

在打开 Android Studio 之前，需要先构建 Web 资源：

```bash
# 在项目根目录执行
npm run build
```

这会生成 `dist` 目录，Capacitor 会使用这个目录作为 WebView 的内容。

## 步骤 2: 同步 Capacitor

```bash
# 将 Web 资源同步到 Android 项目
npx cap sync android
```

## 步骤 3: 在 Android Studio 中打开项目

1. **打开 Android Studio**
2. **选择 "Open"** 或 "File > Open"
3. **导航到项目目录**，选择 `D:\wallet51.2\android` 文件夹
   - ⚠️ **重要**: 选择 `android` 文件夹，而不是项目根目录
4. **等待 Gradle 同步完成**
   - Android Studio 会自动下载依赖
   - 首次打开可能需要几分钟

## 步骤 4: 配置项目设置

### 检查 Gradle 配置

确保以下文件配置正确：

- `android/build.gradle` - 项目级配置
- `android/app/build.gradle` - 应用级配置（已配置 Java 17）
- `android/gradle.properties` - Gradle 属性

### 检查 SDK 版本

在 `android/variables.gradle` 中确认：
- `compileSdkVersion`
- `minSdkVersion`
- `targetSdkVersion`

## 步骤 5: 连接设备或启动模拟器

### 选项 A: 使用物理设备

1. **启用 USB 调试**:
   - 在 Android 设备上：设置 > 关于手机 > 连续点击"版本号"7次
   - 返回设置 > 开发者选项 > 启用"USB 调试"
2. **连接设备**:
   - 用 USB 线连接设备到电脑
   - 在设备上允许 USB 调试
3. **验证连接**:
   ```bash
   adb devices
   ```
   应该能看到您的设备

### 选项 B: 使用 Android 模拟器

1. **创建 AVD (Android Virtual Device)**:
   - Tools > Device Manager
   - Create Device
   - 选择设备型号（建议 Pixel 5 或更新）
   - 选择系统镜像（建议 API 33 或更高）
2. **启动模拟器**:
   - 在 Device Manager 中点击播放按钮

## 步骤 6: 运行和调试应用

### 运行应用（无调试）

1. 在 Android Studio 顶部工具栏选择设备
2. 点击绿色的 **Run** 按钮 (▶️) 或按 `Shift + F10`

### 调试应用（带断点）

1. **设置断点**:
   - 在 Java/Kotlin 代码中点击行号左侧设置断点
   - 对于 WebView 中的 JavaScript，需要在 Chrome DevTools 中调试（见下方）

2. **启动调试**:
   - 点击 **Debug** 按钮 (🐛) 或按 `Shift + F9`
   - 应用会在断点处暂停

3. **调试工具**:
   - **Variables**: 查看变量值
   - **Watches**: 监视表达式
   - **Call Stack**: 查看调用栈
   - **Logcat**: 查看日志输出

## 步骤 7: 调试 WebView 内容（JavaScript）

由于这是 Capacitor 应用，大部分代码在 WebView 中运行。要调试 JavaScript：

### 方法 1: Chrome DevTools

1. **在 Android Studio 中运行应用**（Debug 或 Run 模式）
2. **打开 Chrome 浏览器**
3. **访问**: `chrome://inspect`
4. **找到您的应用**，点击 "inspect"
5. 现在可以在 Chrome DevTools 中：
   - 设置 JavaScript 断点
   - 查看 Console 日志
   - 检查 Network 请求
   - 查看 Elements

### 方法 2: Android Studio Logcat

查看 JavaScript 的 `console.log` 输出：

1. 打开 **Logcat** 窗口（底部工具栏）
2. 过滤标签：`chromium` 或 `WebView`
3. 查看 JavaScript 日志输出

## 步骤 8: 常见调试场景

### 调试原生 Android 代码

如果修改了 `android/app/src/main/java` 中的代码：

1. 设置断点
2. 使用 Debug 模式运行
3. 在 Android Studio 的调试窗口中查看

### 调试 Capacitor 插件

1. 插件代码通常在 `android/app/src/main/java` 中
2. 设置断点并调试
3. 查看 Logcat 获取日志

### 调试网络请求

1. 使用 Chrome DevTools 的 Network 标签
2. 或使用 Android Studio 的 Network Profiler
   - View > Tool Windows > Profiler
   - 选择应用进程
   - 查看 Network 标签

## 步骤 9: 热重载和快速迭代

### 开发工作流

1. **修改 Web 代码** (React/TypeScript):
   ```bash
   npm run build
   npx cap sync android
   ```
   然后在 Android Studio 中重新运行

2. **修改原生代码**:
   - 直接修改 Java/Kotlin 文件
   - Android Studio 会自动检测更改
   - 重新运行应用

### 使用 Live Reload（可选）

在开发模式下，可以配置 Live Reload：

1. 在 `capacitor.config.ts` 中添加：
   ```typescript
   server: {
     url: "http://localhost:5173",
     cleartext: true
   }
   ```

2. 运行开发服务器：
   ```bash
   npm run dev:frontend
   ```

3. 同步配置：
   ```bash
   npx cap sync android
   ```

4. 在 Android Studio 中运行应用
   - WebView 会自动连接到开发服务器
   - 代码更改会自动刷新

## 常见问题排查

### Gradle 同步失败

- **检查网络连接**: Gradle 需要下载依赖
- **检查 JDK**: File > Project Structure > SDK Location，确保使用 JDK 17
- **清理项目**: Build > Clean Project，然后重新同步

### 应用无法安装

- **检查签名配置**: 确保 `android/app/signing.properties` 存在（仅 Release 构建需要）
- **检查设备存储空间**
- **卸载旧版本**: `adb uninstall aegisW.app`

### 断点不生效

- **确保使用 Debug 模式运行**，不是 Run 模式
- **检查代码是否被混淆**: Release 构建可能被混淆
- **重新构建**: Build > Rebuild Project

### WebView 内容不更新

- **重新同步**: `npx cap sync android`
- **清理构建**: Build > Clean Project
- **检查 dist 目录**: 确保 `npm run build` 成功执行

## 有用的快捷键

- `Shift + F10`: 运行应用
- `Shift + F9`: 调试应用
- `Ctrl + F9`: 构建项目
- `Ctrl + Shift + F9`: 重新构建项目
- `Alt + Shift + F9`: 运行配置
- `F8`: 单步跳过
- `F7`: 单步进入
- `Shift + F8`: 单步跳出
- `F9`: 恢复执行

## 日志查看

### Logcat 过滤

在 Logcat 中使用以下标签过滤：
- `chromium`: WebView 相关日志
- `Capacitor`: Capacitor 框架日志
- `aegisW.app`: 应用特定日志

### 自定义日志

在 Java/Kotlin 代码中：
```kotlin
Log.d("MyTag", "Debug message")
Log.e("MyTag", "Error message")
```

在 JavaScript 中：
```javascript
console.log("Debug message");
console.error("Error message");
```

## 下一步

- 查看 `android/` 目录下的其他文档：
  - `MOBILE_SETUP_GUIDE.md`
  - `LOGIN_DEBUG_GUIDE.md`
  - `RELEASE_BUILD_GUIDE.md`

- 了解更多 Capacitor 调试技巧：
  - [Capacitor 官方文档](https://capacitorjs.com/docs)
  - [Android 开发文档](https://developer.android.com/studio/debug)
