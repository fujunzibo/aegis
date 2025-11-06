# 登录和注册问题修复

## 问题描述

### 问题 1：点击登录显示 "Invalid credentials"
- 用户点击登录按钮后，系统返回 "Invalid credentials"
- 可能原因：数据读取时 base64 解码失败，导致密码不匹配

### 问题 2：注册后点击"我已保存，继续"显示"登录失败，请重试"
- 用户注册后，生成助记词界面出现
- 点击"我已保存，继续"按钮后，系统反馈"登录失败，请重试"
- 可能原因：
  1. `recoverWallets` 函数在 Android 中使用 `axios`，应该使用 `fetch`
  2. 注册时钱包已经生成并保存，不需要再次恢复钱包
  3. base64 解码逻辑有问题

## 修复内容

### 1. 修复注册后自动登录流程

**修改前：**
- 调用 `recoverWallets` 恢复钱包（实际上钱包已经生成并保存）
- 如果 `recoverWallets` 失败，会导致登录失败

**修改后：**
- 注册时钱包已经生成并保存，直接登录即可
- 移除不必要的 `recoverWallets` 调用
- 简化流程：确认助记词 → 直接登录 → 获取钱包列表

```typescript
// 处理助记词确认
const handleMnemonicConfirm = async () => {
  // 注册时钱包已经生成并保存，直接登录即可
  // 不需要再次恢复钱包，因为注册时已经生成了
  const success = await login(formData.username, formData.password);
  
  if (success) {
    dispatch(setUser({ username: formData.username }));
    const wallets = await getWallets(formData.username);
    dispatch(setWallets(wallets));
    navigate('/app');
  }
};
```

### 2. 修复 recoverWallets 函数（虽然现在不使用，但为了完整性）

**修改前：**
- 使用 `axios.post`，在 Android 中不会被拦截

**修改后：**
- 在移动端使用 `fetch`（会被本地服务器拦截）
- 在 Web 端使用 `axios`

