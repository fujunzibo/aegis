# 多链钱包启动指南

## 🚀 快速启动

### 方法1：使用批处理文件（推荐）
```bash
# 双击运行或在命令行执行
start-dev.bat
```

### 方法2：使用PowerShell脚本
```powershell
# 在PowerShell中执行
.\start-dev.ps1
```

### 方法3：使用Node.js脚本
```bash
# 使用npm脚本
npm start

# 或直接运行
node start-dev.js
```

### 方法4：使用concurrently（原方法）
```bash
npm run dev
```

## 📋 启动的服务

启动后会自动运行以下服务：

1. **代理服务器** (端口3001)
   - 处理CORS问题
   - 代理World Chain RPC
   - 代理价格API

2. **前端开发服务器** (端口5173)
   - React应用
   - 热重载支持

3. **后端服务器** (端口3000)
   - API服务
   - 数据处理

## 🔧 手动启动

如果自动启动有问题，可以手动启动：

### 1. 启动代理服务器
```bash
node proxy-server.js
```

### 2. 启动前端（新终端）
```bash
npm run dev:frontend
```

### 3. 启动后端（新终端）
```bash
npm run dev:backend
```

## 🌐 访问地址

- **前端应用**: http://localhost:5173
- **后端API**: http://localhost:3000
- **代理服务器**: http://localhost:3001

## ⚠️ 注意事项

1. **代理服务器必须先启动**：World Chain RPC需要代理服务器
2. **端口占用**：确保3000、3001、5173端口未被占用
3. **网络连接**：需要网络连接获取价格数据

## 🛑 停止服务

### 自动停止
- 按 `Ctrl+C` 停止所有服务

### 手动停止
```bash
# 停止所有Node.js进程
taskkill /f /im node.exe

# 或使用PowerShell
Get-Process node | Stop-Process -Force
```

## 🔍 故障排除

### 代理服务器连接失败
```bash
# 检查代理服务器是否运行
netstat -an | findstr :3001

# 重启代理服务器
node proxy-server.js
```

### 端口被占用
```bash
# 查看端口占用
netstat -ano | findstr :3001

# 杀死占用进程
taskkill /f /pid <进程ID>
```

### 前端无法连接代理
- 确保代理服务器在3001端口运行
- 检查防火墙设置
- 确认没有其他服务占用端口

## 📝 开发建议

1. **开发时**：使用 `start-dev.bat` 或 `npm start`
2. **调试时**：可以单独启动服务进行调试
3. **部署时**：只需要前端和后端，不需要代理服务器

## 🆘 获取帮助

如果遇到问题：
1. 检查控制台错误信息
2. 确认所有依赖已安装：`npm install`
3. 重启所有服务
4. 检查网络连接
