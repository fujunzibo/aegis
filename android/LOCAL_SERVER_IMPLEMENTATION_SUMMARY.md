# Android 本地服务器实现总结

## ✅ 实现完成

已成功将 Android 应用改造为**完整的本地服务器**，`users.json` 文件现在**存储在手机文件系统中**。

## 📋 实现内容

### 1. 创建本地服务器服务

**文件：** `src/services/localServerService.ts`

**功能：**
- ✅ 拦截所有 `/api/` 请求
- ✅ 使用 Capacitor Filesystem 存储 `users.json`
- ✅ 实现完整的 API 端点：
  - `POST /api/register` - 用户注册（生成助记词和多链钱包）
  - `POST /api/login` - 用户登录
  - `GET /api/wallets/:username` - 获取钱包列表
  - `POST /api/wallets/:username` - 创建钱包
  - `POST /api/wallets/:username/import` - 导入钱包
  - `POST /api/auth/change-password` - 修改密码
  - `GET /api/health` - 健康检查

### 2. 文件存储实现

**存储位置：**
- **相对路径：** `data/users.json`
- **完整路径（Android）：** `/data/data/aegisW.app/files/data/users.json`
- **存储方式：** Capacitor Filesystem (`Directory.Data`)

**实现类：** `FileStorage`
- `loadUsers()` - 从文件读取用户数据
- `saveUsers()` - 保存用户数据到文件
- `ensureDataDir()` - 确保数据目录存在

### 3. 请求拦截机制

**文件：** `src/main.tsx`

**实现：**
```typescript
if (Capacitor.isNativePlatform()) {
  initLocalServer().then(() => {
    interceptFetch(); // 拦截 fetch 请求
  });
}
```

**拦截逻辑：**
- 拦截所有包含 `/api/` 的 `fetch` 请求
- 在本地处理请求，不发送到远程服务器
- 返回模拟的 Response 对象

### 4. API 调用修改

**文件：** `src/api/auth.ts`

**修改内容：**
- ✅ `register()` - 在移动端使用 `fetch`
- ✅ `login()` - 在移动端使用 `fetch`
- ✅ `getWallets()` - 在移动端使用 `fetch`
- ✅ `createWallet()` - 在移动端使用 `fetch`
- ✅ `createCustomWallet()` - 在移动端使用 `fetch`
- ✅ `importWallet()` - 在移动端使用 `fetch`
- ✅ `changePassword()` - 在移动端使用 `fetch`
- ✅ `checkNetworkConnection()` - 在移动端使用 `fetch`

### 5. 服务器配置修改

**文件：** `src/config/server.ts`

**修改内容：**
- 在移动端自动使用 `http://localhost:3003`
- 所有 API 请求会被本地服务器拦截

### 6. 导出功能更新

**文件：** `src/services/exportService.ts`

**修改内容：**
- 从 `data/users.json` 读取（而不是 `users.json`）
- 路径更新为完整的相对路径

## 📁 文件路径信息

### Android 手机端

| 项目 | 值 |
|------|-----|
| **完整路径** | `/data/data/aegisW.app/files/data/users.json` |
| **完整文件名** | `users.json` |
| **相对路径** | `data/users.json` |
| **存储目录** | Capacitor `Directory.Data` |

### 使用 ADB 查看

```bash
# Debug 版本
adb shell run-as aegisW.app cat files/data/users.json

# Release 版本（需要 root）
adb root
adb shell cat /data/data/aegisW.app/files/data/users.json
```

## 🎯 架构变化

### 之前
```
Android 应用 → HTTP API → 远程服务器 → users.json (服务器端)
```

### 现在
```
Android 应用 → 本地服务器拦截 → users.json (手机文件系统)
```

## ✨ 优势

### ✅ 完全离线工作
- 不需要远程服务器
- 不需要网络连接
- 所有数据存储在本地

### ✅ 数据安全
- 数据存储在应用私有目录
- 其他应用无法访问
- 符合 Android 安全规范

### ✅ 性能优化
- 无需网络请求延迟
- 本地文件读写速度快
- 响应时间几乎为零

### ✅ 独立性
- 应用完全自包含
- 不依赖外部服务
- 可以独立运行

## 📝 修改的文件

1. ✅ `src/services/localServerService.ts` - **新建**（本地服务器实现）
2. ✅ `src/main.tsx` - **修改**（初始化本地服务器）
3. ✅ `src/config/server.ts` - **修改**（移动端使用 localhost）
4. ✅ `src/api/auth.ts` - **修改**（移动端使用 fetch）
5. ✅ `src/services/exportService.ts` - **修改**（更新文件路径）

## 🔍 测试验证

### 1. 验证本地服务器初始化
在 Android 应用控制台查看：
```
📱 检测到移动端，初始化本地服务器...
✅ Local server initialized
✅ Fetch interceptor installed for local server
```

### 2. 验证文件创建
使用 ADB 检查：
```bash
adb shell run-as aegisW.app ls -la files/data/
# 应该看到 users.json 文件
```

### 3. 验证功能
- ✅ 注册新用户 → 应该成功，数据保存到手机
- ✅ 登录用户 → 应该成功，从手机读取数据
- ✅ 查看钱包 → 应该显示钱包列表
- ✅ 导出数据 → 应该成功导出 users.json

## 📚 相关文档

- `android/LOCAL_SERVER_IMPLEMENTATION.md` - 详细实现说明
- `android/USERS_JSON_PATH_ANDROID.md` - 文件路径信息
- `android/MOBILE_ARCHITECTURE.md` - 架构说明（已更新）

## 🎉 总结

✅ **Android 应用现在是完整的本地服务器**
✅ **users.json 文件存储在手机文件系统中**
✅ **应用可以完全离线工作**
✅ **所有 API 请求在本地处理**

