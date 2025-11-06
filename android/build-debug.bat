@echo off
chcp 65001 >nul
echo ========================================
echo 编译并安装 Debug 版本 APK
echo ========================================
echo.

REM 检查是否在正确的目录
if not exist "app\build.gradle" (
    echo [错误] 请在 android 目录下运行此脚本
    echo 当前目录: %CD%
    pause
    exit /b 1
)

echo [1/4] 清理之前的构建...
call gradlew.bat clean
if errorlevel 1 (
    echo [错误] 清理失败
    pause
    exit /b 1
)
echo [✓] 清理完成

echo.
echo [2/4] 编译 Debug 版本 APK...
call gradlew.bat assembleDebug
if errorlevel 1 (
    echo [错误] 编译失败
    pause
    exit /b 1
)
echo [✓] 编译完成

echo.
echo [3/4] 检查 APK 文件...
set APK_PATH=app\build\outputs\apk\debug\app-debug.apk
if not exist "%APK_PATH%" (
    echo [错误] APK 文件不存在: %APK_PATH%
    pause
    exit /b 1
)
echo [✓] APK 文件已生成: %APK_PATH%

echo.
echo [4/4] 安装到设备...
adb devices | findstr "device$" >nul
if errorlevel 1 (
    echo [警告] 未检测到设备，跳过安装
    echo 请手动安装: adb install -r %APK_PATH%
) else (
    adb install -r %APK_PATH%
    if errorlevel 1 (
        echo [错误] 安装失败
        pause
        exit /b 1
    )
    echo [✓] 安装成功
)

echo.
echo ========================================
echo 完成！
echo ========================================
echo.
echo APK 位置: %CD%\%APK_PATH%
echo.
echo 现在可以使用以下命令查看 users.json:
echo   adb shell run-as aegisW.app cat files/users.json
echo.
pause

