# Base64 编码错误修复

## 问题描述

**错误信息：**
```
'writeFile' failed with: bad base-64
```

**问题原因：**
- Capacitor Filesystem 的 `writeFile` API 在某些版本中需要 base64 编码的数据
- 我们直接传递了 JSON 字符串，导致底层实现无法正确解析

## 修复内容

### 1. 修复文件写入（saveUsers）

**修改前：**
```typescript
await Filesystem.writeFile({
  path: USERS_FILE_PATH,
  data: jsonData,  // 直接传递字符串
  directory: Directory.Data,
});
```

**修改后：**
```typescript
// 将字符串转换为 base64 编码（Capacitor Filesystem 需要 base64）
// 使用 btoa 将 UTF-8 字符串编码为 base64
const base64Data = btoa(unescape(encodeURIComponent(jsonData)));

await Filesystem.writeFile({
  path: USERS_FILE_PATH,
  data: base64Data,  // 传递 base64 编码的数据
  directory: Directory.Data,
});
```

### 2. 修复文件读取（loadUsers）

**修改前：**
```typescript
const data = JSON.parse(result.data as string);
```

**修改后：**
```typescript
// Capacitor Filesystem 返回的可能是 base64 编码的数据，需要解码
let jsonString: string;
try {
  // 尝试直接解析为 JSON（如果已经是字符串）
  JSON.parse(result.data as string);
  jsonString = result.data as string;
} catch {
  // 如果不是有效的 JSON，尝试 base64 解码
  try {
    jsonString = decodeURIComponent(escape(atob(result.data as string)));
  } catch (decodeError) {
    console.error('❌ [文件存储] Base64 解码失败，尝试直接使用:', decodeError);
    jsonString = result.data as string;
  }
}

const data = JSON.parse(jsonString);
```

## 技术细节

### Base64 编码/解码

**编码（字符串 → base64）：**
```typescript
const base64Data = btoa(unescape(encodeURIComponent(jsonData)));
```

**解码（base64 → 字符串）：**
```typescript
const jsonString = decodeURIComponent(escape(atob(base64Data)));
```

### UTF-8 处理

由于 `btoa` 和 `atob` 在处理 UTF-8 字符时可能有问题，我们使用了：
- `encodeURIComponent()` - 将 UTF-8 字符串编码为 URI 组件
- `unescape()` - 将 URI 编码的字符串转换为可用的字符串（用于 btoa）
- `atob()` - 将 base64 解码为二进制字符串
- `escape()` - 将二进制字符串转换为 URI 编码（用于 decodeURIComponent）
- `decodeURIComponent()` - 将 URI 编码的字符串解码为原始 UTF-8 字符串

### 兼容性处理

读取文件时，我们添加了兼容性处理：
1. **首先尝试直接解析**：如果数据已经是 JSON 字符串，直接解析
2. **尝试 base64 解码**：如果不是有效的 JSON，尝试 base64 解码
3. **降级处理**：如果解码也失败，尝试直接使用原始数据

这样可以兼容：
- 旧版本的文件（可能是纯文本）
- 新版本的文件（base64 编码）
- 不同平台的实现差异

## 为什么需要 Base64？

### Capacitor Filesystem API

Capacitor Filesystem 的底层实现（特别是 Android 平台）可能期望 base64 编码的数据：
- **Android 实现**：使用 `Base64.decode()` 来解码数据
- **二进制数据**：base64 可以安全地传输二进制数据
- **跨平台兼容性**：确保在不同平台上行为一致

### 错误信息分析

"bad base-64" 错误通常发生在：
1. 传递了非 base64 格式的字符串
2. base64 字符串格式不正确
3. 包含非法字符或格式错误

## 测试验证

### 测试步骤

1. **安装新 APK：**
   ```bash
   adb install -r android\app\build\outputs\apk\debug\app-debug.apk
   ```

2. **注册新用户：**
   - 打开应用
   - 切换到"注册"模式
   - 输入用户名和密码
   - 完成注册

3. **检查控制台日志：**
   - 应该看到 "✅ [文件存储] 已保存用户数据到文件"
   - 不应该再出现 "bad base-64" 错误

4. **验证文件：**
   ```bash
   adb shell run-as aegisW.app cat files/data/users.json
   ```
   - 应该看到正确的 JSON 内容
   - 数据应该完整且格式正确

5. **验证读取：**
   - 重新打开应用
   - 尝试登录
   - 应该能够成功读取用户数据

### 预期结果

- ✅ 不再出现 "bad base-64" 错误
- ✅ 文件写入成功
- ✅ 文件读取成功
- ✅ 数据格式正确
- ✅ 支持 UTF-8 字符（中文等）

## 相关文件

- `src/services/localServerService.ts` - 文件存储实现
  - `saveUsers()` - 保存用户数据（已修复）
  - `loadUsers()` - 加载用户数据（已修复）

## 注意事项

### UTF-8 字符支持

修复后的代码支持 UTF-8 字符，包括：
- 中文
- 日文
- 韩文
- 其他 Unicode 字符

### 向后兼容性

修复后的代码向后兼容：
- 可以读取旧版本的文件（纯文本）
- 可以读取新版本的文件（base64 编码）
- 自动检测并处理不同格式

### 性能考虑

Base64 编码/解码会增加一些性能开销：
- **编码开销**：字符串 → base64（写入时）
- **解码开销**：base64 → 字符串（读取时）
- **影响**：对于小文件（如 users.json），影响可以忽略

## 替代方案

如果 base64 编码仍有问题，可以考虑：

1. **使用 Capacitor Preferences API**：
   - 更适合存储简单的键值对
   - 不需要 base64 编码

2. **使用 SQLite 数据库**：
   - 使用 `@capacitor-community/sqlite` 插件
   - 更适合复杂的数据结构

3. **检查 Capacitor 版本**：
   - 某些版本的 Capacitor Filesystem 可能不需要 base64
   - 可以尝试直接传递字符串

## 总结

修复后的实现：
- ✅ 正确处理 base64 编码/解码
- ✅ 支持 UTF-8 字符
- ✅ 向后兼容旧版本文件
- ✅ 添加了详细的错误处理
- ✅ 提供了清晰的日志输出

