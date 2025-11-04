# Node.js 22 与 Vite 兼容性问题修复

## 问题描述

在使用 Node.js v22.x 运行 Vite 5.4.10 时，可能会遇到以下错误：

```
TypeError: server.shouldUpgradeCallback is not a function
    at parserOnIncoming (node:_http_server:1076:28)
```

这是 Node.js 22 与 Vite 5.4.10 之间的已知兼容性问题。

## 解决方案

### 方案 1：更新 Vite 到最新版本（推荐）

```bash
npm install vite@latest
```

最新版本的 Vite 可能已经修复了这个问题。

### 方案 2：使用 Node.js 20 LTS（最稳定）

如果更新 Vite 后仍有问题，建议使用 Node.js 20.x LTS 版本：

```bash
# 使用 nvm 切换 Node.js 版本
nvm install 20
nvm use 20
```

或者从官网下载 Node.js 20 LTS：https://nodejs.org/

### 方案 3：使用环境变量（临时方案）

在启动 Vite 前设置环境变量：

**Windows:**
```cmd
set NODE_OPTIONS=--no-experimental-fetch
npm run dev:frontend
```

**PowerShell:**
```powershell
$env:NODE_OPTIONS="--no-experimental-fetch"
npm run dev:frontend
```

**Linux/Mac:**
```bash
NODE_OPTIONS=--no-experimental-fetch npm run dev:frontend
```

### 方案 4：修改 package.json 脚本

在 `package.json` 的脚本中添加环境变量：

```json
{
  "scripts": {
    "dev:frontend": "cross-env NODE_OPTIONS=--no-experimental-fetch vite --port 5173"
  }
}
```

然后安装 `cross-env`：
```bash
npm install --save-dev cross-env
```

## 推荐方案

1. **首先尝试**：更新 Vite 到最新版本
2. **如果仍有问题**：切换到 Node.js 20 LTS
3. **临时方案**：使用环境变量

## 验证修复

启动服务器后，应该看到：
```
VITE v5.x.x  ready in xxx ms

➜  Local:   https://localhost:5173/
```

如果不再出现 `shouldUpgradeCallback` 错误，说明修复成功。


