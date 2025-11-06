# 查看 Release 版本中的 users.json 文件

## 问题

当应用是 **Release 版本**时，Android 系统不允许使用 `run-as` 命令访问应用数据，会出现以下错误：
```
run-as: package not debuggable: aegisW.app
```

## 解决方案

### 方案1: 使用 root 权限（推荐，如果设备已 root）

```bash
# 1. 获取 root 权限
adb root

# 2. 查看文件内容
adb shell cat /data/data/aegisW.app/files/users.json

# 3. 拉取文件到本地
adb pull /data/data/aegisW.app/files/users.json ./users.json

# 4. 查看文件信息
adb shell ls -lh /data/data/aegisW.app/files/users.json
```

**使用批处理脚本：**
```batch
android\view_users_json_release.bat
```

### 方案2: 重新编译 Debug 版本

```bash
# 1. 进入 Android 目录
cd android

# 2. 编译 Debug 版本
.\gradlew assembleDebug

# 3. 安装 Debug APK
adb install -r app\build\outputs\apk\debug\app-debug.apk

# 4. 现在可以使用 run-as 命令
adb shell run-as aegisW.app cat files/users.json
```

**注意：** Debug 版本会启用调试功能，不适合生产环境使用。

### 方案3: 在应用中添加导出功能

在应用中添加一个功能，允许用户将 `users.json` 导出到 SD 卡或通过分享功能导出。

#### 实现步骤

1. **添加导出按钮**（在设置页面或调试页面）

2. **实现导出功能**（TypeScript/JavaScript）

```typescript
// 在 src/services/localServerService.ts 或新文件
import { Filesystem, Directory } from '@capacitor/filesystem';

export async function exportUsersJson() {
  try {
    // 读取文件
    const result = await Filesystem.readFile({
      path: 'users.json',
      directory: Directory.Data,
    });

    // 保存到外部存储（Downloads）
    await Filesystem.writeFile({
      path: 'users.json',
      data: result.data,
      directory: Directory.External,
    });

    // 或者使用 Share API
    const { Share } = await import('@capacitor/share');
    await Share.share({
      title: '导出用户数据',
      text: result.data as string,
      dialogTitle: '分享用户数据',
    });
  } catch (error) {
    console.error('导出失败:', error);
  }
}
```

3. **在 UI 中添加导出按钮**

```tsx
<button onClick={exportUsersJson}>
  导出用户数据
</button>
```

### 方案4: 使用 Android 备份功能（需要手动确认）

```bash
# 1. 创建备份（需要在设备上确认）
adb backup -f backup.ab aegisW.app

# 2. 提取备份文件（需要 Android Backup Extractor）
# 下载: https://github.com/nelenkov/android-backup-extractor
java -jar abe.jar unpack backup.ab backup.tar

# 3. 解压 tar 文件
tar -xf backup.tar

# 4. 在解压的文件中查找 users.json
```

**注意：** 此方法需要用户在设备上手动确认备份，且提取过程较复杂。

## 推荐方案对比

| 方案 | 优点 | 缺点 | 适用场景 |
|------|------|------|----------|
| **Root 权限** | 最简单直接 | 需要设备已 root | 开发/测试设备 |
| **Debug 版本** | 功能完整，可调试 | 不适合生产环境 | 开发阶段 |
| **导出功能** | 用户友好，无需 root | 需要修改代码 | 生产环境 |
| **备份功能** | 系统原生支持 | 需要手动确认，提取复杂 | 不推荐 |

## 快速命令参考

### 检查应用是否可调试
```bash
adb shell dumpsys package aegisW.app | grep -i debuggable
```

### 检查设备是否已 root
```bash
adb shell id
# 如果显示 uid=0，说明已 root
```

### 查看应用数据目录
```bash
adb root
adb shell ls -la /data/data/aegisW.app/files/
```

## 临时解决方案

如果只是想快速查看文件内容，可以：

1. **使用 root 权限**（最快）：
   ```bash
   adb root && adb shell cat /data/data/aegisW.app/files/users.json
   ```

2. **编译 Debug 版本**（最可靠）：
   ```bash
   cd android && gradlew assembleDebug && adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```

## 相关文件

- `android/view_users_json_release.bat` - Release 版本查看脚本
- `android/view_users_json.bat` - 通用查看脚本（适用于 Debug 版本）

