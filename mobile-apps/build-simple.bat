@echo off
echo ========================================
echo Wallet51 移动应用构建脚本
echo ========================================

echo 检查环境...

:: 检查Node.js
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo 错误: 未找到Node.js，请先安装Node.js
    pause
    exit /b 1
)

:: 检查Cordova
cordova --version >nul 2>&1
if %errorlevel% neq 0 (
    echo 错误: 未找到Cordova，请先安装: npm install -g cordova
    pause
    exit /b 1
)

echo 环境检查通过！

echo.
echo 选择构建选项:
echo 1. 构建Android应用 (需要Android SDK)
echo 2. 构建iOS应用 (需要Xcode, 仅限macOS)
echo 3. 准备Web应用文件
echo 4. 检查项目状态
echo 5. 退出

set /p choice=请输入选择 (1-5): 

if "%choice%"=="1" goto build_android
if "%choice%"=="2" goto build_ios
if "%choice%"=="3" goto prepare_web
if "%choice%"=="4" goto check_status
if "%choice%"=="5" goto end
goto invalid_choice

:build_android
echo.
echo 构建Android应用...
echo 注意: 需要先配置Android SDK环境变量
cordova build android
if %errorlevel% neq 0 (
    echo.
    echo 构建失败！请检查Android SDK配置
    echo 参考 BUILD_INSTRUCTIONS.md 文件
)
goto end

:build_ios
echo.
echo 构建iOS应用...
echo 注意: 仅在macOS系统上可用
cordova build ios
if %errorlevel% neq 0 (
    echo.
    echo 构建失败！请检查Xcode配置
    echo 参考 BUILD_INSTRUCTIONS.md 文件
)
goto end

:prepare_web
echo.
echo 准备Web应用文件...
echo 从主项目复制最新构建文件...

:: 检查主项目dist目录
if not exist "..\dist\index.html" (
    echo 错误: 未找到主项目的构建文件
    echo 请先运行: cd .. && npm run build
    pause
    exit /b 1
)

:: 复制文件
echo 复制Web应用文件...
xcopy "..\dist\*" "www\" /E /Y /Q
echo Web应用文件准备完成！
goto end

:check_status
echo.
echo 检查项目状态...
echo.
echo 平台状态:
if exist "platforms\android" (
    echo ✓ Android平台已添加
) else (
    echo ✗ Android平台未添加
)

if exist "platforms\ios" (
    echo ✓ iOS平台已添加
) else (
    echo ✗ iOS平台未添加
)

echo.
echo 插件状态:
cordova plugin list

echo.
echo Web应用文件:
if exist "www\index.html" (
    echo ✓ Web应用文件存在
) else (
    echo ✗ Web应用文件不存在
)

goto end

:invalid_choice
echo.
echo 无效选择，请重新运行脚本
goto end

:end
echo.
echo 操作完成！
pause
