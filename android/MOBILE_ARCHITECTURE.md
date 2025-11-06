# Android 应用架构说明

## ✅ 重要更新

### ✅ 手机端是完整的服务器
**Android 应用现在包含完整的本地服务器，可以独立处理所有 API 请求。**

### ✅ users.json 文件在手机端
**`users.json` 文件存储在 Android 手机文件系统中：`/data/data/aegisW.app/files/data/users.json`**

## 详细架构说明

### 当前架构（已更新）

```
┌─────────────────────────────────────────────────────────────┐
│                    Android 应用                              │
│  ┌─────────────────┐        本地拦截        ┌──────────┐  │
│  │  React 前端     │ ◄───────────────────► │ 本地服务器│  │
│  │  - UI 组件      │    fetch 拦截        │ - API处理 │  │
│  │  - 用户交互     │                       │ - 数据存储│  │
│  └─────────────────┘                       └──────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         Capacitor Filesystem                          │  │
│  │  /data/data/aegisW.app/files/data/users.json         │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘

✅ 完全独立运行，无需远程服务器
✅ 所有数据存储在手机本地
✅ 完全离线工作
```

### Android 应用端（手机）- 完整本地服务器

**位置：** 安装在 Android 手机上的 APK

**功能：**
- ✅ 显示用户界面（React）
- ✅ **包含完整的本地服务器**（`src/services/localServerService.ts`）
- ✅ **存储 `users.json` 文件**：`/data/data/aegisW.app/files/data/users.json`
- ✅ **处理所有 API 请求**（注册、登录、钱包管理等）
- ✅ **完全离线工作**，不需要远程服务器
- ✅ 使用 Capacitor Filesystem 存储数据
- ✅ 拦截 fetch 请求，在本地处理

**应用组件：**
- React 前端界面
- 本地服务器服务（`localServerService.ts`）
- Capacitor 插件（文件系统、网络等）
- API 客户端代码（`src/api/auth.ts`）- 使用 fetch 会被本地拦截

### Web 端服务器（电脑/云服务器）- 可选

**位置：** 运行在电脑或云服务器上（仅用于 Web 版本）

**功能：**
- ✅ 运行 Node.js 服务器（`src/server.js`）
- ✅ 存储 `users.json` 文件：`项目根目录/src/data/users.json`
- ✅ 处理 Web 端的 API 请求
- ✅ 提供代理服务（端口 3001）
- ✅ 提供 API 服务（端口 3003）

**服务器文件：**
- `src/server.js` - 主服务器（仅 Web 端需要）
- `proxy-server.js` - 代理服务器（仅 Web 端需要）
- `src/data/users.json` - 用户数据文件（仅 Web 端）

## 数据流

### 1. 用户注册/登录流程

```
Android 应用
    ↓ (HTTP POST)
后端服务器 (/api/register 或 /api/login)
    ↓ (读取/写入)
users.json 文件 (服务器端)
    ↓ (返回响应)
Android 应用 (显示结果)
```

### 2. 获取钱包数据流程

```
Android 应用
    ↓ (HTTP GET /api/wallets/:username)
后端服务器
    ↓ (读取 users.json)
返回钱包数据 (JSON)
    ↓ (显示)
Android 应用界面
```

## 关键要点

### 1. Android 应用完全独立

**Android 应用现在可以完全独立工作：**

- ✅ **不需要远程服务器**
- ✅ **不需要网络连接**
- ✅ **所有数据存储在手机本地**
- ✅ **所有 API 请求在本地处理**

**应用启动时：**
- ✅ 自动初始化本地服务器
- ✅ 自动创建/加载 `users.json` 文件
- ✅ 拦截所有 API 请求

### 2. users.json 文件位置

**Android 手机端（主要存储位置）：**
```
完整路径：/data/data/aegisW.app/files/data/users.json
相对路径：data/users.json
存储方式：Capacitor Filesystem (Directory.Data)
```

**Web 端服务器（仅 Web 版本需要）：**
```
项目根目录/src/data/users.json
示例：D:\wallet51.2\src\data\users.json
```

### 3. 完全离线工作

**Android 应用现在可以完全离线工作：**
- ✅ 不需要网络连接
- ✅ 不需要远程服务器
- ✅ 所有功能在本地处理
- ✅ 数据持久化存储

## 配置说明

### Android 应用配置

**API 地址配置：**
- 开发环境：`https://localhost:3003`（需要配置电脑 IP）
- 生产环境：`https://your-server-ip:3003` 或 `https://your-domain.com:3003`

**配置文件：** `src/config/server.ts`

### 服务器配置

**启动服务器：**
```bash
# 启动所有服务
npm run dev

# 或分别启动
npm run dev:backend  # API 服务器 (端口 3003)
npm run dev:proxy    # 代理服务器 (端口 3001)
npm run dev:frontend # 前端开发服务器 (端口 5173)
```

## 常见误解

### ❌ 误解1：手机端是服务器
**错误：** 认为 Android 应用包含服务器功能
**正确：** Android 应用只是客户端，通过 API 调用服务器

### ❌ 误解2：users.json 在手机中
**错误：** 认为 users.json 文件存储在手机中
**正确：** users.json 文件只存储在服务器端，手机通过 API 获取数据

### ❌ 误解3：应用可以离线工作
**错误：** 认为应用可以完全离线工作
**正确：** 应用需要网络连接才能访问服务器 API

## 总结

| 项目 | Android 应用端 | Web 端服务器（可选） |
|------|---------------|---------------------|
| **类型** | 本地服务器 + 客户端 | 远程服务器 |
| **users.json** | ✅ 存在（手机文件系统） | ✅ 存在（服务器文件系统） |
| **服务器代码** | ✅ 有（本地服务器） | ✅ 有（Node.js 服务器） |
| **API 端点** | ✅ 提供（本地处理） | ✅ 提供（远程处理） |
| **数据存储** | ✅ 手机文件系统 | ✅ 服务器文件系统 |
| **网络要求** | ❌ 不需要 | ✅ 需要网络连接 |
| **独立性** | ✅ 完全独立 | ❌ 需要服务器运行 |
| **离线工作** | ✅ 支持 | ❌ 不支持 |

## 相关文档

- `android/USERS_JSON_PATH_INFO.md` - users.json 路径信息
- `android/MOBILE_SERVER_GUIDE.md` - 移动端服务器配置指南
- `android/API_CONFIGURATION.md` - API 配置说明
- `START_SERVER.md` - 服务器启动指南

