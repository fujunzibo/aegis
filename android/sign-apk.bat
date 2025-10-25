@echo off
echo 开始APK签名过程...

REM 设置变量
set KEYSTORE_PATH=app\release.jks
set KEY_ALIAS=aegis-key
set STORE_PASSWORD=aegis123456
set KEY_PASSWORD=aegis123456

REM 检查参数
if "%1"=="" (
    echo 使用方法: sign-apk.bat "path\to\your\unsigned.apk"
    exit /b 1
)

set APK_PATH=%1

REM 检查APK文件是否存在
if not exist "%APK_PATH%" (
    echo 错误：APK文件不存在: %APK_PATH%
    exit /b 1
)

REM 检查密钥库是否存在，如果不存在则创建
if not exist "%KEYSTORE_PATH%" (
    echo 密钥库不存在，正在创建新的密钥库...
    
    keytool -genkeypair -v -keystore "%KEYSTORE_PATH%" -alias "%KEY_ALIAS%" -keyalg RSA -keysize 2048 -validity 10000 -storepass "%STORE_PASSWORD%" -keypass "%KEY_PASSWORD%" -dname "CN=Aegis, OU=Development, O=Aegis, L=City, S=State, C=US"
    
    if errorlevel 1 (
        echo 创建密钥库失败
        exit /b 1
    )
    
    echo 密钥库创建成功
)

REM 使用jarsigner签名APK
echo 正在签名APK...
jarsigner -verbose -sigalg SHA1withRSA -digestalg SHA1 -keystore "%KEYSTORE_PATH%" -storepass "%STORE_PASSWORD%" -keypass "%KEY_PASSWORD%" "%APK_PATH%" "%KEY_ALIAS%"

if errorlevel 1 (
    echo APK签名失败
    exit /b 1
)

REM 验证签名
echo 验证APK签名...
jarsigner -verify -verbose -certs "%APK_PATH%"

if errorlevel 1 (
    echo APK签名验证失败
    exit /b 1
)

echo APK签名成功！
echo 签名后的APK文件: %APK_PATH%
echo 密钥库文件: %KEYSTORE_PATH%
echo 密钥别名: %KEY_ALIAS%
pause
