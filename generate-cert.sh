#!/bin/bash
# 生成自签名SSL证书用于HTTPS

CERT_DIR="certs"
DOMAIN="localhost"

# 创建证书目录
mkdir -p $CERT_DIR

# 生成私钥
openssl genrsa -out $CERT_DIR/server.key 2048

# 生成证书签名请求
openssl req -new -key $CERT_DIR/server.key -out $CERT_DIR/server.csr -subj "/C=US/ST=State/L=City/O=Aegis/CN=$DOMAIN"

# 生成自签名证书（有效期10年）
openssl x509 -req -days 3650 -in $CERT_DIR/server.csr -signkey $CERT_DIR/server.key -out $CERT_DIR/server.crt -extensions v3_req -extfile <(
cat <<EOF
[req]
distinguished_name = req_distinguished_name
req_extensions = v3_req

[v3_req]
subjectAltName = @alt_names

[alt_names]
DNS.1 = localhost
DNS.2 = *.localhost
IP.1 = 127.0.0.1
IP.2 = ::1
EOF
)

echo "✅ SSL证书已生成:"
echo "   - 私钥: $CERT_DIR/server.key"
echo "   - 证书: $CERT_DIR/server.crt"
echo ""
echo "⚠️  这是自签名证书，浏览器会显示安全警告。"
echo "   在生产环境中应使用由CA签发的证书。"




