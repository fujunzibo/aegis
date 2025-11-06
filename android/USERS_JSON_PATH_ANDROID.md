# Android 中 users.json 文件的完整路径和文件名

## ✅ 完整信息

### 完整路径

**Android 手机文件系统完整路径：**
```
/data/data/aegisW.app/files/data/users.json
```

### 路径分解

| 部分 | 值 | 说明 |
|------|-----|------|
| **应用数据目录** | `/data/data/aegisW.app/files/` | Android 应用私有文件目录 |
| **相对路径** | `data/users.json` | Capacitor Filesystem 相对路径 |
| **完整路径** | `/data/data/aegisW.app/files/data/users.json` | 系统绝对路径 |

### 完整文件名

**文件名：** `users.json`

### 存储方式

**使用 Capacitor Filesystem API：**
```typescript
// 存储目录
directory: Directory.Data

// 相对路径
path: 'data/users.json'

// 完整系统路径
/data/data/aegisW.app/files/data/users.json
```

## 使用 ADB 查看文件

### Debug 版本
```bash
adb shell run-as aegisW.app cat files/data/users.json
```

### Release 版本（需要 root）
```bash
adb root
adb shell cat /data/data/aegisW.app/files/data/users.json
```

## 文件管理

### 在代码中访问
```typescript
import { Filesystem, Directory } from '@capacitor/filesystem';

// 读取文件
const result = await Filesystem.readFile({
  path: 'data/users.json',
  directory: Directory.Data,
  encoding: 'utf8',
});

// 写入文件
await Filesystem.writeFile({
  path: 'data/users.json',
  data: JSON.stringify(users, null, 2),
  directory: Directory.Data,
  encoding: 'utf8',
});
```

## 总结

| 项目 | 值 |
|------|-----|
| **完整路径** | `/data/data/aegisW.app/files/data/users.json` |
| **完整文件名** | `users.json` |
| **相对路径** | `data/users.json` |
| **存储目录** | Capacitor `Directory.Data` |
| **应用包名** | `aegisW.app` |

