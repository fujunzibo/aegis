# API配置说明

## 问题描述
APK安装到手机后，登录界面输入信息没有反应，通常是由于以下原因：

1. **API地址配置问题** - 应用尝试连接 `localhost:3003`，但手机无法访问
2. **网络连接问题** - 手机无法连接到后端服务器
3. **服务器未运行** - 后端API服务器没有启动

## 解决方案

### 1. 修改服务器地址配置

在 `src/config/server.ts` 文件中，将服务器地址修改为你的实际IP地址：

```typescript
// 修改这两个地址为你的实际IP
getApiBaseUrl: () => {
  return 'http://你的IP地址:3003'; // 后端API服务器
},

getProxyBaseUrl: () => {
  return 'http://你的IP地址:3001'; // 代理服务器
}
```

### 2. 确保后端服务器运行

确保你的后端API服务器在指定端口运行：

```bash
# 启动后端服务器
npm run dev
# 或
node server.js
```

### 3. 网络配置

#### 选项A：使用局域网IP（推荐）
1. 找到你的电脑IP地址：
   - Windows: `ipconfig`
   - Mac/Linux: `ifconfig`
2. 将API地址改为：`http://你的IP地址:3003`
3. 确保手机和电脑在同一WiFi网络

#### 选项B：使用公网服务器
1. 部署后端到云服务器
2. 使用HTTPS地址：`https://your-domain.com`

### 4. 测试连接

在手机浏览器中访问：`http://你的IP地址:3003/api/health`

如果能看到响应，说明网络连接正常。

### 5. 调试步骤

1. **检查控制台日志**：
   - 在Chrome中打开 `chrome://inspect`
   - 选择你的应用
   - 查看Console中的错误信息

2. **检查网络请求**：
   - 在Network标签中查看API请求
   - 确认请求是否发出
   - 查看响应状态

3. **常见错误**：
   - `Network Error`: 网络连接问题
   - `Connection refused`: 服务器未运行
   - `Timeout`: 请求超时

## 快速修复

1. 修改 `src/api/auth.ts` 第16行的IP地址
2. 重新构建APK：
   ```bash
   cd android
   ./gradlew assembleRelease
   ```
3. 安装新的APK到手机

## 注意事项

- 确保手机和电脑在同一网络
- 检查防火墙设置
- 确保后端服务器正在运行
- 使用正确的IP地址和端口
