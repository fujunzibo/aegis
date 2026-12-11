@echo off
chcp 65001 >nul
echo ========================================
echo 生成「安装即用」浏览器插件（像 APK）
echo ========================================
echo.
echo 主应用 + 本地后端逻辑均打包进扩展，数据存于本机（chrome.storage）。
echo 客户安装后点击扩展即可使用，无需本机运行 npm、无需中心化服务器。
echo.

cd /d %~dp0

echo [1/4] 构建前端...
call npm run build
if errorlevel 1 (
  echo ❌ 前端构建失败
  pause
  exit /b 1
)

echo.
echo [2/4] 复制 dist 到 extension\app ...
if not exist "extension\app" mkdir "extension\app"
xcopy /E /Y /Q "dist\*" "extension\app\"
copy /Y "src\server\aegisBookCore.js" "extension\aegisBook.js" >nul
call npx esbuild scripts/order-verify-entry.js --bundle --format=esm --platform=browser --outfile=extension/orderVerify.js
if errorlevel 1 (
  echo ❌ 订单签名模块打包失败
  pause
  exit /b 1
)
if errorlevel 1 (
  echo ❌ 复制失败
  pause
  exit /b 1
)

echo.
echo [3/4] 打包 extension 为 zip ...
set ZIP_NAME=wallet-extension-with-app-0.1.0.zip
if exist "%ZIP_NAME%" del "%ZIP_NAME%"
powershell -NoProfile -Command "Compress-Archive -Path 'extension\*' -DestinationPath '%ZIP_NAME%' -Force"
if errorlevel 1 (
  echo ❌ 打包失败
  pause
  exit /b 1
)

echo.
echo [4/4] 完成
echo ========================================
echo ✅ 已生成「安装即用」扩展: %ZIP_NAME%
echo ========================================
echo.
echo 客户操作：解压 zip → Chrome 打开 chrome://extensions/ → 开发者模式 → 加载已解压的扩展程序 → 选择解压后的文件夹。
echo 安装后点击扩展图标即可使用，和运行 APK 一样简单，无需本机跑主应用、无需部署服务器。
echo.
pause
