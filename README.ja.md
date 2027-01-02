# Aegis ウォレット

[中文](README.md) · [English](README.en.md) · [Français](README.fr.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [العربية](README.ar.md)

Aegis ウォレットは、Aegis チェーンの Android アプリとブラウザ拡張機能です。公開資産を管理し、プライバシーアカウントも提供します。AEG をプライバシー残高に預けたあと、金額を指定してプライバシーアドレスまたは公開アドレスへ送れます。

チェーン、コントラクト、プライバシー証明は <https://github.com/simonaeg/AEG> にあります。公開ドキュメントは <https://www.aegscan.com/docs/> です。

## プライバシー機能

ウォレットで「プライバシーアカウント」を開き、ウォレットのパスワードを入力します。ページにはプライバシーアドレスとプライバシー残高が表示されます。

- **預入**：公開アカウントの AEG を自分のプライバシー残高へ移します。
- **送金**：相手のプライバシーアドレスまたは公開アドレスと、金額を入力します。金額は現在のプライバシー残高より小さくできます。残額は自分のプライバシー残高に戻ります。
- **残高を更新**：ウォレットがプライバシプールを走査します。テストネットとメインネットの残高は分かれています。

証明はこの端末で生成され、その後プライバシプールへ送られます。閲覧鍵と支出鍵は初期状態では表示されません。外部に渡すのはプライバシーアドレスだけです。

| ネットワーク | ウォレット内のネットワーク | プライバシプール |
| --- | --- | --- |
| テストネット | Aegis テストネット | `0x375A96D51BA7e96628fF052c0b14a207806F93cd` |
| メインネット | Aegis メインネット | `0x2206632CE9899B9D85deDf4fD08033E0a7F6fD99` |

手順：<https://www.aegscan.com/docs/#privacy>

「資産」の「資産を送る」は、`0x` で始まる公開アドレスだけを受け付けます。プライバシーアドレスへの送金は「プライバシーアカウント」ページで行います。

## その他の機能

- 1 つのニーモニックから ETH、BTC、Solana、AEG のアカウントを作成できます。
- 対応ネットワーク：Aegis メインネット、Aegis テストネット、Ethereum、BSC、Optimism、Arbitrum、Polygon、Avalanche、Solana、Bitcoin、Sui。
- 交換、流動性、Aegis オーダーブック、NFT、法定通貨の売買。
- 画面の言語：中文、English、Français、日本語、한국어、Deutsch、العربية。

## ローカルで実行

```bash
npm install
npm run dev
```

本番ビルド：

```bash
npm run build
```

- Android：`npm run build` のあと `npx cap sync android` を実行し、`android` ディレクトリで `gradlew assembleRelease` を実行します。詳細は [docs/BUILD_ANDROID_AND_EXTENSION.md](docs/BUILD_ANDROID_AND_EXTENSION.md) を参照してください。
- ブラウザ拡張機能：ビルド後に `extension` ディレクトリを読み込みます。拡張機能はページに `window.ethereum` を注入します。

## 参加する

```bash
git clone https://github.com/simonaeg/aegis.git
```

デフォルトブランチは `appAndroidIos` です。

ウォレット画面とプライバシー操作の問題は <https://github.com/simonaeg/aegis/issues> へ送ってください。プライバシー証明、プライバシプールのコントラクト、ノード検証の問題は <https://github.com/simonaeg/AEG/issues> へ送ってください。

コードを変更する前にリポジトリを Fork し、その後 Pull Request を作成してください。秘密鍵、ニーモニック、ウォレットのパスワードはコミットしないでください。

連絡先：<admin@aegscan.com>
