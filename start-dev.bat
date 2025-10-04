@echo off
echo 🚀 启动多链钱包开发环境...
echo.

echo 📡 启动代理服务器...
start "代理服务器" cmd /k "node simple-proxy-server.js"

echo ⏳ 等待代理服务器启动...
timeout /t 3 /nobreak >nul

echo 🌐 启动前端开发服务器...
start "前端服务器" cmd /k "npm run dev:frontend"

echo ⚙️ 启动后端服务器...
start "后端服务器" cmd /k "npm run dev:backend"

echo.
echo ✅ 所有服务已启动！
echo 📱 前端: http://localhost:5173
echo 🔧 后端: http://localhost:3000
echo 📡 代理: http://localhost:3001
echo.
echo 按任意键关闭所有服务...
pause >nul

echo 🛑 正在关闭所有服务...
taskkill /f /im node.exe 2>nul
taskkill /f /im cmd.exe 2>nul
echo ✅ 所有服务已关闭
