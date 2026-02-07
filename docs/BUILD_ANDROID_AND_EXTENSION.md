# 构建独立 Android App 与浏览器扩展

本项目支持两种独立形态：

1. **独立 Android App**：通过 Capacitor 打包为原生 APK，可安装到手机。
2. **浏览器扩展（类似 MetaMask）**：Chrome 扩展，可为其他 Web3 项目提供身份验证与连接钱包。

---

## 一、生成独立 Android App

### 环境要求

- Node.js 18+
- JDK 17（Android 构建）
- Android Studio 或 Android SDK + Gradle
- 已配置 `android/gradle.properties` 中的 `org.gradle.java.home` 指向 JDK 17 根目录

### 构建步骤

```bash
# 1. 安装依赖
npm install

# 2. 构建 Web 资源
npm run build

# 3. 同步到 Android 工程
npx cap sync android

# 4. 打开 Android Studio 或命令行打包
npx cap open android
# 在 Android Studio 中：Build → Build Bundle(s) / APK(s) → Build APK(s)
# 或命令行：
cd android && ./gradlew assembleRelease
```

生成的 APK 位于 `android/app/build/outputs/apk/release/`。

### 发布包（Release）

- 签名：在 Android Studio 中配置 signing config，或使用 `android/app/build.gradle` 中的 `signingConfigs.release`。
- 详细步骤见项目根目录下的 `android/RELEASE_BUILD_GUIDE.md`（如有）。

---

## 二、生成浏览器扩展（供其他 Web3 项目做身份验证）

扩展向页面注入 **EIP-1193** 兼容的 `window.ethereum` / `window.wallet51`，其他 dApp 可调用：

- `eth_requestAccounts` / `eth_accounts`：连接并获取当前账户
- `eth_chainId` / `net_version`：当前链 ID
- `wallet_switchEthereumChain`：切换 EVM 链
- `personal_sign`：签名消息（需在钱包内确认）

### 扩展文件结构

```
extension/
  manifest.json   # Chrome Manifest V3
  background.js   # Service Worker：存储授权、账户、链 ID
  content.js      # 注入脚本，桥接页面与 background
  inpage.js       # 注入到页面，暴露 window.ethereum / window.wallet51
  popup.html      # 扩展图标点击后打开的窗口（内嵌应用 iframe）
  permission.html # 站点连接授权页
```

### 构建与加载步骤

1. **先构建并运行主应用**（扩展 popup 内嵌的是主应用页面）：

   ```bash
   npm run build
   npm run preview   # 或使用固定开发地址，见下方
   ```

2. **配置扩展中的主应用地址**  
   编辑 `extension/background.js` 中的 `APP_URL`：  
   - 开发时：`http://localhost:5173/`（与 `vite --port 5173` 一致）  
   - 生产：改为部署后的主应用地址（如 `https://your-wallet-domain.com/`）

3. **在 Chrome 中加载扩展**  
   - 打开 `chrome://extensions/`  
   - 开启「开发者模式」  
   - 点击「加载已解压的扩展程序」  
   - 选择项目根目录下的 **`extension`** 文件夹  

4. **使用方式**  
   - 点击扩展图标：打开钱包主界面（iframe 内嵌主应用）  
   - 在任意 dApp 页面：dApp 调用 `window.ethereum.request({ method: 'eth_requestAccounts' })` 会触发连接与授权；授权后账户与链 ID 由钱包同步到扩展  

### 其他 Web3 项目如何接入

- dApp 中检测钱包：

  ```js
  const provider = window.ethereum || window.wallet51;
  if (provider?.isWallet51) {
    const accounts = await provider.request({ method: 'eth_requestAccounts' });
    const chainId = await provider.request({ method: 'eth_chainId' });
    // 使用 accounts[0] 做身份展示，chainId 做链校验
  }
  ```

- 标准库（ethers / viem / web3.js）通常会自动使用 `window.ethereum`，因此只要扩展注入了 `window.ethereum`，即可像 MetaMask 一样被识别为「已安装钱包」。

---

## 三、两种形态对比

| 能力           | Android App     | 浏览器扩展        |
|----------------|-----------------|-------------------|
| 独立安装       | ✅ APK 安装      | ✅ 扩展安装        |
| 多链钱包管理   | ✅               | ✅（账户/链同步）  |
| 供其他项目连接 | ❌ 仅本机        | ✅ 任意 dApp 连接  |
| 身份验证       | 本应用内        | 作为 `window.ethereum` 提供 |

按需选择：需要「独立手机应用」用 Android 构建；需要「在浏览器里被其他 Web3 项目当作钱包/身份」用扩展构建。
