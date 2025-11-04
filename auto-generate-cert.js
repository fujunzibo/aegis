// 自动生成SSL证书（如果不存在）
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CERT_DIR = path.join(__dirname, 'certs');
const KEY_PATH = path.join(CERT_DIR, 'server.key');
const CERT_PATH = path.join(CERT_DIR, 'server.crt');

// 检查证书是否存在
const certExists = fs.existsSync(KEY_PATH) && fs.existsSync(CERT_PATH);

if (!certExists) {
  console.log('🔐 SSL证书不存在，正在生成...');
  
  // 创建证书目录
  if (!fs.existsSync(CERT_DIR)) {
    fs.mkdirSync(CERT_DIR, { recursive: true });
  }

  try {
    // 检查是否安装了OpenSSL
    try {
      execSync('openssl version', { stdio: 'ignore' });
    } catch (error) {
      console.error('❌ 错误：未找到OpenSSL！');
      console.error('请安装OpenSSL:');
      console.error('  Windows: https://slproweb.com/products/Win32OpenSSL.html');
      console.error('  Mac: brew install openssl');
      console.error('  Linux: sudo apt-get install openssl');
      process.exit(1);
    }

    // 生成私钥
    console.log('生成私钥...');
    execSync(`openssl genrsa -out "${KEY_PATH}" 2048`, { stdio: 'inherit' });

    // 生成证书签名请求
    console.log('生成证书签名请求...');
    execSync(`openssl req -new -key "${KEY_PATH}" -out "${CERT_DIR}/server.csr" -subj "/C=US/ST=State/L=City/O=Aegis/CN=localhost"`, { stdio: 'inherit' });

    // 创建配置文件
    const configContent = `[req]
distinguished_name = req_distinguished_name
req_extensions = v3_req

[v3_req]
subjectAltName = @alt_names

[alt_names]
DNS.1 = localhost
DNS.2 = *.localhost
IP.1 = 127.0.0.1
IP.2 = ::1
`;
    fs.writeFileSync(path.join(CERT_DIR, 'cert.conf'), configContent);

    // 生成自签名证书（有效期10年）
    console.log('生成自签名证书...');
    execSync(`openssl x509 -req -days 3650 -in "${CERT_DIR}/server.csr" -signkey "${KEY_PATH}" -out "${CERT_PATH}" -extensions v3_req -extfile "${CERT_DIR}/cert.conf"`, { stdio: 'inherit' });

    // 清理临时文件
    try {
      fs.unlinkSync(path.join(CERT_DIR, 'server.csr'));
      fs.unlinkSync(path.join(CERT_DIR, 'cert.conf'));
    } catch (e) {
      // 忽略清理错误
    }

    console.log('✅ SSL证书已自动生成！');
    console.log(`   私钥: ${KEY_PATH}`);
    console.log(`   证书: ${CERT_PATH}`);
  } catch (error) {
    console.error('❌ 生成证书失败:', error.message);
    console.error('请手动运行 generate-cert.bat (Windows) 或 generate-cert.sh (Linux/Mac)');
    process.exit(1);
  }
} else {
  console.log('✅ SSL证书已存在');
}




