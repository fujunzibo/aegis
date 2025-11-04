# HTTPS 配置指南

## 概述

本应用已升级为使用HTTPS传输数据，确保所有通信都是加密的。

## 快速开始

### 1. 生成SSL证书

首先需要生成自签名SSL证书（用于开发环境）：

**Windows:**
```bash
generate-cert.bat
```

**Linux/Mac:**
```bash
chmod +x generate-cert.sh
./generate-cert.sh
```

这将创建 `certs/` 目录，包含：
- `server.key` - 私钥
- `server.crt` - 证书

### 2. 启动服务器

证书生成后，服务器会自动使用HTTPS：

```bash
npm run dev:backend
npm run dev:proxy
```

或者同时启动：

```bash
npm run dev
```

服务器将在以下地址运行：
- 主服务器：`https://localhost:3003`
- 代理服务器：`https://localhost:3001`

### 3. 浏览器信任证书（开发环境）

由于使用自签名证书，浏览器会显示安全警告。需要手动信任证书：

1. 访问 `https://localhost:3003/api/health`
2. 浏览器会显示"不安全连接"警告
3. 点击"高级" → "继续访问"（Chrome）或"接受风险并继续"（Firefox）
4. 或者导入证书到系统的受信任根证书颁发机构

### 4. Android 配置

Android应用已配置为信任localhost的自签名证书。配置文件位于：
- `android/app/src/main/res/xml/network_security_config.xml`

Android应用会自动信任：
- `localhost`
- `127.0.0.1`
- `10.0.2.2` (Android模拟器)

## 生产环境

⚠️ **重要：** 自签名证书仅用于开发环境！

在生产环境中，您应该：

1. **使用CA签发的证书**（如Let's Encrypt）
2. **配置域名**而非localhost
3. **更新Android网络安全配置**，移除对用户证书的信任

### 使用Let's Encrypt（推荐）

```bash
# 使用certbot获取免费SSL证书
sudo certbot certonly --standalone -d yourdomain.com
```

然后将证书路径更新为Let's Encrypt证书的位置。

## 故障排除

### 证书未找到错误

如果看到"SSL证书未找到"警告：
1. 确保已运行证书生成脚本
2. 检查 `certs/` 目录是否存在
3. 确认 `server.key` 和 `server.crt` 文件存在

### Android连接失败

如果Android应用无法连接到HTTPS服务器：
1. 检查网络权限（已在AndroidManifest.xml中配置）
2. 确认使用 `localhost` 或 `127.0.0.1`
3. 查看Android日志：`adb logcat | grep -i ssl`

### 浏览器仍然显示不安全

这是正常的，因为使用的是自签名证书。在生产环境中使用CA签发的证书即可解决。

## 安全注意事项

1. **私钥安全**：永远不要将 `server.key` 提交到版本控制系统
2. **HTTPS only**：确保所有API调用都使用HTTPS
3. **证书有效期**：自签名证书有效期10年，请定期更新
4. **生产环境**：使用CA签发的证书，不要使用自签名证书

## 文件结构

```
wallet51.2/
├── certs/                    # SSL证书目录（不要提交到Git）
│   ├── server.key           # 私钥（保密）
│   └── server.crt           # 证书
├── src/
│   └── server.js            # 主服务器（HTTPS支持）
├── proxy-server.js          # 代理服务器（HTTPS支持）
├── src/config/
│   └── server.ts            # 客户端配置（HTTPS URL）
└── android/app/src/main/res/xml/
    └── network_security_config.xml  # Android网络配置
```

## 更新日志

- ✅ 主服务器支持HTTPS
- ✅ 代理服务器支持HTTPS
- ✅ 客户端配置使用HTTPS
- ✅ Android支持自签名证书
- ✅ 自动降级到HTTP（如果证书不存在）




