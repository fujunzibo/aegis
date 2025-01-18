# Web3钱包RPC集成文档

## 概述

本文档描述了如何通过RPC与Web3钱包进行集成。通过RPC接口，外部应用可以请求连接用户的钱包，获取钱包地址，并进行其他相关操作。

## 连接流程

1. 外部应用发起连接请求
2. 钱包显示授权确认窗口
3. 用户选择要授权的钱包地址
4. 用户确认或拒绝连接请求
5. 返回连接结果

## RPC方法

### connect

请求连接到钱包。

```javascript
// 请求参数
{
  "jsonrpc": "2.0",
  "method": "connect",
  "params": {
    "appId": "your-app-id",
    "appName": "Your App Name"
  },
  "id": 1
}

// 成功响应
{
  "jsonrpc": "2.0",
  "result": {
    "address": "0x..."  // 用户选择的钱包地址
  },
  "id": 1
}

// 错误响应
{
  "jsonrpc": "2.0",
  "error": {
    "code": -32000,
    "message": "用户拒绝连接"
  },
  "id": 1
}
```

### disconnect

断开与钱包的连接。

```javascript
// 请求参数
{
  "jsonrpc": "2.0",
  "method": "disconnect",
  "params": {
    "appId": "your-app-id"
  },
  "id": 1
}

// 成功响应
{
  "jsonrpc": "2.0",
  "result": true,
  "id": 1
}
```

### getAddress

获取已连接的钱包地址。

```javascript
// 请求参数
{
  "jsonrpc": "2.0",
  "method": "getAddress",
  "params": {
    "appId": "your-app-id"
  },
  "id": 1
}

// 成功响应
{
  "jsonrpc": "2.0",
  "result": "0x...",  // 钱包地址
  "id": 1
}

// 错误响应
{
  "jsonrpc": "2.0",
  "error": {
    "code": -32001,
    "message": "未连接"
  },
  "id": 1
}
```

## 集成示例

### JavaScript

```javascript
// 创建RPC客户端
const client = {
  async sendRequest(method, params) {
    const response = await fetch('http://localhost:3000/rpc', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method,
        params,
        id: Date.now(),
      }),
    });
    
    const data = await response.json();
    if (data.error) {
      throw new Error(data.error.message);
    }
    return data.result;
  }
};

// 使用示例
async function connectWallet() {
  try {
    const result = await client.sendRequest('connect', {
      appId: 'my-app',
      appName: 'My Application'
    });
    console.log('Connected wallet address:', result.address);
  } catch (error) {
    console.error('Connection failed:', error.message);
  }
}

async function disconnectWallet() {
  try {
    await client.sendRequest('disconnect', {
      appId: 'my-app'
    });
    console.log('Disconnected from wallet');
  } catch (error) {
    console.error('Disconnect failed:', error.message);
  }
}
```

## 错误代码

| 错误代码 | 描述 |
|---------|------|
| -32000  | 用户拒绝连接 |
| -32001  | 未连接 |
| -32002  | 无效的应用ID |
| -32003  | 无效的参数 |

## 安全建议

1. 使用HTTPS进行通信
2. 实现适当的错误处理
3. 存储appId时使用安全的方式
4. 定期检查连接状态
5. 实现自动断开连接的超时机制

## 注意事项

1. 每个应用都需要唯一的appId
2. 连接状态可能会因为用户操作或其他原因而改变
3. 建议实现重连机制
4. 注意处理网络错误和超时情况