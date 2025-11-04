@echo off
REM 安装 mkcert 并生成系统自动信任的证书

echo 🔐 设置 mkcert 用于自动信任的SSL证书
echo.

REM 检查是否安装了 Chocolatey
where choco >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ❌ 未找到 Chocolatey
    echo.
    echo 请先安装 Chocolatey：
    echo 访问：https://chocolatey.org/install
    echo.
    echo 或者手动安装 mkcert：
    echo 1. 访问：https://github.com/FiloSottile/mkcert/releases
    echo 2. 下载 mkcert-v*-windows-amd64.exe
    echo 3. 重命名为 mkcert.exe 并放到 PATH 中
    echo.
    pause
    exit /b 1
)

echo 正在安装 mkcert...
choco install mkcert -y

echo.
echo 正在安装本地 CA 到系统信任存储...
mkcert -install

echo.
echo ✅ mkcert 已安装并配置完成
echo.
echo 现在生成证书...
echo.

REM 进入证书目录
if not exist certs mkdir certs
cd certs

REM 生成证书（会被系统自动信任）
mkcert localhost 127.0.0.1 ::1

echo.
echo ✅ 证书已生成并自动信任！
echo.
echo 生成的文件：
echo   - localhost+2.pem (证书)
echo   - localhost+2-key.pem (私钥)
echo.
echo ⚠️  注意：需要更新服务器配置使用新证书：
echo   - src/server.js: 使用 localhost+2-key.pem 和 localhost+2.pem
echo   - proxy-server.js: 使用 localhost+2-key.pem 和 localhost+2.pem
echo   - vite.config.ts: 使用 localhost+2-key.pem 和 localhost+2.pem
echo.
pause



