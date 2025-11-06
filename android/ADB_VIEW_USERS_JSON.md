# 使用 ADB 查看 Android 中的 users.json 文件

## 文件位置

在 Android 系统中，`users.json` 文件存储在：
```
/data/data/aegisW.app/files/users.json
```

这是应用的私有数据目录，需要使用特殊方法访问。

## 快速方法（推荐）

### Windows 批处理脚本
直接运行：
```batch
android\view_users_json.bat
```

## 手动命令方法

### 方法1：使用 run-as（适用于调试版本，无需 root）

```bash
# 查看文件内容
adb shell run-as aegisW.app cat files/users.json

# 查看文件详细信息
adb shell run-as aegisW.app ls -lh files/users.json

# 查看文件是否存在
adb shell run-as aegisW.app test -f files/users.json && echo "文件存在" || echo "文件不存在"
```

### 方法2：复制到 SD 卡后查看（适用于 Release 版本）

```bash
# 1. 复制文件到 SD 卡
adb shell run-as aegisW.app cp files/users.json /sdcard/users.json

# 2. 查看文件内容
adb shell cat /sdcard/users.json

# 3. 或者拉取到本地
adb pull /sdcard/users.json ./users.json

# 4. 清理临时文件
adb shell rm /sdcard/users.json
```

### 方法3：使用 root 权限（需要设备已 root）

```bash
# 获取 root 权限
adb root

# 直接查看文件
adb shell cat /data/data/aegisW.app/files/users.json

# 拉取文件到本地
adb pull /data/data/aegisW.app/files/users.json ./users.json
```

## 常见问题

### 1. `run-as: Package 'aegisW.app' is not debuggable`

**原因**：应用是 Release 版本，`run-as` 只能用于调试版本。

**解决方案**：
- 使用 **方法2**（复制到 SD 卡）
- 或者使用 **方法3**（root 权限）
- 或者重新编译一个调试版本

### 2. `adb: device not found`

**原因**：设备未连接或未授权。

**解决方案**：
1. 确保设备通过 USB 连接
2. 在设备上启用"USB 调试"
3. 在设备上授权计算机进行 USB 调试
4. 运行 `adb devices` 确认设备已连接

### 3. `Permission denied`

**原因**：权限不足。

**解决方案**：
- 使用 `run-as` 命令（方法1）
- 或使用 root 权限（方法3）
- 或使用复制方法（方法2）

## 验证文件完整性

### 查看文件大小和修改时间
```bash
adb shell run-as aegisW.app ls -lh files/users.json
```

### 查看 JSON 格式是否正确
```bash
# 复制到本地后使用 jq 验证（如果已安装）
adb shell run-as aegisW.app cat files/users.json > users.json
jq . users.json
```

### 查看文件内容（美化输出）
```bash
# 如果本地有 jq
adb shell run-as aegisW.app cat files/users.json | jq .
```

## 备份和恢复

### 备份 users.json
```bash
adb shell run-as aegisW.app cat files/users.json > users_backup_$(date +%Y%m%d_%H%M%S).json
```

### 恢复 users.json（需要 root 或调试版本）
```bash
# 1. 复制文件到设备临时位置
adb push users_backup.json /sdcard/users.json

# 2. 使用 run-as 复制到应用目录（调试版本）
adb shell run-as aegisW.app cp /sdcard/users.json files/users.json

# 3. 或者使用 root 权限（Release 版本）
adb root
adb shell cp /sdcard/users.json /data/data/aegisW.app/files/users.json
adb shell chown aegisW.app:aegisW.app /data/data/aegisW.app/files/users.json
```

## 注意事项

1. ⚠️ **安全警告**：`users.json` 包含敏感信息（密码、私钥、助记词），请妥善保管
2. 📱 **调试版本**：`run-as` 方法仅适用于调试版本（debug build）
3. 🔒 **Release 版本**：Release 版本需要使用复制到 SD 卡或 root 权限的方法
4. 💾 **数据备份**：建议定期备份 `users.json` 文件

## 相关文件

- `android/view_users_json.bat` - Windows 批处理脚本（自动执行）
- `src/services/localServerService.ts` - 文件存储实现代码