```typescript
if (Capacitor.isNativePlatform()) {
  const fetchResponse = await fetch(`${API_BASE_URL}/api/recover-wallets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, mnemonic }),
  });
  // ...
} else {
  const axiosResponse = await axios.post(...);
  // ...
}
```

### 3. 修复 base64 解码逻辑

**修改前：**
- 先尝试直接解析 JSON，失败后再尝试 base64 解码
- 但文件是用 base64 保存的，直接解析肯定会失败

**修改后：**
- 先尝试 base64 解码（因为我们保存时使用 base64 编码）
- 如果 base64 解码失败，再尝试直接解析（兼容旧版本文件）

```typescript
// 先尝试 base64 解码（因为我们保存时使用 base64 编码）
try {
  jsonString = decodeURIComponent(escape(atob(rawData)));
  console.log('✅ [文件存储] Base64 解码成功');
  // 验证解码后的数据是否是有效的 JSON
  JSON.parse(jsonString);
} catch (base64Error) {
  // 如果 base64 解码失败，尝试直接使用原始数据（兼容旧版本文件）
  try {
    JSON.parse(rawData);
    jsonString = rawData;
    console.log('✅ [文件存储] 直接解析成功（旧版本格式）');
  } catch (parseError) {
    throw new Error('无法解析用户数据文件');
  }
}
```

## 修复流程

### 注册流程

1. **用户输入用户名和密码**
2. **点击注册按钮**
3. **系统生成助记词和钱包**
   - 生成助记词
   - 从助记词生成 4 个钱包（ETH, BTC, SOL, SUI）
   - 保存到 `users.json`（base64 编码）
4. **显示助记词界面**
   - 用户查看并保存助记词
   - 点击"我已保存，继续"
5. **自动登录**
   - 直接调用 `login()` 登录
   - 获取钱包列表
   - 导航到主应用

### 登录流程

1. **用户输入用户名和密码**
2. **点击登录按钮**
3. **系统验证凭据**
   - 读取 `users.json`（base64 解码）
   - 验证用户名和密码
   - 获取钱包列表
4. **登录成功**
   - 设置用户状态
   - 设置钱包列表
   - 导航到主应用

## 日志分析

### 正常注册流程日志

```
📝 [本地服务器] 注册请求: { username: "...", passwordLength: ... }
📂 [本地服务器] 注册前用户列表: [...]
✅ [本地服务器] 生成新助记词，长度: 12
✅ [本地服务器] 生成钱包数量: 4
💾 [本地服务器] 保存用户数据: { username: "...", walletCount: 4, ... }
💾 [文件存储] 准备保存数据: { path: "data/users.json", ... }
✅ [文件存储] 已保存用户数据到文件
✅ [本地服务器] 注册验证: { userSaved: true, passwordMatch: true, ... }
✅ [登录页面] 用户确认已保存助记词，开始自动登录...
🔐 [登录页面] 尝试登录用户: ...
🔐 [本地服务器] 登录请求: { username: "...", passwordLength: ... }
📖 [文件存储] 读取文件: data/users.json
✅ [文件存储] Base64 解码成功
✅ [文件存储] 已加载用户数据: { userCount: 1, usernames: [...] }
👤 [本地服务器] 查找用户: { username: "...", userFound: true, ... }
🔑 [本地服务器] 密码比较: { match: true, ... }
✅ [本地服务器] 登录成功
✅ [登录页面] 登录成功，设置用户状态...
📂 [登录页面] 获取钱包列表...
✅ [登录页面] 钱包列表获取成功，数量: 4
✅ [登录页面] 导航到主应用...
```

### 登录失败日志示例

**如果 base64 解码失败：**
```
📖 [文件存储] 读取文件: data/users.json
⚠️ [文件存储] Base64 解码失败，尝试直接解析: ...
❌ [文件存储] 所有解析方式都失败: ...
```

**如果密码不匹配：**
```
👤 [本地服务器] 查找用户: { username: "...", userFound: true, ... }
🔑 [本地服务器] 密码比较: { match: false, storedPassword: "...", inputPassword: "..." }
❌ [本地服务器] 密码不匹配
```

**如果用户不存在：**
```
👤 [本地服务器] 查找用户: { username: "...", userFound: false, ... }
❌ [本地服务器] 用户不存在: ...
```

## 测试步骤

### 测试注册流程

1. **安装新 APK：**
   ```bash
   adb install -r android\app\build\outputs\apk\debug\app-debug.apk
   ```

2. **注册新用户：**
   - 打开应用
   - 切换到"注册"模式
   - 输入用户名和密码
   - 点击注册

3. **验证助记词：**
   - 查看生成的助记词
   - 点击"我已保存，继续"

4. **验证自动登录：**
   - 应该自动登录成功
   - 应该导航到主应用
   - 应该看到钱包列表

### 测试登录流程

1. **使用已注册的用户：**
   - 打开应用
   - 切换到"登录"模式
   - 输入用户名和密码
   - 点击登录

2. **验证登录：**
   - 应该登录成功
   - 应该导航到主应用
   - 应该看到钱包列表

### 查看日志

使用 Chrome DevTools 连接到 Android 设备，查看控制台日志：

**注册时应该看到：**
- ✅ [本地服务器] 注册请求
- ✅ [本地服务器] 生成新助记词
- ✅ [本地服务器] 生成钱包数量
- ✅ [文件存储] 已保存用户数据到文件

**点击"我已保存，继续"后应该看到：**
- ✅ [登录页面] 用户确认已保存助记词，开始自动登录...
- ✅ [本地服务器] 登录请求
- ✅ [文件存储] Base64 解码成功
- ✅ [本地服务器] 登录成功
- ✅ [登录页面] 导航到主应用...

**登录时应该看到：**
- 🔐 [本地服务器] 登录请求
- ✅ [文件存储] Base64 解码成功
- 👤 [本地服务器] 查找用户
- 🔑 [本地服务器] 密码比较: { match: true }
- ✅ [本地服务器] 登录成功

## 常见问题

### Q1: 仍然显示 "Invalid credentials"

**可能原因：**
1. base64 解码失败
2. 密码不匹配
3. 用户数据文件损坏

**解决方法：**
1. 查看控制台日志，确认 base64 解码是否成功
2. 检查密码比较日志，确认密码是否匹配
3. 删除旧文件，重新注册：
   ```bash
   adb shell run-as aegisW.app rm files/data/users.json
   ```

### Q2: 注册后点击"我已保存，继续"仍然失败

**可能原因：**
1. 登录时数据读取失败
2. base64 解码失败

**解决方法：**
1. 查看控制台日志，确认登录流程
2. 检查 base64 解码日志
3. 确认文件是否成功保存

### Q3: 如何查看用户数据文件

**使用 ADB：**
```bash
adb shell run-as aegisW.app cat files/data/users.json
```

**注意：** 如果文件是 base64 编码的，需要手动解码才能看到内容。

## 相关文件

- `src/pages/LoginPage.tsx` - 登录页面，处理注册和登录流程
- `src/api/auth.ts` - 认证 API，包含登录、注册、恢复钱包等功能
- `src/services/localServerService.ts` - 本地服务器，处理文件读写和认证逻辑

## 修复总结

1. ✅ 简化注册后自动登录流程（移除不必要的 `recoverWallets` 调用）
2. ✅ 修复 `recoverWallets` 函数（虽然现在不使用，但为了完整性）
3. ✅ 修复 base64 解码逻辑（先尝试 base64 解码，再尝试直接解析）
4. ✅ 添加详细的日志输出，便于调试
5. ✅ 改进错误处理，提供更清晰的错误信息

