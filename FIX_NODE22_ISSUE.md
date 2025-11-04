# 🔴 Node.js 22 兼容性问题 - 最终解决方案

## 问题确认

您使用的是 **Node.js v22.21.0**，与 **Vite 5.4.21** 存在兼容性问题：
```
TypeError: server.shouldUpgradeCallback is not a function
```

之前尝试的环境变量修复方法无效，因为 `--no-experimental-global-fetch` 不是有效的 Node.js 选项。

## ✅ 唯一可靠解决方案：切换到 Node.js 20 LTS

### 步骤 1：安装 nvm-windows

1. 访问：https://github.com/coreybutler/nvm-windows/releases
2. 下载最新版本的 `nvm-setup.exe`
3. 运行安装程序（需要管理员权限）
4. 重启终端/PowerShell

### 步骤 2：安装并使用 Node.js 20

打开新的 PowerShell 或 CMD 窗口，运行：

```cmd
# 安装 Node.js 20.11.0 LTS
nvm install 20.11.0

# 切换到 Node.js 20
nvm use 20.11.0

# 验证版本
node --version
```

应该显示：`v20.11.0`

### 步骤 3：重新安装依赖

```cmd
cd D:\wallet51.2
npm install
```

### 步骤 4：启动服务器

```cmd
npm run dev
```

或使用批处理文件：

```cmd
start-all-servers.bat
```

## 🎯 为什么必须切换到 Node.js 20？

1. **Vite 5.4.21 官方支持**：Node.js 20.19+ 或 22.12+
2. **您使用的是 22.21.0**：虽然版本号看起来满足，但实际存在兼容性问题
3. **Node.js 20 LTS 更稳定**：长期支持版本，兼容性最好
4. **无已知兼容性问题**：大量项目都在使用 Node.js 20

## 📋 验证切换成功

切换后，运行：

```cmd
node --version        # 应该显示 v20.x
npm run dev:frontend  # 应该正常启动，无错误
```

成功启动后，您应该看到：
```
VITE v5.4.21  ready in xxx ms
➜  Local:   https://localhost:5173/
```

## 🔄 如果无法使用 nvm

### 方法 A：直接下载 Node.js 20

1. 访问：https://nodejs.org/
2. 下载 **Node.js 20.x LTS** 版本（Windows Installer）
3. 运行安装程序
4. 重启终端
5. 验证：`node --version`
6. 重新安装依赖：`npm install`
7. 启动服务器：`npm run dev`

### 方法 B：使用 Docker（高级）

如果需要在多个 Node.js 版本间切换，可以使用 Docker。

## ⚠️ 重要提示

- **不要同时使用多个 Node.js 版本**：卸载 Node.js 22 或使用 nvm 管理版本
- **切换后必须重新安装依赖**：`npm install`
- **清除缓存**（如果仍有问题）：
  ```cmd
  rmdir /s /q node_modules
  del package-lock.json
  npm install
  ```

## 🚀 快速检查清单

- [ ] 安装 nvm-windows
- [ ] 安装 Node.js 20.11.0
- [ ] 切换到 Node.js 20：`nvm use 20.11.0`
- [ ] 验证版本：`node --version`
- [ ] 重新安装依赖：`npm install`
- [ ] 启动服务器：`npm run dev`
- [ ] 访问：https://localhost:5173

## 📞 如果仍有问题

切换后如果仍有问题，请提供：
1. Node.js 版本：`node --version`
2. npm 版本：`npm --version`
3. 完整的错误信息

