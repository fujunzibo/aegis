# 发布版本构建总结

## ✅ 构建状态

### Android
- ✅ **Release APK**: 构建成功
- ✅ **Release AAB**: 构建成功
- ✅ **签名配置**: 已配置

### iOS
- ✅ **项目同步**: 已完成
- ⚠️ **构建**: 需要在 macOS 上使用 Xcode 构建

## 📦 输出文件位置

### Android Release APK
```
D:\wallet51.2\android\app\build\outputs\apk\release\app-release.apk
```

**用途**: 直接安装到 Android 设备或分发到第三方应用商店

**安装命令**:
```bash
adb install -r android\app\build\outputs\apk\release\app-release.apk
```

### Android Release AAB
```
D:\wallet51.2\android\app\build\outputs\bundle\release\app-release.aab
```

**用途**: 上传到 Google Play Console

**注意**: AAB 文件不能直接安装到设备，需要上传到 Google Play 商店

### iOS
iOS 项目已同步，但需要在 macOS 上使用 Xcode 构建：

1. 打开项目：
   ```bash
   cd ios
   open App/App.xcworkspace
   ```

2. 在 Xcode 中：
   - 配置签名和 Team
   - 选择 Product > Archive
   - 在 Organizer 中导出 IPA

详细步骤请参考：`ios/build-release.md`

## 🔐 签名信息

### Android
- **密钥库**: `android/app/release.jks`
- **配置文件**: `android/app/signing.properties`
- **密钥别名**: `aegis-key`

**⚠️ 重要**: 请妥善保管签名密钥，丢失后无法更新应用！

## 📱 应用信息

- **应用 ID**: `aegisW.app`
- **应用名称**: `Aegis`
- **版本代码**: `1`
- **版本名称**: `1.0`

## 🚀 快速构建命令

### Android Release APK
```bash
cd android
.\build-release.bat
```

### Android Release AAB
```bash
cd android
.\build-release-aab.bat
```

### iOS（需要 macOS）
```bash
cd ios
open App/App.xcworkspace
# 然后在 Xcode 中构建
```

## 📋 验证步骤

### Android APK
```bash
# 检查 APK 信息
aapt dump badging android/app/build/outputs/apk/release/app-release.apk | findstr "package\|versionCode\|versionName"

# 验证签名
jarsigner -verify -verbose -certs android/app/build/outputs/apk/release/app-release.apk
```

### 安装测试
```bash
# 安装到设备
adb install -r android/app/build/outputs/apk/release/app-release.apk

# 验证安装
adb shell pm list packages | findstr aegisW
```

## 📚 相关文档

- `android/RELEASE_BUILD_GUIDE.md` - Android & iOS 发布构建完整指南
- `android/build-release.bat` - Android Release APK 构建脚本
- `android/build-release-aab.bat` - Android Release AAB 构建脚本
- `ios/build-release.sh` - iOS Release 构建脚本（需要 macOS）
- `ios/build-release.md` - iOS Release 详细指南

## ⚠️ 注意事项

1. **Android 签名**: 确保 `release.jks` 和 `signing.properties` 文件安全保存
2. **iOS 签名**: 需要有效的 Apple Developer 账号和证书
3. **版本号**: 发布前更新版本号（versionCode 和 versionName）
4. **测试**: 发布前务必在真实设备上测试 Release 版本
5. **混淆**: Android Release 构建已禁用代码混淆（minifyEnabled false），如需启用请修改 `build.gradle`

## 🎯 下一步

### Android
1. ✅ Release APK 已构建完成
2. ✅ Release AAB 已构建完成
3. 测试 APK 功能
4. 上传 AAB 到 Google Play Console

### iOS
1. ✅ 项目已同步到 iOS
2. 在 macOS 上使用 Xcode 打开项目
3. 配置签名和 Team
4. 构建 Archive
5. 导出 IPA 并上传到 App Store Connect





