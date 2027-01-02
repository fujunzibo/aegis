# Aegis 钱包

[中文](README.md) · [English](README.en.md) · [Français](README.fr.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [العربية](README.ar.md)

Aegis 钱包是 Aegis 链的 Android 应用和浏览器扩展。它管理公开资产，也提供隐私账户：把 AEG 存入隐私余额后，可以按金额转给隐私地址或公开地址。

链、合约和隐私证明在 <https://github.com/simonaeg/AEG>。公开说明在 <https://www.aegscan.com/docs/>。

## 隐私功能

打开钱包里的「隐私账户」，输入钱包密码。页面显示隐私地址和隐私余额。

- **存入**：把公开账户里的 AEG 存进自己的隐私余额。
- **转出**：填写对方的隐私地址或公开地址，以及金额。金额可以小于当前隐私余额，多出的部分回到自己的隐私余额。
- **刷新余额**：钱包扫描隐私池。测试网和主网的余额分开。

证明在本机生成，再发给隐私池。查看密钥和花费密钥默认不显示。对外只提供隐私地址。

| 网络 | 钱包中的网络 | 隐私池 |
| --- | --- | --- |
| 测试网 | Aegis 测试网 | `0x375A96D51BA7e96628fF052c0b14a207806F93cd` |
| 主网 | Aegis 主网 | `0x2206632CE9899B9D85deDf4fD08033E0a7F6fD99` |

操作步骤：<https://www.aegscan.com/docs/#privacy>

「资产」里的「发送资产」只接受 `0x` 开头的公开地址。向隐私地址转账要在「隐私账户」页面进行。

## 其他功能

- 同一组助记词可以生成 ETH、BTC、Solana 和 AEG 账户。
- 支持 Aegis 主网、Aegis 测试网，以及 Ethereum、BSC、Optimism、Arbitrum、Polygon、Avalanche、Solana、Bitcoin、Sui。
- 兑换、流动性、Aegis 订单簿、NFT 和法币买卖入口。
- 界面语言：中文、English、Français、日本語、한국어、Deutsch、العربية。

## 本地运行

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
```

- Android：`npm run build`，然后 `npx cap sync android`，再在 `android` 目录执行 `gradlew assembleRelease`。详见 [docs/BUILD_ANDROID_AND_EXTENSION.md](docs/BUILD_ANDROID_AND_EXTENSION.md)。
- 浏览器扩展：构建后加载 `extension` 目录。扩展向页面注入 `window.ethereum`。

## 参与

```bash
git clone https://github.com/simonaeg/aegis.git
```

默认分支是 `appAndroidIos`。

钱包界面和隐私操作的问题提交到 <https://github.com/simonaeg/aegis/issues>。隐私证明、隐私池合约和节点校验的问题提交到 <https://github.com/simonaeg/AEG/issues>。

修改代码请先 Fork，再提交 Pull Request。不要提交私钥、助记词或钱包口令。

联系：<admin@aegscan.com>
