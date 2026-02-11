@echo off
chcp 65001 >nul
echo ========================================
echo 生成浏览器插件 (Wallet51 Extension)
echo ========================================
echo.

cd /d %~dp0

set ZIP_NAME=wallet51-extension-0.1.0.zip
if exist "%ZIP_NAME%" del "%ZIP_NAME%"

echo [1/2] 打包 extension 目录...
powershell -NoProfile -Command "Compress-Archive -Path 'extension\*' -DestinationPath '%ZIP_NAME%' -Force"
if errorlevel 1 (
    echo ❌ 打包失败
    pause
    exit /b 1
)

echo ✅ 已生成: %ZIP_NAME%
echo.
echo ========================================
echo 使用方式
echo ========================================
echo 1. 在 Chrome 打开: chrome://extensions/
echo 2. 开启「开发者模式」
echo 3. 方式 A - 加载已解压: 点击「加载已解压的扩展程序」→ 选择本项目的 extension 文件夹
echo 3. 方式 B - 安装 zip: 将 %ZIP_NAME% 解压到某文件夹后，用「加载已解压的扩展程序」选择该文件夹
echo.
echo 使用前请先运行主应用 (npm run build ^& npm run preview 或 dev)，扩展会内嵌主应用页面。
echo.
pause
