# 🚀 启动服务器指南

## 当前状态

服务器未运行，需要启动。

## 快速启动方法

### 方法 1：使用批处理文件（最简单）⭐

```cmd
start-all-servers.bat
```

这会自动启动所有服务器（前端、后端、代理）。

### 方法 2：使用 npm 命令

```cmd
npm run dev
```

这会启动所有服务器（前端 5173、后端 3003、代理 3001）。

### 方法 3：仅启动前端

```cmd
npm run dev:frontend
```

## 🔴 如果遇到 Node.js 22 兼容性错误

如果看到 `TypeError: server.shouldUpgradeCallback is not a function` 错误：

### 解决方案 1：切换到 Node.js 20 LTS（推荐）

1. 安装 nvm-windows：https://github.com/coreybutler/nvm-windows/releases
2. 安装并使用 Node.js 20：
   ```cmd
   nvm install 20.11.0
   nvm use 20.11.0
   ```
3. 重新安装依赖：
   ```cmd
   npm install
   ```
4. 启动服务器：
   ```cmd
   npm run dev
   ```

### 解决方案 2：手动设置环境变量

在启动前设置环境变量：

**PowerShell:**
```powershell
$env:NODE_OPTIONS="--no-experimental-global-fetch"
npm run dev:frontend
```

**CMD:**
```cmd
set NODE_OPTIONS=--no-experimental-global-fetch
npm run dev:frontend
```

## 📋 服务器端口

- **前端应用**: https://localhost:5173
- **后端API**: https://localhost:3003
- **代理服务器**: https://localhost:3001

## ✅ 验证服务器是否运行

```cmd
netstat -ano | findstr :5173
```

如果看到输出，说明服务器正在运行。

## 🔍 检查所有服务器状态

运行 PowerShell 脚本：
```powershell
.\check-servers.ps1
```

## ⚠️ 注意事项

1. **证书必须存在**：确保 `certs/server.key` 和 `certs/server.crt` 存在
2. **端口不能被占用**：确保 5173、3003、3001 端口未被占用
3. **浏览器警告**：由于是自签名证书，浏览器会显示安全警告，需要手动接受

## 🛑 停止服务器

按 `Ctrl+C` 停止当前服务器，或关闭命令窗口。

