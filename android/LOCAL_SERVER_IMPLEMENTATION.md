# Android 本地服务器实现说明

## 实现概述

已成功将 Android 应用改造为**完整的本地服务器**，`users.json` 文件现在**存储在手机文件系统中**。

## 架构变化

### 之前（客户端模式）
```
Android 应用 → HTTP API → 远程服务器 → users.json (服务器端)
```

### 现在（本地服务器模式）
```
Android 应用 → 本地服务器拦截 → users.json (手机文件系统)
```

## 实现细节

### 1. 本地服务器服务 (`src/services/localServerService.ts`)

**功能：**
- ✅ 拦截所有 `/api/` 请求
- ✅ 使用 Capacitor Filesystem 存储 `users.json`
- ✅ 实现完整的 API 端点（注册、登录、钱包管理等）
- ✅ 支持助记词生成和多链钱包创建

**文件存储位置：**
- **路径：** `data/users.json`
- **完整路径（Android）：** `/data/data/aegisW.app/files/data/users.json`
- **存储方式：** Capacitor Filesystem (`Directory.Data`)

### 2. 请求拦截机制

**在 `src/main.tsx` 中初始化：**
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

### 3. API 端点实现

**支持的端点：**
- ✅ `POST /api/register` - 用户注册
- ✅ `POST /api/login` - 用户登录
- ✅ `GET /api/wallets/:username` - 获取钱包列表
- ✅ `POST /api/wallets/:username` - 创建钱包
- ✅ `POST /api/wallets/:username/import` - 导入钱包
- ✅ `POST /api/auth/change-password` - 修改密码
- ✅ `GET /api/health` - 健康检查

### 4. 配置修改

**`src/config/server.ts`：**
- 在移动端自动使用 `http://localhost:3003`
- 所有 API 请求会被本地服务器拦截

**`src/api/auth.ts`：**
- 在移动端使用 `fetch`（会被拦截）
- 在 Web 端使用 `axios`

## 文件路径信息

### 在 Android 系统中的完整路径

| 项目 | 值 |
|------|-----|
| **相对路径** | `data/users.json` |
| **完整路径** | `/data/data/aegisW.app/files/data/users.json` |
| **存储目录** | Capacitor `Directory.Data` |
| **文件系统** | Android 应用私有文件系统 |

### 使用 ADB 查看文件

```bash
# Debug 版本
adb shell run-as aegisW.app cat files/data/users.json

# Release 版本（需要 root）
adb root
adb shell cat /data/data/aegisW.app/files/data/users.json
```

## 工作流程

### 1. 应用启动
1. 检测到移动端环境
2. 初始化本地服务器
3. 安装 fetch 拦截器
4. 创建/加载 `users.json` 文件

### 2. 用户注册
1. 用户提交注册表单
2. `fetch` 请求被拦截到本地服务器
3. 生成助记词和多链钱包
4. 保存到 `data/users.json`（手机文件系统）

### 3. 用户登录
1. 用户提交登录表单
2. `fetch` 请求被拦截到本地服务器
3. 从 `data/users.json` 读取用户数据
4. 验证密码并返回结果

### 4. 数据导出
1. 用户点击"导出用户数据"
2. 从 `data/users.json` 读取文件
3. 使用 Share API 分享或保存到 Downloads

## 优势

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

## 注意事项

### 1. 数据备份
- ⚠️ 用户需要定期导出 `users.json` 备份
- ⚠️ 卸载应用会删除所有数据
- ✅ 建议添加自动备份功能

### 2. 数据同步
- ⚠️ 多设备之间不会自动同步
- ⚠️ 需要手动导出/导入数据
- ✅ 可以考虑添加云同步功能（可选）

### 3. 文件权限
- ✅ 应用自动拥有文件系统权限
- ✅ 使用 Capacitor Filesystem API
- ✅ 无需额外权限配置

## 测试验证

### 1. 验证本地服务器
```bash
# 在 Android 应用中打开开发者工具
# 查看控制台日志，应该看到：
# ✅ Local server initialized
# ✅ Fetch interceptor installed for local server
```

### 2. 验证文件创建
```bash
# 使用 ADB 检查文件是否存在
adb shell run-as aegisW.app ls -la files/data/
# 应该看到 users.json 文件
```

### 3. 验证 API 功能
- 注册新用户 → 应该成功
- 登录用户 → 应该成功
- 查看钱包 → 应该显示钱包列表
- 导出数据 → 应该成功导出 users.json

## 相关文件

- `src/services/localServerService.ts` - 本地服务器实现
- `src/main.tsx` - 初始化本地服务器
- `src/config/server.ts` - 服务器配置
- `src/api/auth.ts` - API 调用（已修改为使用 fetch）
- `src/services/exportService.ts` - 导出功能（已更新路径）

## 总结

✅ **Android 应用现在是完整的本地服务器**
✅ **users.json 文件存储在手机文件系统中**
✅ **应用可以完全离线工作**
✅ **所有 API 请求在本地处理**

