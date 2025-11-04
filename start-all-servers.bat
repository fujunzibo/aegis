@echo off
REM 启动所有开发服务器

echo 🚀 正在启动所有开发服务器...
echo.

REM 检查证书是否存在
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

REM 启动所有服务器
echo 启动服务器中...
start "Vite Dev Server" cmd /k "npm run dev:frontend"
timeout /t 2 /nobreak >nul

start "Backend Server" cmd /k "npm run dev:backend"
timeout /t 2 /nobreak >nul

start "Proxy Server" cmd /k "npm run dev:proxy"
timeout /t 2 /nobreak >nul

echo.
echo ✅ 所有服务器已启动！
echo.
echo 📋 访问地址：
echo   - 前端应用: https://localhost:5173
echo   - 主服务器: https://localhost:3003
echo   - 代理服务器: https://localhost:3001
echo.
echo 每个服务器都在独立的窗口中运行
echo 关闭窗口即可停止对应的服务器
echo.
pause


