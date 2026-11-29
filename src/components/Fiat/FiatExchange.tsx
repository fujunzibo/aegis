import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { createOnramperWidget } from '../../services/onramper';
import { inferWalletNetwork } from '../../utils/walletAddress';

interface FiatCurrency {
  code: string;
  name: string;
  symbol: string;
}

type LocalPaymentMethod = 'wechat' | 'alipay' | 'other';

const BUYABLE_ASSETS = [
  { symbol: 'ETH', name: 'Ethereum', network: 'ETHEREUM' },
  { symbol: 'BTC', name: 'Bitcoin', network: 'BITCOIN' },
  { symbol: 'SOL', name: 'Solana', network: 'SOLANA' },
  { symbol: 'USDT', name: 'Tether USD', network: 'ETHEREUM' },
  { symbol: 'USDC', name: 'USD Coin', network: 'ETHEREUM' },
  { symbol: 'DAI', name: 'Dai Stablecoin', network: 'ETHEREUM' }
];

const FIAT_CURRENCIES: FiatCurrency[] = [
  { code: 'CNY', name: '人民币', symbol: '¥' },
  { code: 'HKD', name: '港币', symbol: 'HK$' },
  { code: 'TWD', name: '新台币', symbol: 'NT$' },
  { code: 'USD', name: '美元', symbol: '$' },
  { code: 'GBP', name: '英镑', symbol: '£' },
  { code: 'EUR', name: '欧元', symbol: '€' },
  { code: 'AUD', name: '澳元', symbol: 'A$' },
  { code: 'NZD', name: '新西兰元', symbol: 'NZ$' },
  { code: 'JPY', name: '日元', symbol: '¥' }
];

// Onramper 的支付方式编号。微信支付不在该列表中，不能传一个不存在的编号。
const ONRAMPER_PAYMENT_METHOD: Partial<Record<LocalPaymentMethod, string>> = {
  alipay: 'alipay'
};

const FiatExchange: React.FC = () => {
  const { t } = useTranslation();
  const [selectedFiat, setSelectedFiat] = useState('CNY');
  const [selectedAsset, setSelectedAsset] = useState('ETH');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<LocalPaymentMethod>('alipay');
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(false);
  const [widgetUrl, setWidgetUrl] = useState('');
  const [addressLocked, setAddressLocked] = useState(false);

  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const wallets = useSelector((state: RootState) => state.user.wallets);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFiat || !selectedAsset || !amount) return;

    try {
      setError('');
      setOpening(true);
      const asset = BUYABLE_ASSETS.find((item) => item.symbol === selectedAsset);
      if (!asset) throw new Error('请选择要购买的代币');
      const receiveNetwork = asset.network === 'BITCOIN' ? 'BITCOIN' : asset.network === 'SOLANA' ? 'SOLANA' : 'ETHEREUM';
      const receiveWallet = wallets.find((wallet) => inferWalletNetwork(wallet.address) === receiveNetwork)
        || (inferWalletNetwork(selectedWallet?.address) === receiveNetwork ? selectedWallet : null);
      if (!receiveWallet?.address) {
        throw new Error('请先准备这个网络的收款地址');
      }
      const networkWallets = wallets.flatMap((wallet) => {
        const kind = inferWalletNetwork(wallet.address);
        if (kind === 'ETHEREUM') return [`ETHEREUM:${wallet.address}`];
        if (kind === 'BITCOIN') return [`BITCOIN:${wallet.address}`];
        if (kind === 'SOLANA') return [`SOLANA:${wallet.address}`];
        return [];
      });
      const fields: Record<string, string> = {
        mode: 'buy',
        defaultFiat: selectedFiat,
        defaultAmount: amount,
        defaultCrypto: selectedAsset,
        onlyFiats: FIAT_CURRENCIES.map((item) => item.code).join(','),
        networkWallets: networkWallets.join(','),
        enableCountrySelector: 'true'
      };
      const onramperMethod = ONRAMPER_PAYMENT_METHOD[paymentMethod];
      if (onramperMethod) fields.defaultPaymentMethod = onramperMethod;
      const result = await createOnramperWidget(fields);
      setAddressLocked(result.addressLocked);
      setWidgetUrl(result.url);
    } catch (submitError) {
      setWidgetUrl('');
      const message = submitError instanceof Error ? submitError.message : '无法打开购买页';
      setError(message === 'Failed to fetch' ? '购买页没有连上支付服务' : message);
    } finally {
      setOpening(false);
    }
  };

  const methodHint = paymentMethod === 'alipay'
    ? t('fiat.alipayHint')
    : paymentMethod === 'wechat'
      ? t('fiat.wechatHint')
      : '';

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-sm p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-6">
          {t('fiat.buyTitle')}
        </h2>

        <form className="space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="text-red-500 text-sm p-3 bg-red-50 rounded-md">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700">
              {t('fiat.paymentMethod')}
            </label>
            <div className="mt-2 grid grid-cols-3 gap-3">
              {([
                ['wechat', t('fiat.wechat')],
                ['alipay', t('fiat.alipay')],
                ['other', t('fiat.other')]
              ] as Array<[LocalPaymentMethod, string]>).map(([method, label]) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`px-3 py-2 border rounded-md text-sm ${
                    paymentMethod === method
                      ? 'border-blue-500 text-blue-600 bg-blue-50'
                      : 'border-gray-300 text-gray-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              {t('fiat.selectFiat')}
            </label>
            <select
              value={selectedFiat}
              onChange={(e) => setSelectedFiat(e.target.value)}
              className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
            >
              {FIAT_CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.name} ({currency.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              {t('fiat.selectStablecoin')}
            </label>
            <select
              value={selectedAsset}
              onChange={(e) => setSelectedAsset(e.target.value)}
              className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
            >
              {BUYABLE_ASSETS.map((coin) => (
                <option key={coin.symbol} value={coin.symbol}>
                  {coin.name} ({coin.symbol})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">
              {t('fiat.enterFiatAmount')}
            </label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="focus:ring-blue-500 focus:border-blue-500 block w-full pl-3 pr-12 sm:text-sm border-gray-300 rounded-md"
                placeholder="0.00"
                min="0"
                step="any"
              />
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                <span className="text-gray-500 sm:text-sm">{selectedFiat}</span>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
            disabled={!selectedFiat || !selectedAsset || !amount || opening}
          >
            {opening ? '...' : t('fiat.buyNow')}
          </button>
          <p className="text-sm text-gray-500">
            {methodHint ? `${methodHint} ` : ''}
            {t('fiat.checkoutHint')}
            {widgetUrl && !addressLocked ? ` ${t('fiat.addressCheck')}` : ''}
          </p>
        </form>
        {widgetUrl && (
          <iframe
            title="Onramper"
            src={widgetUrl}
            className="mt-6 h-[640px] w-full rounded-lg border border-gray-200"
            allow="accelerometer; autoplay; camera; gyroscope; payment"
          />
        )}
      </div>
    </div>
  );
};

export default FiatExchange;
