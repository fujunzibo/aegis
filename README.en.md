# Aegis Wallet

[中文](README.md) · [English](README.en.md) · [Français](README.fr.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [العربية](README.ar.md)

Aegis Wallet is the Android app and browser extension for the Aegis chain. It manages public assets and also provides a privacy account: after you deposit AEG into the privacy balance, you can send an amount to a privacy address or a public address.

The chain, contracts, and privacy proofs are at <https://github.com/simonaeg/AEG>. Public documentation is at <https://www.aegscan.com/docs/>.

## Privacy

Open **Privacy Account** in the wallet and enter the wallet password. The page shows the privacy address and the privacy balance.

- **Deposit**: move AEG from the public account into your own privacy balance.
- **Send**: enter the recipient's privacy address or public address, and the amount. The amount can be smaller than the current privacy balance. The remainder returns to your own privacy balance.
- **Refresh balance**: the wallet scans the privacy pool. Testnet and mainnet balances are separate.

Proofs are generated on this device and then sent to the privacy pool. View keys and spend keys are hidden by default. Only the privacy address is shared.

| Network | Network in the wallet | Privacy pool |
| --- | --- | --- |
| Testnet | Aegis Testnet | `0x375A96D51BA7e96628fF052c0b14a207806F93cd` |
| Mainnet | Aegis Mainnet | `0x2206632CE9899B9D85deDf4fD08033E0a7F6fD99` |

Steps: <https://www.aegscan.com/docs/#privacy>

**Send Asset** under Assets accepts only a public address that starts with `0x`. Transfers to a privacy address are made on the Privacy Account page.

## Other features

- One mnemonic can create ETH, BTC, Solana, and AEG accounts.
- Supported networks: Aegis Mainnet, Aegis Testnet, Ethereum, BSC, Optimism, Arbitrum, Polygon, Avalanche, Solana, Bitcoin, and Sui.
- Swap, liquidity, the Aegis order book, NFTs, and fiat buy and sell.
- Interface languages: 中文, English, Français, 日本語, 한국어, Deutsch, العربية.

## Run locally

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
```

- Android: run `npm run build`, then `npx cap sync android`, then `gradlew assembleRelease` in the `android` directory. See [docs/BUILD_ANDROID_AND_EXTENSION.md](docs/BUILD_ANDROID_AND_EXTENSION.md).
- Browser extension: after the build, load the `extension` directory. The extension injects `window.ethereum` into pages.

## Participate

```bash
git clone https://github.com/simonaeg/aegis.git
```

The default branch is `appAndroidIos`.

Wallet interface and privacy-operation issues go to <https://github.com/simonaeg/aegis/issues>. Privacy proofs, the privacy pool contract, and node verification issues go to <https://github.com/simonaeg/AEG/issues>.

Fork the repository before changing code, then open a pull request. Do not commit private keys, mnemonics, or wallet passwords.

Contact: <admin@aegscan.com>
