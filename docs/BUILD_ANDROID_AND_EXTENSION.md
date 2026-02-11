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

### 推荐：安装即用（像 APK）

使用 **`build-extension-with-app.bat`** 可生成「安装即用」扩展：主应用与本地后端逻辑均打包进扩展，数据存于本机（chrome.storage），**无需本机跑主应用、无需中心化服务器**。客户安装后点击扩展即可使用，和运行 APK 一样简单。

- **打包方式**：在项目根目录执行 **`build-extension-with-app.bat`**，会生成 **`wallet-extension-with-app-0.1.0.zip`**。
- **客户使用**：解压 zip → Chrome 打开 `chrome://extensions/` → 开发者模式 →「加载已解压的扩展程序」→ 选择解压后的文件夹 → 安装后点击扩展图标即可使用。

### 可选：仅扩展（需本机跑主应用）

若希望客户在本机运行主应用（扩展只做注入、主应用来自 localhost），使用 **`build-extension.bat`** 生成 **`wallet51-extension-0.1.0.zip`**；客户需在本机运行主应用（`npm run dev`）后，再点击扩展使用。见下方「客户本机运行主应用」。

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

1. **先在本机运行主应用**（扩展 popup 内嵌主应用，去中心化必须本地跑）：

   ```bash
   npm run dev   # 启动前端 http://localhost:5173 及后端
   ```

2. **扩展中的主应用地址**  
   - **安装即用扩展**（由 `build-extension-with-app.bat` 生成）：主应用打包在扩展内，无需配置。  
   - **仅扩展**（由 `build-extension.bat` 生成）：保持 `extension/background.js` 中的 `APP_URL` 为 **`http://localhost:5173/`**，客户需在本机运行主应用。

3. **在 Chrome 中加载扩展**  
   - 打开 `chrome://extensions/`  
   - 开启「开发者模式」  
   - 点击「加载已解压的扩展程序」  
   - 选择项目根目录下的 **`extension`** 文件夹  

### 客户单独安装扩展（用我们打包的 zip）

**可以。** 把 `build-extension.bat` 生成的 **`wallet51-extension-0.1.0.zip`** 发给客户，客户即可单独安装扩展，无需安装 APK 或运行项目。

**客户操作步骤：**

1. 下载并解压 `wallet51-extension-0.1.0.zip` 到任意文件夹（例如「Wallet 扩展」）。
2. 打开 Chrome，地址栏输入 `chrome://extensions/` 回车。
3. 打开右上角「**开发者模式**」。
4. 点击「**加载已解压的扩展程序**」。
5. 选择刚才解压出的文件夹（即包含 `manifest.json` 的那一层），确定。

安装完成后扩展栏会出现「Wallet Connector」。

**注意：**

- Chrome 不支持双击 zip 直接安装扩展，必须**先解压再选文件夹**加载。
- **安装即用扩展**（`wallet-extension-with-app-0.1.0.zip`）：主应用与数据均在扩展内，客户**无需本机跑主应用**。
- **仅扩展**（`wallet51-extension-0.1.0.zip`）：主应用来自本机 `http://localhost:5173/`，客户需在本机运行主应用（见下方「客户本机运行主应用」）。
- 若希望客户在 Chrome 网上应用店一键安装，需将扩展提交至 Chrome Web Store；上传时使用我们生成的 zip 作为扩展包即可。

### 客户本机运行主应用（仅当使用「仅扩展」zip 时）

若客户安装的是 **`wallet51-extension-0.1.0.zip`**（仅扩展、未打包主应用），则主应用来自本机，客户**必须在本机运行主应用**，扩展才能正常打开钱包页面。操作如下。

**1. 环境**

- 已安装 **Node.js**（建议 18+），可从 [nodejs.org](https://nodejs.org/) 下载。

**2. 获取项目**

- 从你们处拿到完整项目（压缩包或 git clone），解压/克隆到本机任意目录（例如 `D:\wallet`）。

**3. 安装依赖**

在项目根目录打开命令行（PowerShell 或 CMD），执行：

```bash
npm install
```

**4. 启动主应用**

在同一目录执行：

```bash
npm run dev
```

会同时启动：

- 前端：<http://localhost:5173>（扩展 iframe 要打开的地址）
- 后端接口：登录、注册、钱包列表等
- 代理（若项目配置了）

**5. 保持运行**

- 不要关闭该命令行窗口，主应用需一直运行，扩展才能访问 http://localhost:5173/。
- 浏览器可新开标签访问 <http://localhost:5173/> 确认页面能打开。

**6. 使用扩展**

- 按前文步骤安装好扩展（解压 zip → Chrome「加载已解压的扩展程序」）。
- 点击扩展图标，弹出的窗口里会加载 http://localhost:5173/，即可登录、使用钱包。

**可选：仅静态预览（无登录/注册）**

若只想看前端界面、不需要登录和接口，可：

```bash
npm run build
npx vite preview --port 5173
```

此时只有静态页面，登录/注册等会失败；完整使用请用 **`npm run dev`**。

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

### 可选：中心化部署（不推荐）

若确有需要将后端部署到中心化服务器、扩展内前端请求远程 API，可在构建前设置 `VITE_EXTENSION_API_URL` 指向已部署的 API，再运行 `build-extension-with-app.bat`。默认「安装即用」扩展使用**扩展内本地 API**（chrome.storage），数据留在用户本机。
