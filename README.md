# Web3 Wallet

A comprehensive Web3 wallet application with support for multiple cryptocurrencies, fiat currencies, and various trading features.

## Features

- **Authentication**
  - User registration and login
  - Multiple wallet support per user
  - Secure wallet creation and management

- **Assets Management**
  - View all cryptocurrency holdings
  - Real-time market value updates
  - Total portfolio value calculation

- **Exchange**
  - Cryptocurrency trading
  - Integration with Uniswap liquidity pools
  - Real-time exchange rates
  - 0.1% transaction fee system

- **Market Data**
  - Real-time price charts
  - Multiple timeframe options (1W, 1D, 1H, 15M, 5M, 1M, 5S, 1S)
  - Market pair watchlist
  - Trading volume information

- **Fiat Integration**
  - Buy/Sell cryptocurrencies with fiat
  - Support for multiple currencies (CNY, HKD, TWD, etc.)
  - Multiple payment methods (Visa, Mastercard, UnionPay, Bank Transfer)

- **Multilingual Support**
  - English
  - Chinese (中文)
  - Japanese (日本語)

## Technical Stack

- React with TypeScript
- Vite for build tooling
- Redux Toolkit for state management
- Web3.js for blockchain interaction
- Uniswap SDK for DEX integration
- TailwindCSS for styling
- i18next for internationalization
- Chart.js for market data visualization

## 构建形态

- **独立 Android App**：`npm run build` → `npx cap sync android` → 用 Android Studio 或 `./gradlew assembleRelease` 打包。详见 [docs/BUILD_ANDROID_AND_EXTENSION.md](docs/BUILD_ANDROID_AND_EXTENSION.md)。
- **浏览器扩展（类似 MetaMask）**：在 Chrome 中加载项目下的 `extension` 文件夹即可；扩展向页面注入 `window.ethereum` / `window.wallet51`，供其他 Web3 项目做身份验证与连接钱包。详见 [docs/BUILD_ANDROID_AND_EXTENSION.md](docs/BUILD_ANDROID_AND_EXTENSION.md)。

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the development server:
   ```bash
   npm run dev
   ```

3. Build for production:
   ```bash
   npm run build
   ```

## Project Structure

```
src/
├── components/           # React components
│   ├── Auth/            # Authentication components
│   ├── Assets/          # Asset management components
│   ├── Exchange/        # Trading components
│   ├── Market/          # Market data components
│   └── Fiat/            # Fiat currency components
├── store/               # Redux store configuration
│   └── slices/          # Redux slices for state management
├── i18n/                # Internationalization
│   └── locales/         # Translation files
├── utils/               # Utility functions
└── App.tsx              # Main application component
```

## Security Considerations

- Wallet private keys are encrypted and stored securely
- All transactions require user confirmation
- Integration with secure payment providers for fiat transactions
- Regular security audits and updates

## License

MIT License
