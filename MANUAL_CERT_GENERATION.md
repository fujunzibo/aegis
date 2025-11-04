# 手动生成 SSL 证书指南

## 前提条件
- 已安装 OpenSSL

## 方法一：使用脚本（推荐）

### Windows
```cmd
generate-cert.bat
```

### Linux/Mac
```bash
chmod +x generate-cert.sh
./generate-cert.sh
```

## 方法二：手动命令行（如果脚本失败）

### Windows PowerShell

```powershell
# 1. 创建证书目录
New-Item -ItemType Directory -Path certs -Force

# 2. 生成私钥
openssl genrsa -out certs\server.key 2048

# 3. 创建配置文件（如果OpenSSL找不到默认配置）
# 创建 certs\openssl-temp.conf 文件，内容如下：
```

创建 `certs/openssl-temp.conf` 文件：
```
[req]
distinguished_name = req_distinguished_name
req_extensions = v3_req

[req_distinguished_name]

[v3_req]
subjectAltName = @alt_names

[alt_names]
DNS.1 = localhost
DNS.2 = *.localhost
IP.1 = 127.0.0.1
IP.2 = ::1
```

```powershell
# 4. 生成自签名证书（使用配置文件）
openssl req -x509 -new -nodes -key certs\server.key -sha256 -days 3650 -out certs\server.crt -config certs\openssl-temp.conf -extensions v3_req -subj "/C=US/ST=State/L=City/O=Aegis/CN=localhost"

# 5. 验证证书文件
Get-ChildItem certs\*.key, certs\*.crt
```

### Linux/Mac

```bash
# 1. 创建证书目录
mkdir -p certs

# 2. 生成私钥
openssl genrsa -out certs/server.key 2048

# 3. 生成自签名证书（直接使用 -addext 参数）
openssl req -x509 -new -nodes -key certs/server.key -sha256 -days 3650 -out certs/server.crt -subj "/C=US/ST=State/L=City/O=Aegis/CN=localhost" -addext "subjectAltName=DNS:localhost,DNS:*.localhost,IP:127.0.0.1,IP:::1"

# 4. 验证证书文件
ls -lh certs/*.key certs/*.crt
```

## 验证证书

### 查看证书信息
```bash
openssl x509 -in certs/server.crt -text -noout
```

### 检查证书是否包含 subjectAltName
```bash
openssl x509 -in certs/server.crt -text -noout | grep -A 5 "Subject Alternative Name"
```

## 生成的文件

- `certs/server.key` - 私钥文件（必须保密）
- `certs/server.crt` - 证书文件

## 注意事项

1. **自签名证书**：生成的证书是自签名的，浏览器会显示安全警告
2. **有效期**：证书有效期为 10 年（3650 天）
3. **域名**：证书适用于 `localhost` 和 `127.0.0.1`
4. **生产环境**：在生产环境中应使用由 CA（证书颁发机构）签发的证书

## 故障排除

### OpenSSL 找不到配置文件
如果遇到 `Can't open openssl.cnf` 错误：

1. 创建临时配置文件（如上所示）
2. 使用 `-config` 参数指定配置文件路径
3. 或设置环境变量：`$env:OPENSSL_CONF = "path\to\openssl.cnf"`

### 证书生成后服务器仍使用 HTTP
- 确保证书文件在正确位置：`certs/server.key` 和 `certs/server.crt`
- 重启服务器
- 检查服务器日志，确认是否检测到证书



