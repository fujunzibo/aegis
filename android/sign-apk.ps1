# APK签名脚本
# 使用方法：.\sign-apk.ps1 -ApkPath "path\to\your\unsigned.apk"

param(
    [Parameter(Mandatory=$true)]
    [string]$ApkPath,
    
    [string]$KeystorePath = "app\release.jks",
    [string]$KeyAlias = "aegis-key",
    [string]$StorePassword = "aegis123456",
    [string]$KeyPassword = "aegis123456"
)

Write-Host "开始APK签名过程..." -ForegroundColor Green

# 检查APK文件是否存在
if (-not (Test-Path $ApkPath)) {
    Write-Host "错误：APK文件不存在: $ApkPath" -ForegroundColor Red
    exit 1
}

# 检查密钥库是否存在，如果不存在则创建
if (-not (Test-Path $KeystorePath)) {
    Write-Host "密钥库不存在，正在创建新的密钥库..." -ForegroundColor Yellow
    
    # 创建密钥库
    $keytoolCmd = "keytool -genkeypair -v -keystore `"$KeystorePath`" -alias `"$KeyAlias`" -keyalg RSA -keysize 2048 -validity 10000 -storepass `"$StorePassword`" -keypass `"$KeyPassword`" -dname `"CN=Aegis, OU=Development, O=Aegis, L=City, S=State, C=US`""
    
    Write-Host "执行命令: $keytoolCmd" -ForegroundColor Cyan
    Invoke-Expression $keytoolCmd
    
    if ($LASTEXITCODE -ne 0) {
        Write-Host "创建密钥库失败" -ForegroundColor Red
        exit 1
    }
    
    Write-Host "密钥库创建成功" -ForegroundColor Green
}

# 生成输出APK路径
$outputApkPath = $ApkPath -replace "unsigned", "signed"

# 使用jarsigner签名APK
Write-Host "正在签名APK..." -ForegroundColor Yellow
$jarsignerCmd = "jarsigner -verbose -sigalg SHA1withRSA -digestalg SHA1 -keystore `"$KeystorePath`" -storepass `"$StorePassword`" -keypass `"$KeyPassword`" `"$ApkPath`" `"$KeyAlias`""

Write-Host "执行命令: $jarsignerCmd" -ForegroundColor Cyan
Invoke-Expression $jarsignerCmd

if ($LASTEXITCODE -ne 0) {
    Write-Host "APK签名失败" -ForegroundColor Red
    exit 1
}

# 验证签名
Write-Host "验证APK签名..." -ForegroundColor Yellow
$verifyCmd = "jarsigner -verify -verbose -certs `"$ApkPath`""
Invoke-Expression $verifyCmd

if ($LASTEXITCODE -ne 0) {
    Write-Host "APK签名验证失败" -ForegroundColor Red
    exit 1
}

Write-Host "APK签名成功！" -ForegroundColor Green
Write-Host "签名后的APK文件: $ApkPath" -ForegroundColor Cyan
Write-Host "密钥库文件: $KeystorePath" -ForegroundColor Cyan
Write-Host "密钥别名: $KeyAlias" -ForegroundColor Cyan
