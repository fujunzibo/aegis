#!/bin/bash

echo "========================================"
echo "生成 Android APK 文件"
echo "========================================"
echo ""

# 获取脚本所在目录
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

echo "[步骤 1/4] 构建前端项目..."
npm run build
if [ $? -ne 0 ]; then
    echo "❌ 错误: 前端构建失败"
    exit 1
fi
echo "✅ 前端构建成功"
echo ""

echo "[步骤 2/4] 同步 Capacitor 项目..."
npx cap sync android
if [ $? -ne 0 ]; then
    echo "❌ 错误: Capacitor 同步失败"
    exit 1
fi
echo "✅ Capacitor 同步成功"
echo ""

echo "[步骤 3/4] 清理之前的构建..."
cd android
./gradlew clean
if [ $? -ne 0 ]; then
    echo "⚠️  警告: 清理失败，继续构建..."
fi
echo ""

echo "[步骤 4/4] 构建 Release APK..."
./gradlew assembleRelease
if [ $? -ne 0 ]; then
    echo "❌ 错误: Release APK 构建失败"
    cd ..
    exit 1
fi
cd ..

echo ""
echo "========================================"
echo "✅ APK 构建成功！"
echo "========================================"
echo ""
echo "📦 APK 文件位置:"
echo "   android/app/build/outputs/apk/release/app-release.apk"
echo ""
echo "📱 安装到设备:"
echo "   adb install -r android/app/build/outputs/apk/release/app-release.apk"
echo ""
echo "📋 查看 APK 信息:"
echo "   aapt dump badging android/app/build/outputs/apk/release/app-release.apk | grep -E 'package|versionCode|versionName'"
echo ""



