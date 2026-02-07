#!/bin/bash

echo "========================================"
echo "生成 iOS Release 版本"
echo "========================================"
echo ""

# 进入 iOS 目录
cd "$(dirname "$0")"

# 检查 Xcode 是否安装
if ! command -v xcodebuild &> /dev/null; then
    echo "错误: 未找到 xcodebuild 命令"
    echo "请确保已安装 Xcode 和命令行工具"
    echo ""
    echo "安装命令:"
    echo "  xcode-select --install"
    exit 1
fi

echo "[1/4] 同步 Capacitor..."
cd ..
npx cap sync ios
if [ $? -ne 0 ]; then
    echo "错误: Capacitor 同步失败"
    exit 1
fi

echo ""
echo "[2/4] 检查 iOS 项目..."
cd ios
if [ ! -d "App/App.xcodeproj" ]; then
    echo "错误: 未找到 iOS 项目文件"
    exit 1
fi

echo ""
echo "[3/4] 清理之前的构建..."
xcodebuild clean -project App/App.xcodeproj -scheme App -configuration Release
if [ $? -ne 0 ]; then
    echo "警告: 清理失败，继续构建..."
fi

echo ""
echo "[4/4] 构建 Release 版本..."
xcodebuild archive \
    -project App/App.xcodeproj \
    -scheme App \
    -configuration Release \
    -archivePath build/App.xcarchive \
    -allowProvisioningUpdates

if [ $? -ne 0 ]; then
    echo "错误: iOS Release 构建失败"
    echo ""
    echo "可能的原因:"
    echo "  1. 未配置签名证书和配置文件"
    echo "  2. 未在 Xcode 中设置 Team"
    echo "  3. 需要手动在 Xcode 中构建"
    echo ""
    echo "建议: 使用 Xcode 打开项目手动构建:"
    echo "  open App/App.xcworkspace"
    exit 1
fi

echo ""
echo "========================================"
echo "✅ iOS Release 构建成功！"
echo "========================================"
echo ""
echo Archive 位置:"
echo "  ios/build/App.xcarchive"
echo ""
echo "下一步:"
echo "  1. 使用 Xcode 打开项目:"
echo "     open App/App.xcworkspace"
echo "  2. 选择 Product > Archive"
echo "  3. 在 Organizer 中导出 IPA"
echo ""





