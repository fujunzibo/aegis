@echo off
echo ========================================
echo 生成 Android Release APK
echo ========================================

cd /d %~dp0

echo.
echo [1/4] 同步 Capacitor...
call npx cap sync android
if errorlevel 1 (
    echo 错误: Capacitor 同步失败
    pause
    exit /b 1
)

echo.
echo [2/4] 清理之前的构建...
call gradlew clean
if errorlevel 1 (
    echo 警告: 清理失败，继续构建...
)

echo.
echo [3/4] 构建 Release APK...
call gradlew assembleRelease
if errorlevel 1 (
    echo 错误: Release APK 构建失败
    pause
    exit /b 1
)

echo.
echo [4/4] 检查签名配置...
if not exist "app\signing.properties" (
    echo 警告: 未找到 signing.properties 文件
    echo Release APK 可能未签名
)

if not exist "app\release.jks" (
    echo 警告: 未找到 release.jks 密钥库文件
    echo Release APK 可能未签名
)

echo.
echo ========================================
echo ✅ Release APK 构建成功！
echo ========================================
echo.
echo APK 位置:
echo   app\build\outputs\apk\release\app-release.apk
echo.
echo 安装命令:
echo   adb install -r app\build\outputs\apk\release\app-release.apk
echo.
echo 查看 APK 信息:
echo   aapt dump badging app\build\outputs\apk\release\app-release.apk ^| findstr "package\|versionCode\|versionName"
echo.

pause





