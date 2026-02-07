@echo off
chcp 65001 >nul
echo ========================================
echo 生成 Android APK 文件
echo ========================================
echo.

cd /d %~dp0

echo [步骤 1/4] 构建前端项目...
call npm run build
if errorlevel 1 (
    echo ❌ 错误: 前端构建失败
    pause
    exit /b 1
)
echo ✅ 前端构建成功
echo.

echo [步骤 2/4] 同步 Capacitor 项目...
call npx cap sync android
if errorlevel 1 (
    echo ❌ 错误: Capacitor 同步失败
    pause
    exit /b 1
)
echo ✅ Capacitor 同步成功
echo.

echo [步骤 3/4] 清理之前的构建...
cd android
call gradlew clean
if errorlevel 1 (
    echo ⚠️  警告: 清理失败，继续构建...
)
echo.

echo [步骤 4/4] 构建 Release APK...
call gradlew assembleRelease
if errorlevel 1 (
    echo ❌ 错误: Release APK 构建失败
    cd ..
    pause
    exit /b 1
)
cd ..

echo.
echo ========================================
echo ✅ APK 构建成功！
echo ========================================
echo.
echo 📦 APK 文件位置:
echo    android\app\build\outputs\apk\release\app-release.apk
echo.
echo 📱 安装到设备:
echo    adb install -r android\app\build\outputs\apk\release\app-release.apk
echo.
echo 📋 查看 APK 信息:
echo    aapt dump badging android\app\build\outputs\apk\release\app-release.apk ^| findstr "package versionCode versionName"
echo.

pause



