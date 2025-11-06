# 快速查看 users.json - 正确命令

## 错误示例
```bash
# ❌ 错误：在 adb shell 中不能使用 adb 命令
adb shell
$ adb shell cat ...  # 这是错误的！
```

## 正确方法

### 方法1：在已进入的 shell 中直接运行

如果你已经在 `adb shell` 中（看到 `$` 或 `#` 提示符）：

```bash
# 直接运行命令（不需要 adb shell）
cat /data/data/aegisW.app/files/users.json
```

### 方法2：在 Windows PowerShell 中运行（推荐）

```powershell
# 退出 adb shell（输入 exit）
# 然后在 PowerShell 中运行：
adb shell cat /data/data/aegisW.app/files/users.json
```

### 方法3：如果权限不足，需要 root

```bash
# 在 adb shell 中
su
cat /data/data/aegisW.app/files/users.json
```

或者：

```powershell
# 在 PowerShell 中
adb root
adb shell cat /data/data/aegisW.app/files/users.json
```

## 当前情况

你现在在 Android shell 中（`HNREA:/ $`），请直接运行：

```bash
cat /data/data/aegisW.app/files/users.json
```

如果提示权限不足，先获取 root：

```bash
su
cat /data/data/aegisW.app/files/users.json
```

