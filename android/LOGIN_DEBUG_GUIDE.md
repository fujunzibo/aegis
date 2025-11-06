# 登录错误调试指南

## 问题描述

**错误信息：** `Invalid credentials`

**现状：**
- ✅ 注册功能正常
- ✅ 导航栏已修复
- ❌ 登录时显示 "Invalid credentials"

## 调试步骤

### 步骤 1：安装新 APK

```bash
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

### 步骤 2：查看控制台日志

使用 Chrome DevTools 连接到 Android 设备，查看控制台日志。

**注册时应该看到：**
```
📝 [本地服务器] 注册请求: { username: "...", passwordLength: ..., passwordValue: "..." }
💾 [本地服务器] 保存用户数据: { username: "...", passwordValue: "..." }
✅ [本地服务器] 注册验证: {
  passwordMatch: true/false,
  originalPassword: "...",
  savedPassword: "...",
  passwordLengthMatch: true/false
}
```

**登录时应该看到：**
```
🔐 [本地服务器] 登录请求: { username: "...", passwordLength: ... }
📖 [文件存储] 读取文件: data/users.json
✅ [文件存储] 直接解析成功（纯文本格式）
或
✅ [文件存储] Base64 解码并解析成功
✅ [文件存储] 已加载用户数据: { 
  firstUserPasswordFull: "..." 
}
👤 [本地服务器] 查找用户: {
  storedPasswordFull: "...",
  inputPasswordFull: "..."
}
🔑 [本地服务器] 密码比较: {
  match: true/false,
  storedPassword: "...",
  inputPassword: "..."
}
```

### 步骤 3：分析日志

**关键信息：**

1. **注册验证时密码是否匹配？**
   - 如果 `passwordMatch: false`，说明保存时就有问题
   - 查看 `originalPassword` 和 `savedPassword` 是否一致

2. **登录时文件读取是否成功？**
   - 查看是直接解析成功还是 base64 解码成功
   - 查看 `firstUserPasswordFull` 的值

3. **登录时密码比较详情：**
   - 查看 `storedPassword` 和 `inputPassword` 的值
   - 查看 `match` 是否为 true
   - 如果不匹配，查看详细的差异分析

4. **密码差异分析：**
   - 如果密码不匹配，会显示：
     - 密码长度比较
     - 第一个不同字符的位置
     - 字符的 Unicode 编码

### 步骤 4：常见问题排查

#### 问题 1：注册验证时密码不匹配

**现象：**
```
❌ [本地服务器] 注册验证失败：密码不匹配！
原始密码: "..."
保存的密码: "..."
```

**可能原因：**
- Base64 编码/解码导致密码被修改
- 文件保存时数据格式问题

**解决方法：**
- 检查 base64 编码/解码逻辑
- 确保密码在保存和读取时保持一致

#### 问题 2：登录时用户不存在

**现象：**
```
❌ [本地服务器] 用户不存在: username
❌ [本地服务器] 可用用户名: [...]
```

**可能原因：**
- 用户名大小写不一致
- 文件读取失败，使用了默认数据
- 用户数据被清空

**解决方法：**
- 检查用户名是否正确
- 查看文件内容，确认用户是否存在

#### 问题 3：密码不匹配

**现象：**
```
❌ [本地服务器] 密码详细比较失败:
存储的密码: "..."
输入的密码: "..."
密码差异位置 X: { stored: "...", input: "..." }
```

**可能原因：**
- 密码在保存/读取过程中被修改
- Base64 编码/解码导致字符变化
- 文件读取时数据格式问题

**解决方法：**
- 查看密码差异位置，确认是哪个字符不同
- 检查 base64 编码/解码是否正确
- 确认文件读取逻辑是否正确

## 临时解决方案

如果问题持续存在，可以尝试：

### 方案 1：清除数据并重新注册

```bash
# 删除现有数据
adb shell run-as aegisW.app rm files/data/users.json

# 重新注册用户
```

### 方案 2：检查文件内容

```bash
# 查看文件内容（base64 编码）
adb shell run-as aegisW.app cat files/data/users.json

# 如果看到 base64 字符串，需要手动解码
# 或者使用导出功能查看
```

### 方案 3：使用导出功能

在应用中点击"导出用户数据"，查看 users.json 的内容，确认：
- 用户名是否正确
- 密码是否正确
- 数据格式是否正确

## 日志分析示例

### 正常流程

**注册：**
```
💾 [本地服务器] 保存用户数据: { passwordValue: "abc123" }
✅ [本地服务器] 注册验证: { 
  passwordMatch: true,
  originalPassword: "abc123",
  savedPassword: "abc123"
}
```

**登录：**
```
✅ [文件存储] 已加载用户数据: { firstUserPasswordFull: "abc123" }
👤 [本地服务器] 查找用户: {
  storedPasswordFull: "abc123",
  inputPasswordFull: "abc123"
}
🔑 [本地服务器] 密码比较: { match: true }
✅ [本地服务器] 登录成功
```

### 异常流程

**注册验证失败：**
```
❌ [本地服务器] 注册验证失败：密码不匹配！
原始密码: "abc123"
保存的密码: "abc12"  // 长度不同或内容不同
```

**登录密码不匹配：**
```
🔑 [本地服务器] 密码比较: { match: false }
❌ [本地服务器] 密码详细比较失败:
存储的密码: "abc123"
输入的密码: "abc123"
密码差异位置 5: { stored: "3", input: "3" }  // 奇怪，字符相同但不匹配
```

## 下一步

根据日志信息，我们可以：
1. 确认问题是否在保存阶段
2. 确认问题是否在读取阶段
3. 确认密码比较逻辑是否正确

请安装新 APK 后，尝试登录，并将控制台日志发送给我，我会根据日志进一步分析问题。

