# 使用 mkcert 生成系统自动信任的证书（推荐）

## 为什么推荐 mkcert？

使用 `mkcert` 生成的证书会被**系统自动信任**，不需要：
- ❌ 每次在浏览器中手动信任
- ❌ 在不同的电脑上重复操作
- ❌ 导入到系统证书存储

## 安装 mkcert

### Windows

1. 下载 mkcert：
   ```powershell
   # 使用 Chocolatey
   choco install mkcert
   
   # 或使用 Scoop
   scoop install mkcert
   
   # 或手动下载
   # 访问：https://github.com/FiloSottile/mkcert/releases
   # 下载 mkcert-v*-windows-amd64.exe
   # 重命名为 mkcert.exe 并放到 PATH 中
   ```

2. 安装本地 CA：
   ```powershell
   mkcert -install
   ```

### macOS

```bash
brew install mkcert
mkcert -install
```

### Linux

```bash
# Ubuntu/Debian
sudo apt install libnss3-tools
wget -O mkcert https://github.com/FiloSottile/mkcert/releases/latest/download/mkcert-v*-linux-amd64
chmod +x mkcert
sudo mv mkcert /usr/local/bin/

sudo mkcert -install
```

## 生成证书

### 使用 mkcert 生成证书

```bash
# 生成 localhost 证书
mkcert localhost 127.0.0.1 ::1

# 生成的文件：
# - localhost+2.pem (证书)
# - localhost+2-key.pem (私钥)
```

### 更新服务器配置使用 mkcert 证书

#### 1. 更新 `src/server.js`

```javascript
const KEY_PATH = path.join(CERT_DIR, 'localhost+2-key.pem');
const CERT_PATH = path.join(CERT_DIR, 'localhost+2.pem');
```

#### 2. 更新 `proxy-server.js`

```javascript
const KEY_PATH = path.join(CERT_DIR, 'localhost+2-key.pem');
const CERT_PATH = path.join(CERT_DIR, 'localhost+2.pem');
```

#### 3. 更新 `vite.config.ts`

```typescript
const keyPath = path.join(certDir, 'localhost+2-key.pem');
const certPath = path.join(certDir, 'localhost+2.pem');
```

## 优势对比

| 特性 | 自签名证书 | mkcert 证书 |
|------|-----------|-----------|
| 系统自动信任 | ❌ | ✅ |
| 浏览器警告 | ✅ 需要手动信任 | ❌ 无警告 |
| 跨电脑使用 | ❌ 每台电脑都要信任 | ✅ 安装 CA 后自动信任 |
| 设置复杂度 | 简单 | 中等 |
| 推荐场景 | 快速测试 | 开发环境 |

## 迁移步骤

如果您想从自签名证书迁移到 mkcert：

1. **安装 mkcert**（如上所述）

2. **生成新证书**：
   ```bash
   cd certs
   mkcert localhost 127.0.0.1 ::1
   ```

3. **更新配置文件**（使用上面的代码片段）

4. **重启服务器**

5. **验证**：访问 `https://localhost:5173`，应该没有警告

## 注意事项

- `mkcert` 需要安装本地 CA 到系统信任存储
- 每个团队成员需要在自己的电脑上安装 mkcert 和本地 CA
- 证书文件（`localhost+2.pem` 和 `localhost+2-key.pem`）可以提交到版本控制（因为已经有本地 CA 保护）

## 备选方案：自动导入证书脚本

如果不想使用 mkcert，可以使用 `install-cert-to-system.bat` 脚本自动将证书导入到系统信任存储。

**使用方法**：
1. 右键点击 `install-cert-to-system.bat`
2. 选择"以管理员身份运行"
3. 证书会自动安装到系统信任存储
4. 之后所有浏览器都会自动信任

⚠️ **注意**：这需要管理员权限，且需要在每台电脑上运行一次。



