# Node.js 22 兼容性问题快速修复指南

## 🔴 当前问题

Node.js 22.21.0 与 Vite 5.4.21 存在兼容性问题：
```
TypeError: server.shouldUpgradeCallback is not a function
```

## ✅ 最佳解决方案：切换到 Node.js 20 LTS

### 方法 1：使用 nvm-windows（推荐）

1. **安装 nvm-windows**：
   - 下载：https://github.com/coreybutler/nvm-windows/releases
   - 运行 `nvm-setup.exe`

2. **安装并使用 Node.js 20**：
   ```cmd
   nvm install 20.11.0
   nvm use 20.11.0
   ```

3. **验证并重启**：
   ```cmd
   node --version
   ```
   应该显示：`v20.11.0`

4. **重新安装依赖**：
   ```cmd
   npm install
   ```

5. **启动服务器**：
   ```cmd
   npm run dev
   ```

### 方法 2：直接下载 Node.js 20

1. 访问：https://nodejs.org/
2. 下载 **Node.js 20.x LTS** 版本
3. 安装后重启终端
4. 运行 `node --version` 确认是 v20.x
5. 运行 `npm install` 重新安装依赖
6. 运行 `npm run dev` 启动服务器

## 🔧 临时方案（如果无法切换 Node.js）

如果暂时无法切换 Node.js 版本，可以尝试以下方法：

### 尝试 1：使用不同的环境变量

我已经更新了 `package.json`，使用 `--no-experimental-global-fetch`。

如果这不起作用，可以手动在 PowerShell 中设置：

```powershell
$env:NODE_OPTIONS="--no-experimental-global-fetch"
npm run dev:frontend
```

### 尝试 2：使用 HTTP 临时替代（不推荐）

如果急需运行，可以临时禁用 HTTPS（仅用于测试）：

修改 `vite.config.ts`，临时注释掉 HTTPS 配置（不推荐用于生产环境）。

## 📊 兼容性对比

| Node.js 版本 | Vite 5.4.21 | 状态 |
|-------------|-------------|------|
| Node.js 20.x | ✅ 完全兼容 | 推荐 |
| Node.js 22.12+ | ⚠️ 部分兼容 | 可能有问题 |
| Node.js 22.21.0 | ❌ 有兼容性问题 | 当前问题 |

## 🎯 推荐操作步骤

1. **立即操作**：切换到 Node.js 20 LTS（最可靠）
2. **如果切换成功**：运行 `npm run dev` 应该可以正常工作
3. **如果仍有问题**：检查 `node_modules`，可能需要删除后重新安装

## 💡 为什么推荐 Node.js 20？

- ✅ **LTS 版本**：长期支持，更稳定
- ✅ **完全兼容**：与所有工具链兼容
- ✅ **生产就绪**：适合开发和部署
- ✅ **社区支持**：问题更容易解决

## 🚀 切换后的验证

切换 Node.js 版本后，运行：

```cmd
node --version        # 应该显示 v20.x
npm run dev:frontend  # 应该正常启动，无错误
```

如果看到：
```
VITE v5.4.21  ready in xxx ms
➜  Local:   https://localhost:5173/
```

说明修复成功！✅


