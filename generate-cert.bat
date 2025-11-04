@echo off
REM 生成自签名SSL证书用于HTTPS (Windows版本)

set CERT_DIR=certs
set DOMAIN=localhost

REM 创建证书目录
if not exist %CERT_DIR% mkdir %CERT_DIR%

REM 检查是否安装了OpenSSL
where openssl >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo 未找到OpenSSL，请先安装OpenSSL
    echo 可以从以下地址下载: https://slproweb.com/products/Win32OpenSSL.html
    pause
    exit /b 1
)

REM 创建配置文件（先创建，避免OpenSSL找不到配置）
echo [req] > %CERT_DIR%\cert.conf
echo distinguished_name = req_distinguished_name >> %CERT_DIR%\cert.conf
echo req_extensions = v3_req >> %CERT_DIR%\cert.conf
echo. >> %CERT_DIR%\cert.conf
echo [req_distinguished_name] >> %CERT_DIR%\cert.conf
echo. >> %CERT_DIR%\cert.conf
echo [v3_req] >> %CERT_DIR%\cert.conf
echo subjectAltName = @alt_names >> %CERT_DIR%\cert.conf
echo. >> %CERT_DIR%\cert.conf
echo [alt_names] >> %CERT_DIR%\cert.conf
echo DNS.1 = localhost >> %CERT_DIR%\cert.conf
echo DNS.2 = *.localhost >> %CERT_DIR%\cert.conf
echo IP.1 = 127.0.0.1 >> %CERT_DIR%\cert.conf
echo IP.2 = ::1 >> %CERT_DIR%\cert.conf

REM 生成私钥
echo 正在生成私钥...
openssl genrsa -out %CERT_DIR%\server.key 2048
if %ERRORLEVEL% NEQ 0 (
    echo 错误：生成私钥失败
    pause
    exit /b 1
)

REM 生成自签名证书（直接生成，包含扩展名）
REM 临时清除OPENSSL_CONF环境变量，避免使用系统默认配置
set OLD_OPENSSL_CONF=%OPENSSL_CONF%
set OPENSSL_CONF=

echo 正在生成自签名证书...
openssl req -x509 -new -nodes -key %CERT_DIR%\server.key -sha256 -days 3650 -out %CERT_DIR%\server.crt -config %CERT_DIR%\cert.conf -extensions v3_req -subj "/C=US/ST=State/L=City/O=Aegis/CN=%DOMAIN%"
set CERT_ERROR=%ERRORLEVEL%

REM 恢复环境变量
set OPENSSL_CONF=%OLD_OPENSSL_CONF%

if %CERT_ERROR% NEQ 0 (
    echo 错误：生成证书失败
    echo 提示：如果仍然失败，请检查OpenSSL是否正确安装
    pause
    exit /b 1
)

REM 显示证书信息
echo.
echo 证书信息：
openssl x509 -in %CERT_DIR%\server.crt -text -noout | findstr /C:"Subject:" /C:"Issuer:" /C:"Not After"
echo.

REM 清理临时文件
if exist %CERT_DIR%\cert.conf del %CERT_DIR%\cert.conf

echo   SSL证书已生成:
echo    - 私钥: %CERT_DIR%\server.key
echo    - 证书: %CERT_DIR%\server.crt
echo.
echo   这是自签名证书，浏览器会显示安全警告。
echo    在生产环境中应使用由CA签发的证书。
echo.
pause

