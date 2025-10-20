# Wallet51 移动应用构建脚本 (PowerShell版本)

Write-Host "========================================" -ForegroundColor Green
Write-Host "Wallet51 移动应用构建脚本" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green

function Check-Environment {
    Write-Host "`n检查环境..." -ForegroundColor Yellow
    
    # 检查Node.js
    try {
        $nodeVersion = node --version
        Write-Host "✓ Node.js版本: $nodeVersion" -ForegroundColor Green
    }
    catch {
        Write-Host "✗ 错误: 未找到Node.js，请先安装Node.js" -ForegroundColor Red
        return $false
    }
    
    # 检查Cordova
    try {
        $cordovaVersion = cordova --version
        Write-Host "✓ Cordova版本: $cordovaVersion" -ForegroundColor Green
    }
    catch {
        Write-Host "✗ 错误: 未找到Cordova，请先安装: npm install -g cordova" -ForegroundColor Red
        return $false
    }
    
    return $true
}

function Build-Android {
    Write-Host "`n构建Android应用..." -ForegroundColor Yellow
    Write-Host "注意: 需要先配置Android SDK环境变量" -ForegroundColor Yellow
    
    try {
        cordova build android
        Write-Host "✓ Android构建完成！" -ForegroundColor Green
    }
    catch {
        Write-Host "✗ 构建失败！请检查Android SDK配置" -ForegroundColor Red
        Write-Host "参考 BUILD_INSTRUCTIONS.md 文件" -ForegroundColor Yellow
    }
}

function Build-iOS {
    Write-Host "`n构建iOS应用..." -ForegroundColor Yellow
    Write-Host "注意: 仅在macOS系统上可用" -ForegroundColor Yellow
    
    try {
        cordova build ios
        Write-Host "✓ iOS构建完成！" -ForegroundColor Green
    }
    catch {
        Write-Host "✗ 构建失败！请检查Xcode配置" -ForegroundColor Red
        Write-Host "参考 BUILD_INSTRUCTIONS.md 文件" -ForegroundColor Yellow
    }
}

function Prepare-WebApp {
    Write-Host "`n准备Web应用文件..." -ForegroundColor Yellow
    Write-Host "从主项目复制最新构建文件..." -ForegroundColor Yellow
    
    # 检查主项目dist目录
    if (-not (Test-Path "..\dist\index.html")) {
        Write-Host "✗ 错误: 未找到主项目的构建文件" -ForegroundColor Red
        Write-Host "请先运行: cd .. && npm run build" -ForegroundColor Yellow
        return
    }
    
    # 复制文件
    Write-Host "复制Web应用文件..." -ForegroundColor Yellow
    Copy-Item "..\dist\*" "www\" -Recurse -Force
    Write-Host "✓ Web应用文件准备完成！" -ForegroundColor Green
}

function Check-Status {
    Write-Host "`n检查项目状态..." -ForegroundColor Yellow
    
    Write-Host "`n平台状态:" -ForegroundColor Cyan
    if (Test-Path "platforms\android") {
        Write-Host "✓ Android平台已添加" -ForegroundColor Green
    } else {
        Write-Host "✗ Android平台未添加" -ForegroundColor Red
    }
    
    if (Test-Path "platforms\ios") {
        Write-Host "✓ iOS平台已添加" -ForegroundColor Green
    } else {
        Write-Host "✗ iOS平台未添加" -ForegroundColor Red
    }
    
    Write-Host "`n插件状态:" -ForegroundColor Cyan
    try {
        cordova plugin list
    }
    catch {
        Write-Host "无法获取插件列表" -ForegroundColor Yellow
    }
    
    Write-Host "`nWeb应用文件:" -ForegroundColor Cyan
    if (Test-Path "www\index.html") {
        Write-Host "✓ Web应用文件存在" -ForegroundColor Green
    } else {
        Write-Host "✗ Web应用文件不存在" -ForegroundColor Red
    }
}

function Show-Menu {
    Write-Host "`n选择构建选项:" -ForegroundColor Cyan
    Write-Host "1. 构建Android应用 (需要Android SDK)" -ForegroundColor White
    Write-Host "2. 构建iOS应用 (需要Xcode, 仅限macOS)" -ForegroundColor White
    Write-Host "3. 准备Web应用文件" -ForegroundColor White
    Write-Host "4. 检查项目状态" -ForegroundColor White
    Write-Host "5. 退出" -ForegroundColor White
}

# 主程序
if (-not (Check-Environment)) {
    Read-Host "按任意键退出"
    exit 1
}

do {
    Show-Menu
    $choice = Read-Host "请输入选择 (1-5)"
    
    switch ($choice) {
        "1" { Build-Android }
        "2" { Build-iOS }
        "3" { Prepare-WebApp }
        "4" { Check-Status }
        "5" { 
            Write-Host "`n退出程序" -ForegroundColor Green
            break 
        }
        default { 
            Write-Host "`n无效选择，请重新选择" -ForegroundColor Red
        }
    }
    
    if ($choice -ne "5") {
        Read-Host "`n按任意键继续"
    }
} while ($choice -ne "5")
