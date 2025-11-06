@echo off
chcp 65001 >nul
echo ========================================
echo 查看 Android Release 版本中的 users.json 文件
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
echo [1/5] 检查设备连接...
adb devices | findstr "device$" >nul
if errorlevel 1 (
    echo [错误] 未检测到已连接的 Android 设备
    pause
    exit /b 1
)
echo [✓] 设备已连接

set PACKAGE_NAME=aegisW.app
set FILE_PATH=/data/data/%PACKAGE_NAME%/files/users.json

echo.
echo [2/5] 尝试方法1: 使用 root 权限...
echo.

REM 方法1: 尝试 root 权限
adb root >nul 2>&1
timeout /t 2 >nul
adb shell id | findstr "uid=0" >nul
if errorlevel 1 (
    echo [警告] 设备未 root 或无法获取 root 权限
    echo.
    echo [3/5] 尝试方法2: 通过应用备份功能...
    echo.
    
    REM 方法2: 使用备份功能（Android 4.0+）
    echo 正在创建应用备份...
    adb backup -f backup.ab %PACKAGE_NAME% >nul 2>&1
    if exist backup.ab (
        echo [✓] 备份已创建: backup.ab
        echo [提示] 需要使用第三方工具（如 Android Backup Extractor）提取文件
        echo 或者使用下面的方法3
        echo.
    ) else (
        echo [警告] 备份功能需要用户在设备上确认，可能无法自动完成
        echo.
    )
    
    echo [4/5] 尝试方法3: 通过应用内部功能导出...
    echo.
    echo [提示] Release 版本需要以下方法之一：
    echo   1. 设备已 root: 运行 "adb root" 后使用 "adb shell cat %FILE_PATH%"
    echo   2. 修改应用添加导出功能（见下面的说明）
    echo   3. 重新编译 Debug 版本: 使用 "gradlew assembleDebug"
    echo.
    
    echo [5/5] 尝试方法4: 检查是否有其他可访问路径...
    adb shell ls -la /sdcard/Android/data/%PACKAGE_NAME%/files/ 2>nul
    if errorlevel 1 (
        echo [提示] 未找到外部存储路径
    )
    
    echo.
    echo ========================================
    echo 推荐解决方案：
    echo ========================================
    echo.
    echo 方案A: 使用 root 权限（如果设备已 root）
    echo   adb root
    echo   adb shell cat %FILE_PATH%
    echo.
    echo 方案B: 重新编译 Debug 版本
    echo   cd android
    echo   gradlew assembleDebug
    echo   然后安装调试版本 APK
    echo.
    echo 方案C: 在应用中添加导出功能（需要修改代码）
    echo   见: android/ADD_EXPORT_FEATURE.md
    echo.
    pause
    exit /b 1
) else (
    echo [✓] 已获取 root 权限
    echo.
    echo [3/5] 检查文件是否存在...
    adb shell test -f %FILE_PATH% && echo [✓] 文件存在 || echo [✗] 文件不存在
    echo.
    echo [4/5] 显示文件内容...
    echo.
    echo ========================================
    echo 文件内容:
    echo ========================================
    adb shell cat %FILE_PATH%
    echo.
    echo ========================================
    echo.
    echo [5/5] 文件详细信息...
    adb shell ls -lh %FILE_PATH%
    echo.
    echo ========================================
    echo 完成！
    echo ========================================
    echo.
    echo 是否拉取文件到本地？(Y/N)
    set /p PULL_CHOICE=
    if /i "%PULL_CHOICE%"=="Y" (
        adb pull %FILE_PATH% users.json
        if exist users.json (
            echo [✓] 文件已保存到: users.json
        )
    )
)

pause

