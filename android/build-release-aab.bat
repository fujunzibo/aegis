@echo off
echo ========================================
echo 生成 Android Release AAB (App Bundle)
echo ========================================
echo.
echo 注意: AAB 用于 Google Play 商店发布
echo.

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
echo [3/4] 构建 Release AAB...
call gradlew bundleRelease
if errorlevel 1 (
    echo 错误: Release AAB 构建失败
    pause
    exit /b 1
)

echo.
echo [4/4] 检查签名配置...
if not exist "app\signing.properties" (
    echo 警告: 未找到 signing.properties 文件
    echo Release AAB 可能未签名
)

if not exist "app\release.jks" (
    echo 警告: 未找到 release.jks 密钥库文件
    echo Release AAB 可能未签名
)

echo.
echo ========================================
echo ✅ Release AAB 构建成功！
echo ========================================
echo.
echo AAB 位置:
echo   app\build\outputs\bundle\release\app-release.aab
echo.
echo 注意: AAB 文件需要上传到 Google Play Console
echo 不能直接安装到设备（需要转换为 APK）
echo.

pause





