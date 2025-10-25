# APK签名指南

## 概述
本指南将帮助你对Android APK文件进行签名，使其可以在设备上安装和运行。

## 方法1：使用提供的脚本（推荐）

### 使用批处理脚本
```bash
# 进入android目录
cd android

# 运行签名脚本
.\sign-apk.bat "path\to\your\unsigned.apk"
```

### 使用PowerShell脚本
```powershell
# 进入android目录
cd android

# 运行签名脚本
.\sign-apk.ps1 -ApkPath "path\to\your\unsigned.apk"
```

## 方法2：手动签名

### 1. 创建密钥库（如果还没有）
```bash
keytool -genkeypair -v -keystore app\release.jks -alias aegis-key -keyalg RSA -keysize 2048 -validity 10000 -storepass aegis123456 -keypass aegis123456 -dname "CN=Aegis, OU=Development, O=Aegis, L=City, S=State, C=US"
```

### 2. 签名APK
```bash
jarsigner -verbose -sigalg SHA1withRSA -digestalg SHA1 -keystore app\release.jks -storepass aegis123456 -keypass aegis123456 "your-unsigned.apk" aegis-key
```

### 3. 验证签名
```bash
jarsigner -verify -verbose -certs "your-unsigned.apk"
```

## 方法3：使用Gradle构建签名APK

### 1. 配置签名信息
编辑 `app/signing.properties` 文件：
```properties
storeFile=release.jks
storePassword=your_store_password
keyAlias=your_key_alias
keyPassword=your_key_password
```

### 2. 构建签名APK
```bash
cd android
./gradlew assembleRelease
```

## 方法4：使用Android Studio

1. 打开Android Studio
2. 打开项目：`android` 目录
3. 在菜单栏选择 `Build` > `Generate Signed Bundle/APK`
4. 选择 `APK`
5. 选择或创建密钥库
6. 填写签名信息
7. 选择构建类型（Release）
8. 点击 `Finish`

## 重要说明

### 密钥库安全
- **重要**：请妥善保管你的密钥库文件和密码
- 建议将密钥库文件备份到安全位置
- 不要将密钥库文件提交到版本控制系统

### 生产环境
- 对于生产环境，请使用更安全的密码
- 考虑使用更长的密钥有效期
- 建议使用专业的证书颁发机构

### 常见问题
1. **"密钥库文件不存在"**：运行脚本会自动创建密钥库
2. **"签名验证失败"**：检查密钥库密码和别名是否正确
3. **"APK已损坏"**：确保使用正确的签名算法

## 验证签名APK
安装签名后的APK到设备上，如果能够正常安装和运行，说明签名成功。

## 文件位置
- 签名脚本：`android/sign-apk.bat` 和 `android/sign-apk.ps1`
- 密钥库：`android/app/release.jks`
- 签名配置：`android/app/signing.properties`
