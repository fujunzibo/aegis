# 网络连接错误修复

## 问题描述

**错误信息：** `无法连接到服务器，请检查网络连接`

**问题原因：**
1. `/api/health` 路由未实现
2. fetch 拦截器初始化顺序问题（拦截器在服务器初始化后才安装）
3. 缺少详细的调试日志

## 修复内容

### 1. 添加 `/api/health` 路由

在 `src/services/localServerService.ts` 中添加健康检查端点：

```typescript
if (path === '/api/health' && method === 'GET') {
  return { status: 'ok', message: 'Server is running' };
}
```

### 2. 修复拦截器初始化顺序

**修改前：**
- 先初始化服务器，成功后再安装拦截器
- 如果初始化失败，拦截器永远不会安装

**修改后：**
- 立即安装拦截器（在应用启动时）
- 然后在后台异步初始化服务器
- 确保所有 API 请求都能被拦截

```typescript
// 立即安装拦截器
interceptFetch();

// 然后在后台初始化服务器
initLocalServer()
  .then(() => {
    console.log('✅ 本地服务器初始化成功');
  })
  .catch((error) => {
    console.error('❌ 本地服务器初始化失败:', error);
  });
```

### 3. 增强调试日志

添加了详细的日志输出：

- **Fetch 拦截器日志：**
  - 检查每个请求的 URL
  - 显示是否匹配 API 请求规则
  - 显示拦截结果

- **网络检查日志：**
  - 显示平台类型（native/web）
  - 显示 API 基础 URL
  - 显示健康检查请求和响应

- **服务器请求日志：**
  - 显示所有 API 请求的详细信息
  - 显示请求方法和路径
  - 显示请求体内容

## 工作原理

### 本地服务器架构

1. **应用启动时：**
   - 检测到移动端平台
   - 立即安装 fetch 拦截器
   - 开始异步初始化本地服务器

2. **API 请求时：**
   - 拦截所有包含 `/api/` 且包含 `localhost` 或 `127.0.0.1` 的请求
   - 解析 URL 获取路径和请求方法
   - 调用本地服务器的 `handleRequest()` 方法
   - 返回模拟的 Response 对象

3. **健康检查：**
   - `/api/health` 端点返回 `{ status: 'ok', message: 'Server is running' }`
   - 用于验证本地服务器是否正常工作

### 请求拦截规则

拦截器会拦截以下类型的请求：

1. **完整 URL：** `http://localhost:3003/api/health`
2. **相对路径：** `/api/health`
3. **127.0.0.1：** `http://127.0.0.1:3003/api/health`

**匹配条件：**
- URL 包含 `/api/`
- 且（包含 `localhost` 或 `127.0.0.1` 或以 `/api/` 开头）

## 测试步骤

### 1. 安装新 APK

```bash
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

### 2. 查看控制台日志

打开 Chrome DevTools，连接到 Android 设备，查看控制台日志：

**应该看到：**
```
📱 检测到移动端，安装 fetch 拦截器...
✅ Fetch interceptor installed for local server
📱 开始初始化本地服务器...
🚀 Initializing local server...
✅ Local server initialized
✅ 本地服务器初始化成功
```

### 3. 测试登录/注册

**点击登录或注册按钮时，应该看到：**

```
🔍 [网络检查] 开始检查网络连接...
📡 [网络检查] 发送健康检查请求: http://localhost:3003/api/health
🔍 [Fetch拦截器] 检查请求: { url: "http://localhost:3003/api/health", ... }
✅ [Fetch拦截器] 拦截 API 请求: http://localhost:3003/api/health
📡 [本地服务器] API 请求: GET /api/health
✅ [网络检查] 健康检查响应: { ok: true, status: 200, ... }
```

### 4. 验证功能

- ✅ 健康检查应该成功
- ✅ 登录/注册应该不再显示"无法连接到服务器"
- ✅ 所有 API 请求都应该被本地服务器处理

## 常见问题

### Q1: 仍然显示"无法连接到服务器"

**可能原因：**
1. 拦截器未正确安装
2. URL 匹配规则不正确
3. 服务器初始化失败

**解决方法：**
1. 查看控制台日志，确认拦截器是否安装
2. 检查 URL 是否匹配拦截规则
3. 查看服务器初始化日志

### Q2: 健康检查失败

**可能原因：**
1. `/api/health` 路由未正确实现
2. 服务器初始化失败

**解决方法：**
1. 查看服务器日志，确认路由是否注册
2. 检查文件系统权限

### Q3: 拦截器不工作

**可能原因：**
1. 拦截器未在应用启动时安装
2. URL 不匹配拦截规则

**解决方法：**
1. 确认 `interceptFetch()` 在应用启动时被调用
2. 查看拦截器日志，确认 URL 匹配情况

## 相关文件

- `src/main.tsx` - 应用入口，安装拦截器
- `src/services/localServerService.ts` - 本地服务器实现
- `src/api/auth.ts` - 认证 API，包含网络检查
- `src/config/server.ts` - 服务器配置

## 修改总结

1. ✅ 添加 `/api/health` 路由处理
2. ✅ 修复拦截器初始化顺序（立即安装）
3. ✅ 增强调试日志（拦截器、网络检查、服务器请求）
4. ✅ 确保所有 API 请求都能被正确拦截

