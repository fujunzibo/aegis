# 切换到 Debug 模式 - 完整指南

## 问题

当你安装的是 **Release 版本** APK 时，会出现以下问题：
- `run-as: package not debuggable: aegisW.app`
- `adbd cannot run as root in production builds`

## 解决方案：编译并安装 Debug 版本

### 方法1：使用自动化脚本（推荐）

```batch
cd android
build-debug.bat
```

脚本会自动：
1. 清理之前的构建
2. 编译 Debug 版本 APK
3. 安装到连接的设备
4. 显示 APK 位置

### 方法2：手动执行命令

#### 步骤1：进入 Android 目录
```powershell
cd android
```

#### 步骤2：清理之前的构建（可选）
```powershell
.\gradlew clean
```

#### 步骤3：编译 Debug 版本
```powershell
.\gradlew assembleDebug
```

#### 步骤4：安装 Debug APK
```powershell
adb install -r app\build\outputs\apk\debug\app-debug.apk
```

#### 步骤5：验证安装
```powershell
adb shell dumpsys package aegisW.app | findstr debuggable
```

应该看到 `debuggable=true`

#### 步骤6：现在可以使用 run-as
```powershell
adb shell run-as aegisW.app cat files/users.json
```

## Debug vs Release 版本的区别

| 特性 | Debug 版本 | Release 版本 |
|------|-----------|--------------|
| **可调试** | ✅ 是 | ❌ 否 |
| **使用 run-as** | ✅ 可以 | ❌ 不可以 |
| **性能** | 较慢 | 优化后 |
| **代码混淆** | 否 | 可选 |
| **签名** | 自动签名 | 需要签名密钥 |
| **适用场景** | 开发/测试 | 生产环境 |

## 验证 Debug 模式

### 检查应用是否可调试
```powershell
adb shell dumpsys package aegisW.app | findstr debuggable
```

输出应该包含：
```
debuggable=true
```

### 测试 run-as 命令
```powershell
adb shell run-as aegisW.app id
```

应该显示应用的用户 ID，而不是错误信息。

## 查看 users.json 文件

安装 Debug 版本后，可以使用：

```powershell
# 查看文件内容
adb shell run-as aegisW.app cat files/users.json

# 查看文件详细信息
adb shell run-as aegisW.app ls -lh files/users.json

# 拉取文件到本地
adb shell run-as aegisW.app cat files/users.json > users.json
```

## 常见问题

### 1. 编译失败：找不到 Gradle

**解决方案：**
```powershell
# Windows
.\gradlew.bat assembleDebug

# 或使用全局 Gradle（如果已安装）
gradle assembleDebug
```

### 2. 安装失败：签名冲突

**解决方案：**
```powershell
# 卸载旧版本
adb uninstall aegisW.app

# 重新安装
adb install app\build\outputs\apk\debug\app-debug.apk
```

### 3. 安装失败：设备存储不足

**解决方案：**
- 清理设备存储空间
- 或卸载其他应用

### 4. 仍然提示 "package not debuggable"

**可能原因：**
- 安装的是 Release APK
- 构建配置未正确设置

**解决方案：**
1. 确认安装的是 Debug APK：
   ```powershell
   adb shell dumpsys package aegisW.app | findstr versionName
   ```
   应该包含 `-debug` 后缀

2. 检查 `build.gradle` 中的 `debug` buildType 配置

3. 重新编译并安装

## 回退到 Release 版本

如果需要回退到 Release 版本：

```powershell
cd android
.\gradlew assembleRelease
adb install -r app\build\outputs\apk\release\app-release.apk
```

## 注意事项

1. ⚠️ **数据保留**：卸载应用会删除所有数据（包括 `users.json`）
   - 建议先备份：使用导出功能或复制文件
   - Debug 和 Release 版本共享同一数据目录，但卸载其中一个会删除数据

2. 🔒 **安全警告**：Debug 版本不适合生产环境使用
   - 任何人都可以使用 `run-as` 访问应用数据
   - 仅用于开发和测试

3. 📱 **版本管理**：Debug 和 Release 版本可以共存
   - 但需要不同的 applicationId（可以通过 `applicationIdSuffix` 区分）
   - 当前配置会覆盖安装，因为 applicationId 相同

## 快速命令参考

```powershell
# 编译 Debug 版本
cd android && .\gradlew assembleDebug

# 安装 Debug APK
adb install -r android\app\build\outputs\apk\debug\app-debug.apk

# 验证可调试
adb shell dumpsys package aegisW.app | findstr debuggable

# 查看 users.json
adb shell run-as aegisW.app cat files/users.json
```

## 相关文件

- `android/build-debug.bat` - 自动化编译和安装脚本
- `android/app/build.gradle` - 构建配置（包含 debug buildType）
- `android/app/src/main/AndroidManifest.xml` - 清单文件（已配置 debuggable）

