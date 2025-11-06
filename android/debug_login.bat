@echo off
chcp 65001 >nul
echo ========================================
echo 登录错误诊断工具
echo ========================================
echo.

REM 检查 ADB 是否可用
adb version >nul 2>&1
if errorlevel 1 (
    echo [错误] 未找到 ADB，请确保 Android SDK Platform Tools 已安装并添加到 PATH
    pause
    exit /b 1
)

REM 检查设备连接
echo [1/4] 检查设备连接...
adb devices | findstr "device$" >nul
if errorlevel 1 (
    echo [错误] 未检测到已连接的 Android 设备
    pause
    exit /b 1
)
echo [✓] 设备已连接

REM 应用包名
set PACKAGE_NAME=aegisW.app
set FILE_PATH=files/data/users.json

echo.
echo [2/4] 检查 users.json 文件...
adb shell run-as %PACKAGE_NAME% test -f %FILE_PATH% >nul 2>&1
if errorlevel 1 (
    echo [警告] 文件不存在: %FILE_PATH%
    echo.
    echo 可能的原因：
    echo   1. 用户还没有注册
    echo   2. 文件路径错误
    echo.
    echo 建议：先注册新用户
) else (
    echo [✓] 文件存在
    echo.
    echo [3/4] 显示文件内容...
    echo.
    echo ========================================
    echo users.json 文件内容:
    echo ========================================
    adb shell run-as %PACKAGE_NAME% cat %FILE_PATH%
    echo.
    echo ========================================
    echo.
    echo [4/4] 用户列表:
    adb shell run-as %PACKAGE_NAME% cat %FILE_PATH% | findstr /C:"\"" /C:"password"
)

echo.
echo ========================================
echo 诊断完成
echo ========================================
echo.
echo 如果文件不存在，请：
echo   1. 在应用中先注册新用户
echo   2. 使用注册时的用户名和密码登录
echo.
echo 如果文件存在但登录失败，请：
echo   1. 检查用户名和密码是否正确
echo   2. 查看应用控制台日志（Chrome DevTools）
echo.
pause

