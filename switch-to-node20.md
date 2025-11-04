# 切换到 Node.js 20 LTS（推荐解决方案）

## 问题

Node.js 22.21.0 与 Vite 5.4.x 存在兼容性问题，导致 `shouldUpgradeCallback` 错误。

## 解决方案：使用 Node.js 20 LTS

Node.js 20 LTS 是最稳定的版本，与 Vite 完全兼容。

### Windows 使用 nvm-windows

1. **安装 nvm-windows**（如果还没有）：
   - 下载：https://github.com/coreybutler/nvm-windows/releases
   - 安装 `nvm-setup.exe`

2. **安装 Node.js 20 LTS**：
   ```cmd
   nvm install 20.11.0
   nvm use 20.11.0
   ```

3. **验证版本**：
   ```cmd
   node --version
   ```
   应该显示：`v20.11.0` 或类似

4. **重新安装依赖**：
   ```cmd
   npm install
   ```

5. **启动服务器**：
   ```cmd
   npm run dev
   ```

### 手动安装 Node.js 20

如果没有 nvm，可以从官网下载：

1. 访问：https://nodejs.org/
2. 下载 Node.js 20.x LTS 版本
3. 安装并重启终端
4. 验证：`node --version`
5. 重新安装依赖：`npm install`
6. 启动服务器：`npm run dev`

## 为什么选择 Node.js 20？

- ✅ **LTS 版本**：长期支持，更稳定
- ✅ **完全兼容**：与 Vite 5.x 完全兼容
- ✅ **生产就绪**：适合开发和部署
- ✅ **广泛支持**：大多数工具和库都支持

## 临时方案（如果无法切换 Node.js）

如果暂时无法切换 Node.js 版本，可以尝试：

1. **等待 Vite 更新**：Vite 团队正在修复 Node.js 22 的兼容性问题
2. **使用 Docker**：在容器中使用 Node.js 20
3. **使用 WSL**：在 Windows Subsystem for Linux 中使用 Node.js 20


