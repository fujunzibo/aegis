# Invalid Credentials 错误修复

## 问题描述

**错误信息：** `Invalid credentials`

**问题原因：**
- 文件读取时数据格式解析失败
- Base64 编码/解码逻辑可能有问题
- 密码比较时数据格式不一致

## 修复内容

### 1. 优化文件读取逻辑

**修改前：**
- 先尝试 base64 解码，失败后再尝试直接解析
- 如果文件是 base64 编码的，但直接解析失败，base64 解码也可能失败

**修改后：**
- 先尝试直接解析 JSON（兼容 Capacitor 7.x 可能返回字符串的情况）
- 如果直接解析失败，再尝试 base64 解码（因为我们保存时使用 base64）
- 添加详细的错误日志，便于诊断

```typescript
// 智能检测数据格式并解析
try {
  // 尝试 1: 直接解析为 JSON
  parsedData = JSON.parse(rawData);
  console.log('✅ [文件存储] 直接解析成功（纯文本格式）');
} catch (directParseError) {
  // 尝试 2: Base64 解码
  const decodedString = decodeURIComponent(escape(atob(rawData)));
  parsedData = JSON.parse(decodedString);
  console.log('✅ [文件存储] Base64 解码并解析成功');
}
```

### 2. 增强错误日志

添加了详细的错误日志：
- 显示原始数据的前100字符
- 显示数据类型
- 显示具体的错误信息

```typescript
console.error('❌ [文件存储] Base64 解码失败:', base64Error.message);
console.error('❌ [文件存储] 原始数据前100字符:', rawData.substring(0, Math.min(100, rawData.length)));
console.error('❌ [文件存储] 原始数据类型:', typeof rawData);
```

### 3. 改进保存验证

验证保存时也使用智能解析：
- 先尝试直接解析
- 失败后再尝试 base64 解码
- 验证失败不影响保存操作

## 诊断步骤

### 1. 查看控制台日志

在 Chrome DevTools 中查看控制台，应该看到：

**正常登录流程：**
```
📖 [文件存储] 读取文件: data/users.json
📄 [文件存储] 文件内容长度: ...
✅ [文件存储] 直接解析成功（纯文本格式）
或
✅ [文件存储] Base64 解码并解析成功
✅ [文件存储] 已加载用户数据: { userCount: 1, usernames: [...] }
🔐 [本地服务器] 登录请求: { username: "...", passwordLength: ... }
👤 [本地服务器] 查找用户: { username: "...", userFound: true, ... }
🔑 [本地服务器] 密码比较: { match: true, ... }
✅ [本地服务器] 登录成功
```

**如果出现错误：**
```
❌ [文件存储] Base64 解码失败: ...
❌ [文件存储] 原始数据前100字符: ...
❌ [文件存储] 原始数据类型: string
```

### 2. 检查文件内容

使用 ADB 查看文件：
```bash
adb shell run-as aegisW.app cat files/data/users.json
```

**如果文件是 base64 编码的：**
- 看到的会是 base64 字符串（例如：`eyJ1c2VybmFtZSI6...`）
- 需要手动解码才能看到 JSON

**如果文件是纯文本：**
- 直接看到 JSON 格式的数据

### 3. 验证密码

检查日志中的密码比较：
```
🔑 [本地服务器] 密码比较: {
  match: true/false,
  storedPassword: "...",
  inputPassword: "...",
  storedType: "string",
  inputType: "string"
}
```

## 常见问题

### Q1: 仍然显示 "Invalid credentials"

**可能原因：**
1. 文件读取失败
2. Base64 解码失败
3. 密码不匹配

**解决方法：**
1. 查看控制台日志，确认文件是否成功读取
2. 检查密码比较日志，确认密码是否匹配
3. 如果文件损坏，删除并重新注册：
   ```bash
   adb shell run-as aegisW.app rm files/data/users.json
   ```

### Q2: Base64 解码失败

**可能原因：**
1. 文件不是 base64 编码的
2. Base64 字符串格式错误
3. 文件损坏

**解决方法：**
1. 查看错误日志中的原始数据前100字符
2. 检查文件是否损坏
3. 删除文件并重新注册

### Q3: 密码不匹配

**可能原因：**
1. 文件读取时数据解析错误
2. 密码在保存/读取过程中被修改
3. 用户输入错误

**解决方法：**
1. 查看密码比较日志，确认存储的密码和输入的密码
2. 检查文件内容，确认密码是否正确
3. 重新注册用户

## 测试步骤

### 1. 安装新 APK

```bash
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

### 2. 清除旧数据（可选）

```bash
adb shell run-as aegisW.app rm files/data/users.json
```

### 3. 注册新用户

- 打开应用
- 切换到"注册"模式
- 输入用户名和密码
- 完成注册

### 4. 验证登录

- 使用注册时的用户名和密码登录
- 查看控制台日志
- 应该看到成功的登录流程

## 相关文件

- `src/services/localServerService.ts` - 本地服务器，包含文件读写逻辑
  - `loadUsers()` - 加载用户数据（已修复）
  - `saveUsers()` - 保存用户数据
  - `handleLogin()` - 处理登录请求

## 修复总结

1. ✅ 优化文件读取逻辑（先尝试直接解析，再尝试 base64 解码）
2. ✅ 增强错误日志（显示原始数据、数据类型、错误信息）
3. ✅ 改进保存验证（智能解析，不影响保存）
4. ✅ 添加详细的调试日志，便于问题排查

## 下一步

如果问题仍然存在，请：
1. 查看控制台日志，找到具体的错误信息
2. 检查文件内容，确认数据格式
3. 查看密码比较日志，确认密码是否匹配

