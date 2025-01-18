import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

interface FiatCurrency {
  code: string;
  name: string;
  symbol: string;
  rate: number;
}

interface CryptoCurrency {
  symbol: string;
  name: string;
  price: number;
}

const mockFiatCurrencies: FiatCurrency[] = [
  { code: 'CNY', name: '人民币', symbol: '¥', rate: 7.2 },
  { code: 'HKD', name: '港币', symbol: 'HK$', rate: 7.8 },
  { code: 'TWD', name: '新台币', symbol: 'NT$', rate: 31.5 },
  { code: 'USD', name: '美元', symbol: '$', rate: 1 },
  { code: 'GBP', name: '英镑', symbol: '£', rate: 0.79 },
  { code: 'EUR', name: '欧元', symbol: '€', rate: 0.92 },
  { code: 'AUD', name: '澳元', symbol: 'A$', rate: 1.52 },
  { code: 'NZD', name: '新西兰元', symbol: 'NZ$', rate: 1.64 },
  { code: 'JPY', name: '日元', symbol: '¥', rate: 148.5 }
];

const mockCryptoCurrencies: CryptoCurrency[] = [
  { symbol: 'BTC', name: 'Bitcoin', price: 45000 },
  { symbol: 'ETH', name: 'Ethereum', price: 3000 },
  { symbol: 'USDT', name: 'Tether', price: 1 },
  { symbol: 'BNB', name: 'BNB', price: 300 },
  { symbol: 'SOL', name: 'Solana', price: 100 },
  { symbol: 'XRP', name: 'Ripple', price: 0.5 }
];

const FiatExchange: React.FC = () => {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'buy' | 'sell'>('buy');
  const [selectedFiat, setSelectedFiat] = useState('');
  const [selectedCrypto, setSelectedCrypto] = useState('');
  const [amount, setAmount] = useState('');
  const [estimatedAmount, setEstimatedAmount] = useState('0');

  const calculateEstimatedAmount = () => {
    if (!selectedFiat || !selectedCrypto || !amount) {
      return '0';
    }

    const fiatCurrency = mockFiatCurrencies.find(c => c.code === selectedFiat);
    const cryptoCurrency = mockCryptoCurrencies.find(c => c.symbol === selectedCrypto);

    if (!fiatCurrency || !cryptoCurrency) {
      return '0';
    }

    if (mode === 'buy') {
      // 购买加密货币：法币金额 / 汇率 / 加密货币价格
      return ((parseFloat(amount) / fiatCurrency.rate) / cryptoCurrency.price).toFixed(8);
    } else {
      // 出售加密货币：加密货币数量 * 加密货币价格 * 汇率
      return (parseFloat(amount) * cryptoCurrency.price * fiatCurrency.rate).toFixed(2);
    }
  };

  useEffect(() => {
    setEstimatedAmount(calculateEstimatedAmount());
  }, [mode, selectedFiat, selectedCrypto, amount]);

  const getDisplayAmount = (amount: string, currency: string) => {
    const fiatCurrency = mockFiatCurrencies.find(c => c.code === currency);
    if (fiatCurrency) {
      return `${fiatCurrency.symbol}${amount}`;
    }
    return `${amount} ${currency}`;
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-sm p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-gray-900">
            {mode === 'buy' ? t('fiat.buyTitle') : t('fiat.sellTitle')}
          </h2>
          <div className="flex space-x-2">
            <button
              onClick={() => setMode('buy')}
              className={`px-4 py-2 rounded-md transition-colors ${
                mode === 'buy'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {t('fiat.buy')}
            </button>
            <button
              onClick={() => setMode('sell')}
              className={`px-4 py-2 rounded-md transition-colors ${
                mode === 'sell'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {t('fiat.sell')}
            </button>
          </div>
        </div>

        <form className="space-y-6">
          <div className="grid grid-cols-1 gap-6">
            {/* Fiat Currency Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700">
                {t('fiat.selectFiat')}
              </label>
              <select
                value={selectedFiat}
                onChange={(e) => setSelectedFiat(e.target.value)}
                className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
              >
                <option value="">{t('common.select')}</option>
                {mockFiatCurrencies.map((currency) => (
                  <option key={currency.code} value={currency.code}>
                    {currency.name} ({currency.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Cryptocurrency Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700">
                {t('fiat.selectCrypto')}
              </label>
              <select
                value={selectedCrypto}
                onChange={(e) => setSelectedCrypto(e.target.value)}
                className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
              >
                <option value="">{t('common.select')}</option>
                {mockCryptoCurrencies.map((currency) => (
                  <option key={currency.symbol} value={currency.symbol}>
                    {currency.name} ({currency.symbol})
                  </option>
                ))}
              </select>
            </div>

            {/* Amount Input */}
            <div>
              <label className="block text-sm font-medium text-gray-700">
                {mode === 'buy'
                  ? t('fiat.enterFiatAmount')
                  : t('fiat.enterCryptoAmount')}
              </label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="focus:ring-blue-500 focus:border-blue-500 block w-full pl-3 pr-12 sm:text-sm border-gray-300 rounded-md"
                  placeholder="0.00"
                  step="any"
                />
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                  <span className="text-gray-500 sm:text-sm">
                    {mode === 'buy'
                      ? selectedFiat
                      : selectedCrypto}
                  </span>
                </div>
              </div>
            </div>

            {/* Estimated Amount */}
            {selectedFiat && selectedCrypto && amount && (
              <div className="bg-gray-50 p-4 rounded-md space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">
                    {mode === 'buy'
                      ? t('fiat.estimatedCrypto')
                      : t('fiat.estimatedFiat')}
                  </span>
                  <span className="text-gray-900">
                    {mode === 'buy'
                      ? `${estimatedAmount} ${selectedCrypto}`
                      : getDisplayAmount(estimatedAmount, selectedFiat)}
                  </span>
                </div>
                {selectedFiat && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">当前汇率:</span>
                    <span className="text-gray-900">
                      1 USD = {mockFiatCurrencies.find(c => c.code === selectedFiat)?.rate} {selectedFiat}
                    </span>
                  </div>
                )}
                <div className="text-xs text-gray-500">
                  {t('fiat.rateDisclaimer')}
                </div>
              </div>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            disabled={!selectedFiat || !selectedCrypto || !amount}
          >
            {mode === 'buy' ? t('fiat.buyNow') : t('fiat.sellNow')}
          </button>
        </form>
      </div>
    </div>
  );
};

export default FiatExchange;