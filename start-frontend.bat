@echo off
REM 启动前端开发服务器

echo 🚀 启动前端开发服务器...
echo.

REM 检查证书
if not exist certs\server.key (
    echo ❌ SSL证书不存在！
    echo 请先运行 generate-cert.bat 生成证书
    pause
    exit /b 1
)

if not exist certs\server.crt (
    echo ❌ SSL证书不存在！
    echo 请先运行 generate-cert.bat 生成证书
    pause
    exit /b 1
)

echo ✅ 证书检查通过
echo.

REM 检查 Node.js 版本
echo 🔍 检查 Node.js 版本...
node --version
echo.

REM 尝试启动服务器
echo 📡 启动 Vite 开发服务器...
echo    访问地址: https://localhost:5173
echo.
echo ⚠️  如果遇到 shouldUpgradeCallback 错误，请切换到 Node.js 20 LTS
echo.

REM 设置环境变量并启动
set NODE_OPTIONS=--no-experimental-global-fetch
npm run dev:frontend

pause

