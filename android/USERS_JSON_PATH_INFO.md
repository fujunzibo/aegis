# Android 中 users.json 文件的完整路径和文件名信息

## ✅ 重要更新

**Android 应用现在包含完整的本地服务器，`users.json` 文件存储在手机文件系统中！**

## Android 手机端存储信息

### 完整路径

**Android 手机文件系统路径：**
```
/data/data/aegisW.app/files/data/users.json
```

**具体说明：**
- 应用包名：`aegisW.app`
- 存储目录：Capacitor Filesystem `Directory.Data`
- 相对路径：`data/users.json`
- 完整路径：`/data/data/aegisW.app/files/data/users.json`

**使用 Capacitor Filesystem API：**
```typescript
Filesystem.readFile({
  path: 'data/users.json',
  directory: Directory.Data,
  encoding: 'utf8',
})
```

### 完整文件名

**文件名：** `users.json`
**完整路径：** `data/users.json`（相对于 `Directory.Data`）

## 本地服务器实现

Android 应用现在包含完整的本地服务器，所有 API 请求在本地处理：

### 支持的 API 端点
- ✅ `POST /api/register` - 用户注册（生成助记词和钱包）
- ✅ `POST /api/login` - 用户登录
- ✅ `GET /api/wallets/:username` - 获取钱包列表
- ✅ `POST /api/wallets/:username` - 创建钱包
- ✅ `POST /api/wallets/:username/import` - 导入钱包
- ✅ `POST /api/auth/change-password` - 修改密码
- ✅ `GET /api/health` - 健康检查

### 数据存储
- ✅ 所有数据存储在手机文件系统的 `data/users.json`
- ✅ 应用完全离线工作，不需要远程服务器
- ✅ 数据持久化存储，应用重启后数据仍然存在

## Web 端服务器存储信息（参考）

### 完整路径

**Web 服务器端文件系统路径：**
```
项目根目录/src/data/users.json
```

**具体说明：**
- 服务器文件：`src/server.js`
- 代码定义：`const DATA_DIR = path.join(__dirname, 'data')`
- `__dirname` 指向：`项目根目录/src`
- 最终路径：`项目根目录/src/data/users.json`

**示例（假设项目根目录为 `D:\wallet51.2`）：**
```
D:\wallet51.2\src\data\users.json
```

### 完整文件名

**文件名：** `users.json`

## Android 中通过 API 获取（已废弃）

### API 端点配置

**当前项目中没有直接获取完整 `users.json` 文件的 API 端点。**

现有的相关 API 端点：

1. **获取特定用户的钱包列表：**
   ```
   GET ${API_BASE_URL}/api/wallets/:username
   ```
   - 返回：该用户的钱包数组（不是完整的 users.json）

2. **用户登录：**
   ```
   POST ${API_BASE_URL}/api/login
   ```

3. **用户注册：**
   ```
   POST ${API_BASE_URL}/api/register
   ```

### API 基础 URL

根据 `src/config/server.ts` 配置：

**开发环境：**
```
https://localhost:3003
```

**生产环境（动态）：**
- 从 `localStorage.getItem('serverIP')` 获取配置的 IP
- 或使用当前域名：`${protocol}//${hostname}:3003`

**示例 API 调用：**
```typescript
// 获取用户钱包（不是完整 users.json）
const response = await axios.get(`${API_BASE_URL}/api/wallets/${username}`);

// API_BASE_URL 可能是：
// - 开发: https://localhost:3003
// - 生产: https://your-server-ip:3003 或 https://your-domain.com:3003
```

### 完整 API 路径示例

**获取特定用户钱包：**
```
https://localhost:3003/api/wallets/testuser
```

**如果要获取完整的 users.json，需要添加新的 API 端点：**
```
GET ${API_BASE_URL}/api/data/users.json
```

## 总结

### 服务器端

| 项目 | 值 |
|------|-----|
| **完整路径** | `项目根目录/src/data/users.json` |
| **完整文件名** | `users.json` |
| **示例路径** | `D:\wallet51.2\src\data\users.json` |

### Android 端（通过 API）

| 项目 | 值 |
|------|-----|
| **API 基础 URL** | `https://localhost:3003` (开发) 或 `${protocol}//${hostname}:3003` (生产) |
| **获取用户钱包 API** | `GET ${API_BASE_URL}/api/wallets/:username` |
| **获取完整文件 API** | ❌ 当前不存在，需要添加新端点 |

## 注意事项

1. ⚠️ **当前限制**：Android 应用无法直接获取完整的 `users.json` 文件
   - 只能通过 `/api/wallets/:username` 获取特定用户的钱包数据
   - 如果需要完整文件，需要添加新的 API 端点

2. 📝 **建议添加的 API 端点：**
   ```javascript
   // 在 src/server.js 中添加
   app.get('/api/data/users.json', (req, res) => {
     try {
       const data = fs.readFileSync(USERS_FILE, 'utf8');
       res.setHeader('Content-Type', 'application/json');
       res.send(data);
     } catch (error) {
       res.status(500).json({ error: 'Failed to read users.json' });
     }
   });
   ```

3. 🔒 **安全考虑**：
   - 获取完整 `users.json` 文件包含所有用户数据，需要权限验证
   - 建议添加身份验证或管理员权限检查

