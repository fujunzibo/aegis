# 登录错误诊断指南

## 错误信息

**错误：** `Invalid credentials.`

## 可能的原因

### 1. 用户尚未注册

**问题：** 如果用户还没有注册，尝试登录会失败。

**解决方案：**
- 先注册新用户
- 使用注册时设置的用户名和密码登录

### 2. 密码不匹配

**问题：** 输入的密码与注册时设置的密码不一致。

**解决方案：**
- 确认密码是否正确
- 检查是否有大小写、空格等差异

### 3. 数据文件问题

**问题：** `users.json` 文件可能损坏或格式不正确。

**解决方案：**
- 检查文件是否存在
- 验证文件格式是否正确

## 调试步骤

### 步骤1：查看控制台日志

在 Android 应用中打开开发者工具（Chrome DevTools），查看控制台日志：

**应该看到以下日志：**
```
📡 [本地服务器] API 请求: POST /api/login
🔐 [本地服务器] 登录请求: { username: "...", passwordLength: ... }
📂 [本地服务器] 已加载用户数据: { userCount: ..., usernames: [...] }
👤 [本地服务器] 查找用户: { username: "...", userFound: true/false, ... }
🔑 [本地服务器] 密码比较: { match: true/false, ... }
```

### 步骤2：检查用户是否注册

**使用 ADB 查看 users.json：**
```bash
adb shell run-as aegisW.app cat files/data/users.json
```

**检查内容：**
- 确认用户名是否存在
- 确认密码字段是否正确

### 步骤3：验证注册流程

如果用户还没有注册：

1. **先注册新用户**
   - 在登录页面切换到"注册"模式
   - 输入用户名和密码
   - 完成注册流程

2. **验证注册成功**
   - 查看控制台日志，应该看到：
     ```
     ✅ [本地服务器] 注册验证: { userSaved: true, passwordMatch: true, ... }
     ```

3. **然后登录**
   - 使用注册时的用户名和密码登录

## 常见问题

### Q1: 为什么注册后还是无法登录？

**可能原因：**
- 注册时数据保存失败
- 文件写入权限问题
- 数据格式问题

**解决方法：**
1. 查看注册时的日志，确认是否保存成功
2. 使用 ADB 检查文件是否存在
3. 重新注册用户

### Q2: 如何重置用户数据？

**方法1：使用 ADB 删除文件**
```bash
adb shell run-as aegisW.app rm files/data/users.json
```

**方法2：卸载并重新安装应用**
```bash
adb uninstall aegisW.app
adb install -r app\build\outputs\apk\debug\app-debug.apk
```

### Q3: 如何查看当前用户列表？

**使用 ADB：**
```bash
adb shell run-as aegisW.app cat files/data/users.json
```

**或使用导出功能：**
- 在应用设置中点击"导出用户数据"
- 查看导出的 JSON 文件

## 测试流程

### 完整测试流程

1. **清除旧数据（如需要）**
   ```bash
   adb shell run-as aegisW.app rm files/data/users.json
   ```

2. **重新安装 APK**
   ```bash
   adb install -r android\app\build\outputs\apk\debug\app-debug.apk
   ```

3. **注册新用户**
   - 打开应用
   - 切换到"注册"模式
   - 输入用户名和密码
   - 完成注册

4. **验证注册**
   ```bash
   adb shell run-as aegisW.app cat files/data/users.json
   ```

5. **登录测试**
   - 使用注册时的用户名和密码登录
   - 查看控制台日志

## 日志分析

### 正常登录日志示例

```
📡 [本地服务器] API 请求: POST /api/login
🔐 [本地服务器] 登录请求: { username: "testuser", passwordLength: 8 }
📂 [本地服务器] 已加载用户数据: { userCount: 1, usernames: ["testuser"] }
👤 [本地服务器] 查找用户: { username: "testuser", userFound: true, ... }
🔑 [本地服务器] 密码比较: { match: true, ... }
✅ [本地服务器] 登录成功: { username: "testuser", walletCount: 4, ... }
```

### 登录失败日志示例

```
📡 [本地服务器] API 请求: POST /api/login
🔐 [本地服务器] 登录请求: { username: "testuser", passwordLength: 8 }
📂 [本地服务器] 已加载用户数据: { userCount: 0, usernames: [] }
👤 [本地服务器] 查找用户: { username: "testuser", userFound: false, ... }
❌ [本地服务器] 用户不存在: testuser
```

或

```
🔑 [本地服务器] 密码比较: { match: false, storedPassword: "xxx", inputPassword: "yyy", ... }
❌ [本地服务器] 密码不匹配
```

## 快速修复

### 如果用户不存在

**解决方案：** 先注册用户

### 如果密码不匹配

**解决方案：**
1. 确认密码是否正确
2. 重新注册用户（使用新密码）
3. 或使用 ADB 手动修改 users.json

### 如果文件损坏

**解决方案：**
1. 删除文件：`adb shell run-as aegisW.app rm files/data/users.json`
2. 重新注册用户
3. 应用会自动创建新文件

## 相关文件

- `src/services/localServerService.ts` - 本地服务器实现（已添加详细日志）
- `android/view_users_json.bat` - 查看 users.json 的脚本
- `android/USERS_JSON_PATH_ANDROID.md` - 文件路径信息

