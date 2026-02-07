# Android & iOS 发布版本构建指南

## 修改显示方式 / 界面后如何打 Release APK

**是的，需要重新编译。** 改过以下任意一项后，都要先构建前端、同步到 Android，再打 Release APK：

- 显示方式（CSS 变量、状态栏、横竖屏、assets 页字段宽度/间距等）
- 任意前端代码（React 组件、样式、路由等）
- Capacitor 配置或插件

**推荐步骤（在项目根目录执行）：**

```bash
# 1. 构建前端（生成 dist）
npm run build

# 2. 同步到 Android（把 dist 拷到 android 的 assets）
npx cap sync android

# 3. 进入 android 目录并打 Release APK
cd android
.\gradlew assembleRelease
```

或使用已有脚本（脚本内部会执行构建 + 同步，需在项目根目录先执行 `npm run build` 和 `npx cap sync android`，再进 android 执行）：

```bash
npm run build
npx cap sync android
cd android
.\build-release.bat
```

**Release APK 输出路径：**  
`android/app/build/outputs/apk/release/app-release.apk`

---

## Android Release 版本

### 方法 1: 使用自动化脚本（推荐）

#### 生成 Release APK
```bash
cd android
.\build-release.bat
```

#### 生成 Release AAB (用于 Google Play)
```bash
cd android
.\build-release-aab.bat
```

### 方法 2: 手动构建

#### 步骤 1: 构建前端
```bash
npm run build
```

#### 步骤 2: 同步 Capacitor
```bash
npx cap sync android
```

#### 步骤 3: 构建 Release APK
```bash
cd android
.\gradlew assembleRelease
```

#### 步骤 4: 构建 Release AAB (可选)
```bash
cd android
.\gradlew bundleRelease
```

### 输出文件位置

**Release APK:**
```
android/app/build/outputs/apk/release/app-release.apk
```

**Release AAB:**
```
android/app/build/outputs/bundle/release/app-release.aab
```

### 签名配置

签名配置位于：
- **密钥库文件**: `android/app/release.jks`
- **配置文件**: `android/app/signing.properties`

**注意**: 请妥善保管签名密钥，丢失后无法更新应用。

### 验证 APK 签名

```bash
# 检查 APK 信息
aapt dump badging android/app/build/outputs/apk/release/app-release.apk | findstr "package\|versionCode\|versionName"

# 验证签名
jarsigner -verify -verbose -certs android/app/build/outputs/apk/release/app-release.apk
```

### 安装 Release APK

```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

## iOS Release 版本

### 方法 1: 使用 Xcode（推荐）

#### 步骤 1: 构建前端
```bash
npm run build
```

#### 步骤 2: 同步 Capacitor
```bash
npx cap sync ios
```

#### 步骤 3: 打开 Xcode
```bash
cd ios
open App/App.xcworkspace
```

#### 步骤 4: 配置签名
1. 在 Xcode 中选择项目 `App`
2. 选择 Target `App`
3. 进入 `Signing & Capabilities` 标签
4. 选择或创建 `Team`（需要 Apple Developer 账号）
5. 选择 `Provisioning Profile`（Xcode 会自动管理）

#### 步骤 5: 构建 Archive
1. 选择 `Product > Archive`
2. 等待构建完成
3. 在 Organizer 窗口中：
   - 选择 Archive
   - 点击 `Distribute App`
   - 选择分发方式

### 方法 2: 使用命令行（需要配置签名）

#### 步骤 1: 构建前端
```bash
npm run build
```

#### 步骤 2: 同步 Capacitor
```bash
npx cap sync ios
```

#### 步骤 3: 构建 Archive
```bash
cd ios
xcodebuild archive \
    -project App/App.xcodeproj \
    -scheme App \
    -configuration Release \
    -archivePath build/App.xcarchive \
    -allowProvisioningUpdates
```

### 常见问题

#### Android

**1. 签名错误**
- 检查 `signing.properties` 文件是否存在
- 检查 `release.jks` 文件是否存在
- 验证签名配置是否正确

**2. Lint 错误**
- Release 构建会运行 lint 检查
- 修复所有 lint 错误或创建 baseline

**3. 构建失败**
- 检查 Java 版本（需要 Java 17）
- 检查 Gradle 版本
- 清理构建：`.\gradlew clean`

#### iOS

**1. 签名错误**
- 在 Xcode 中配置 Team
- 确保有有效的 Apple Developer 账号
- 检查证书是否过期

**2. 配置文件缺失**
- 在 Xcode 中自动管理配置文件
- 或手动下载配置文件

**3. 构建失败**
- 检查 Xcode 版本
- 检查 CocoaPods 依赖：`pod install`
- 检查项目配置

## 版本信息

当前版本配置：
- **版本代码**: 1
- **版本名称**: 1.0
- **应用 ID**: aegisW.app

更新版本：
- 修改 `android/app/build.gradle` 中的 `versionCode` 和 `versionName`
- 修改 `ios/App/App.xcodeproj/project.pbxproj` 中的版本信息

## 发布检查清单

### Android
- [ ] 构建 Release APK/AAB
- [ ] 验证签名
- [ ] 测试应用功能
- [ ] 检查版本号
- [ ] 更新应用说明
- [ ] 准备应用截图
- [ ] 上传到 Google Play Console

### iOS
- [ ] 构建 Archive
- [ ] 配置签名和配置文件
- [ ] 测试应用功能
- [ ] 检查版本号
- [ ] 更新应用说明
- [ ] 准备应用截图
- [ ] 上传到 App Store Connect

## 相关文件

- `android/build-release.bat` - Android Release APK 构建脚本
- `android/build-release-aab.bat` - Android Release AAB 构建脚本
- `ios/build-release.sh` - iOS Release 构建脚本
- `ios/build-release.md` - iOS Release 详细指南





