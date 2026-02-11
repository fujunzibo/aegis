# Wallet 浏览器插件

Chrome 扩展，向页面注入 EIP-1193 兼容的 `window.ethereum` / `window.wallet51`，供其他 Web3 项目做钱包连接与身份验证。

## 推荐：安装即用（像 APK）

在项目根目录执行：

```bat
build-extension-with-app.bat
```

会生成 **`wallet-extension-with-app-0.1.0.zip`**。主应用与本地后端逻辑均打包进扩展，数据存于本机（chrome.storage）。客户安装后**点击扩展即可使用**，和运行 APK 一样简单，无需本机跑主应用、无需中心化服务器。

## 可选：仅扩展（需本机跑主应用）

若只打包扩展、不打包主应用，执行：

```bat
build-extension.bat
```

会生成 **`wallet51-extension-0.1.0.zip`**。客户安装后**必须在本机运行主应用**（见下方「使用前准备」）才能使用。

## 客户单独安装扩展（仅安装扩展、不装 APK）

**可以。** 把上述 zip 发给客户，客户按下面步骤即可单独安装：

1. 下载并**解压** zip 到任意文件夹（如「Wallet 扩展」）。
2. Chrome 打开 `chrome://extensions/`，开启右上角「**开发者模式**」。
3. 点击「**加载已解压的扩展程序**」，选择解压后的文件夹（包含 `manifest.json` 的那一层）。

Chrome 不支持双击 zip 直接安装，必须先解压再选文件夹。安装后客户**必须在本机运行主应用**（见下方），扩展才能打开钱包页面。

## 在 Chrome 中加载（开发时）

1. 打开 `chrome://extensions/`
2. 开启右上角「**开发者模式**」
3. 点击「**加载已解压的扩展程序**」
4. 选择本项目的 **`extension`** 文件夹（或解压后的 zip 所在文件夹）

加载成功后，扩展栏会出现「Wallet Connector」。

## 使用前准备

- **安装即用扩展**（`wallet-extension-with-app-0.1.0.zip`）：无需准备，安装后点击扩展即可使用。
- **仅扩展**（`wallet51-extension-0.1.0.zip`）：主应用来自本机 `http://localhost:5173/`，客户需在本机运行主应用：
  1. 安装 Node.js，在项目根目录执行 `npm install`
  2. 执行 `npm run dev`（会启动 http://localhost:5173）
  3. **不要关闭该命令行窗口**，再点击扩展图标即可使用
- 在任意网页，dApp 可调用 `window.ethereum.request({ method: 'eth_requestAccounts' })` 连接钱包；首次会弹出授权页，同意后账户与链 ID 由主应用同步到扩展。

## 其他 Web3 项目如何接入

```js
const provider = window.ethereum || window.wallet51;
if (provider?.isWallet51) {
  const accounts = await provider.request({ method: 'eth_requestAccounts' });
  const chainId = await provider.request({ method: 'eth_chainId' });
  // 使用 accounts[0] 做身份，chainId 做链校验
}
```

标准库（ethers / viem / web3.js）通常会自动识别 `window.ethereum`。

## 文件说明

| 文件 | 说明 |
|------|------|
| manifest.json | Chrome Manifest V3 配置 |
| background.js | Service Worker：授权、账户、链 ID 存储 |
| content.js | 内容脚本，桥接页面与 background |
| inpage.js | 注入到页面，暴露 window.ethereum / window.wallet51 |
| popup.html | 扩展图标点击后窗口，内嵌主应用 |
| permission.html | 站点连接授权页 |
