@echo off
REM 将自签名证书安装到 Windows 系统信任存储（自动信任）

set CERT_DIR=certs
set CERT_FILE=%CERT_DIR%\server.crt

REM 检查证书文件是否存在
if not exist %CERT_FILE% (
    echo ❌ 错误：证书文件不存在！
    echo 请先运行 generate-cert.bat 生成证书
    pause
    exit /b 1
)

echo 🔐 正在将证书安装到 Windows 系统信任存储...
echo.
echo 这将使所有浏览器和应用自动信任此证书
echo.

REM 使用 certutil 将证书添加到"受信任的根证书颁发机构"
certutil -addstore -f "Root" %CERT_FILE%

if %ERRORLEVEL% EQU 0 (
    echo.
    echo ✅ 证书已成功安装到系统信任存储！
    echo 现在所有浏览器和应用都会自动信任此证书
    echo 无需在每个浏览器中手动信任
    echo.
    echo ⚠️  注意：这需要管理员权限
    echo 如果安装失败，请右键点击此脚本，选择"以管理员身份运行"
) else (
    echo.
    echo ❌ 证书安装失败
    echo 请右键点击此脚本，选择"以管理员身份运行"
    echo.
)

pause



