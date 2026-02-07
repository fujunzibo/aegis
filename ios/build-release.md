# iOS Release 版本构建指南

## 方法 1: 使用 Xcode（推荐）

### 步骤 1: 打开项目
```bash
cd ios
open App/App.xcworkspace
```

### 步骤 2: 配置签名
1. 在 Xcode 中选择项目 `App`
2. 选择 Target `App`
3. 进入 `Signing & Capabilities` 标签
4. 选择或创建 `Team`（需要 Apple Developer 账号）
5. 选择 `Provisioning Profile`（Xcode 会自动管理）

### 步骤 3: 设置构建配置
1. 选择 `Product > Scheme > Edit Scheme...`
2. 在 `Archive` 下选择 `Release` 配置

### 步骤 4: 构建 Archive
1. 选择 `Product > Archive`
2. 等待构建完成
3. 在 Organizer 窗口中：
   - 选择 Archive
   - 点击 `Distribute App`
   - 选择分发方式：
     - **App Store Connect**: 上传到 App Store
     - **Ad Hoc**: 测试设备分发
     - **Enterprise**: 企业分发
     - **Development**: 开发测试

## 方法 2: 使用命令行

### 前置条件
1. 已安装 Xcode 和命令行工具
2. 已配置签名证书和配置文件

### 构建命令
```bash
cd ios
xcodebuild archive \
    -project App/App.xcodeproj \
    -scheme App \
    -configuration Release \
    -archivePath build/App.xcarchive \
    -allowProvisioningUpdates
```

### 导出 IPA
```bash
xcodebuild -exportArchive \
    -archivePath build/App.xcarchive \
    -exportPath build/export \
    -exportOptionsPlist ExportOptions.plist
```

## 创建 ExportOptions.plist

根据分发方式创建对应的配置文件：

### App Store Connect
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>method</key>
    <string>app-store</string>
    <key>teamID</key>
    <string>YOUR_TEAM_ID</string>
</dict>
</plist>
```

### Ad Hoc
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>method</key>
    <string>ad-hoc</string>
    <key>teamID</key>
    <string>YOUR_TEAM_ID</string>
</dict>
</plist>
```

## 常见问题

### 1. 签名错误
**错误**: `No signing certificate found`
**解决**: 在 Xcode 中配置 Team 和签名证书

### 2. 配置文件缺失
**错误**: `No provisioning profile found`
**解决**: 在 Xcode 中自动管理配置文件，或手动下载配置文件

### 3. 需要更新证书
**错误**: `Certificate expired`
**解决**: 在 Apple Developer 网站更新证书，或在 Xcode 中自动更新

## 验证构建

### 检查 Archive
```bash
# 列出 Archive 内容
xcodebuild -showBuildSettings -archivePath build/App.xcarchive
```

### 检查 IPA
```bash
# 解压并检查 IPA
unzip -l build/export/App.ipa
```

## 相关文件

- `ios/App/App.xcodeproj` - Xcode 项目文件
- `ios/App/App.xcworkspace` - Xcode 工作空间
- `ios/Podfile` - CocoaPods 依赖配置





