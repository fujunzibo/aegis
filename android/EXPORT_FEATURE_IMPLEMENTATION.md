# 用户数据导出功能实现说明

## 功能概述

已在应用中添加用户数据导出功能，允许用户在生产模式下自行导出 `users.json` 文件，无需使用 ADB 或 root 权限。

## 实现内容

### 1. 安装的依赖

- `@capacitor/share@7.0.2` - 用于分享文件（Android/iOS）

### 2. 创建的文件

- `src/services/exportService.ts` - 导出服务实现
  - 支持 Android/iOS（使用 Share API 或保存到 Downloads）
  - 支持 Web（直接下载文件）
  - 自动格式化 JSON 输出

### 3. 修改的文件

- `src/components/Auth/UserOptionsDialog.tsx`
  - 添加"导出用户数据"按钮
  - 添加导出状态管理
  - 添加错误和成功提示

- `android/app/src/main/AndroidManifest.xml`
  - 添加存储权限（用于保存到 Downloads）

## 使用方法

### 用户操作步骤

1. 登录应用
2. 点击右上角的用户名
3. 在"用户选项"对话框中点击"导出用户数据"
4. 选择分享方式：
   - **Android**: 可以选择分享到其他应用（如文件管理器、邮件等）或保存到 Downloads
   - **Web**: 直接下载 `users.json` 文件

### 导出功能特点

- ✅ **无需 root 权限** - 完全在应用内完成
- ✅ **支持生产版本** - 适用于 Release 版本
- ✅ **跨平台支持** - Android、iOS、Web 都支持
- ✅ **格式化输出** - JSON 文件格式美观易读
- ✅ **错误处理** - 完善的错误提示和异常处理

## 技术实现

### 导出流程

1. **读取数据**
   - Android/iOS: 从 Capacitor Filesystem (`Directory.Data/users.json`) 读取
   - Web: 从 localStorage 读取

2. **格式化数据**
   - 解析 JSON 并格式化（缩进 2 空格）

3. **导出数据**
   - **Android/iOS**: 
     - 优先使用 Share API（分享到其他应用）
     - 如果 Share 失败，保存到 Downloads 目录
   - **Web**: 
     - 创建 Blob 并触发下载

### 权限说明

- **READ_EXTERNAL_STORAGE**: 读取外部存储（Android 10 以下）
- **WRITE_EXTERNAL_STORAGE**: 写入外部存储（Android 10 以下，API ≤ 28）
- **Share API**: 无需额外权限（系统原生支持）

## 测试建议

### Android 测试

1. 编译并安装应用：
   ```bash
   cd android
   .\gradlew assembleDebug
   adb install -r app\build\outputs\apk\debug\app-debug.apk
   ```

2. 测试导出功能：
   - 登录应用
   - 点击用户名 → "导出用户数据"
   - 验证分享对话框是否出现
   - 验证文件是否可分享或保存

3. 验证导出的文件：
   - 如果保存到 Downloads，检查文件是否存在
   - 验证 JSON 格式是否正确

### Web 测试

1. 运行开发服务器：
   ```bash
   npm run dev:frontend
   ```

2. 测试导出功能：
   - 登录应用
   - 点击用户名 → "导出用户数据"
   - 验证文件是否自动下载
   - 验证下载的文件内容是否正确

## 故障排除

### 问题1: Share API 失败

**原因**: 设备不支持 Share API 或权限不足

**解决方案**: 
- 导出服务会自动降级到保存到 Downloads
- 如果仍然失败，检查存储权限

### 问题2: 无法读取文件

**原因**: 
- 文件不存在
- 权限不足
- 路径错误

**解决方案**:
- 确保用户已登录并创建了数据
- 检查 Capacitor Filesystem 权限
- 查看控制台错误信息

### 问题3: 文件格式错误

**原因**: JSON 数据损坏或格式不正确

**解决方案**:
- 导出服务会尝试格式化 JSON
- 如果原始数据损坏，可能需要修复数据源

## 安全注意事项

⚠️ **重要警告**:

1. **敏感数据**: `users.json` 包含：
   - 用户密码（已加密/哈希）
   - 钱包私钥
   - 助记词
   - 钱包地址

2. **安全建议**:
   - 提醒用户妥善保管导出的文件
   - 不要将文件分享给不可信的应用
   - 定期备份并安全存储

3. **隐私考虑**:
   - 导出功能是用户主动操作
   - 数据不会自动上传到服务器
   - 用户完全控制数据导出

## 相关文件

- `src/services/exportService.ts` - 导出服务实现
- `src/components/Auth/UserOptionsDialog.tsx` - 用户选项对话框
- `android/app/src/main/AndroidManifest.xml` - Android 权限配置
- `android/PRODUCTION_MODE_LIMITATIONS.md` - 生产模式限制说明

## 后续改进建议

1. **加密导出**: 可以选择加密导出的文件
2. **备份提醒**: 定期提醒用户备份数据
3. **导入功能**: 添加从文件导入用户数据的功能
4. **云备份**: 集成云存储服务（需用户授权）

