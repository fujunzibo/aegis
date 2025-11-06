@echo off
chcp 65001 >nul
echo ========================================
echo 查看 Android 中的 users.json 文件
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
    echo 请确保：
    echo   1. USB 调试已启用
    echo   2. 已授权计算机进行 USB 调试
    echo   3. 设备已通过 USB 连接
    pause
    exit /b 1
)
echo [✓] 设备已连接

REM 应用包名
set PACKAGE_NAME=aegisW.app
set FILE_PATH=files/users.json

echo.
echo [2/4] 检查应用是否已安装...
adb shell pm list packages | findstr "%PACKAGE_NAME%" >nul
if errorlevel 1 (
    echo [错误] 未找到应用 %PACKAGE_NAME%
    pause
    exit /b 1
)
echo [✓] 应用已安装

echo.
echo [3/4] 尝试读取文件...
echo.

REM 方法1: 直接使用 run-as 查看（适用于调试版本）
echo --- 方法1: 直接查看文件内容 ---
adb shell run-as %PACKAGE_NAME% cat %FILE_PATH% 2>nul
if errorlevel 1 (
    echo [警告] run-as 方法失败，可能是 Release 版本或权限不足
    echo.
    echo --- 方法2: 复制到 SD 卡后查看 ---
    
    REM 方法2: 复制到可访问位置
    adb shell run-as %PACKAGE_NAME% cp %FILE_PATH% /sdcard/users.json 2>nul
    if errorlevel 1 (
        echo [错误] 无法复制文件，可能需要 root 权限
        echo.
        echo 请尝试使用 root 权限：
        echo   adb root
        echo   adb shell cat /data/data/%PACKAGE_NAME%/%FILE_PATH%
        pause
        exit /b 1
    )
    
    echo [✓] 文件已复制到 /sdcard/users.json
    echo.
    echo --- 文件内容 ---
    adb shell cat /sdcard/users.json
    echo.
    echo --- 清理临时文件 ---
    adb shell rm /sdcard/users.json
    echo [✓] 已清理临时文件
) else (
    echo.
    echo [✓] 文件读取成功
)

echo.
echo [4/4] 获取文件信息...
echo.
echo --- 文件详细信息 ---
adb shell run-as %PACKAGE_NAME% ls -lh %FILE_PATH% 2>nul
if errorlevel 1 (
    echo [提示] 无法获取详细信息，但文件内容已显示 above
)

echo.
echo ========================================
echo 完成！
echo ========================================
pause

