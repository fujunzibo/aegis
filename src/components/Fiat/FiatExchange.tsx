import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector, useDispatch } from 'react-redux';
import { Token } from '../../types/token';
import { DirectDexService } from '../../services/dex/DirectDexService';
import { RootState } from '../../store';
import { updateAsset } from '../../store/slices/userSlice';
import { SwapQuote } from '../../services/dex/IDexService';
import { QRCodeSVG } from 'qrcode.react';

interface FiatCurrency {
  code: string;
  name: string;
  symbol: string;
  rate: number;
}

type PaymentMethod = 'wechat' | 'alipay' | 'crypto';

interface QRCodePayment {
  qrCode: string;
  orderId: string;
  amount: string;
  currency: string;
  status: 'pending' | 'success' | 'failed';
}

type TransactionStatus = 'idle' | 'pending' | 'success' | 'error';

interface TransactionResult {
  status: TransactionStatus;
  hash?: string;
  message?: string;
}

// 支持的稳定币列表
const STABLECOINS = [
  {
    symbol: 'USDT',
    name: 'Tether USD',
    address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    decimals: 6,
    network: 'ETHEREUM'
  },
  {
    symbol: 'USDC',
    name: 'USD Coin',
    address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    decimals: 6,
    network: 'ETHEREUM'
  },
  {
    symbol: 'DAI',
    name: 'Dai Stablecoin',
    address: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
    decimals: 18,
    network: 'ETHEREUM'
  }
];

const FIAT_CURRENCIES: FiatCurrency[] = [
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

const FiatExchange: React.FC = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [selectedFiat, setSelectedFiat] = useState('');
  const [selectedStablecoin, setSelectedStablecoin] = useState('');
  const [amount, setAmount] = useState('');
  const [estimatedAmount, setEstimatedAmount] = useState('0');
  const [exchangeInfo, setExchangeInfo] = useState<SwapQuote | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('crypto');
  const [qrCodePayment, setQRCodePayment] = useState<QRCodePayment | null>(null);
  const [transactionStatus, setTransactionStatus] = useState<TransactionResult>({
    status: 'idle'
  });

  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const assets = useSelector((state: RootState) => state.user.assets);

  // Reset payment method when currency changes
  useEffect(() => {
    setPaymentMethod(selectedFiat === 'CNY' ? 'wechat' : 'crypto');
    setQRCodePayment(null);
  }, [selectedFiat]);

  // Monitor QR code payment status
  useEffect(() => {
    if (!qrCodePayment || qrCodePayment.status !== 'pending') return;

    const checkPaymentStatus = async () => {
      try {
        // Here you would implement the actual payment status check
        // For demo, we'll simulate a successful payment after 5 seconds
        await new Promise(resolve => setTimeout(resolve, 5000));
        
        setQRCodePayment(prev => prev ? { ...prev, status: 'success' } : null);
        handlePaymentSuccess();
      } catch (error) {
        console.error('支付检查失败:', error);
        setError(error instanceof Error ? error.message : '支付检查失败，请重试');
        setQRCodePayment(prev => prev ? { ...prev, status: 'failed' } : null);
      }
    };

    const interval = setInterval(checkPaymentStatus, 5000);
    return () => clearInterval(interval);
  }, [qrCodePayment]);

  // 计算兑换信息
  useEffect(() => {
    let isMounted = true;

    const calculateExchange = async () => {
      if (!selectedFiat || !selectedStablecoin || !amount || parseFloat(amount) <= 0) {
        if (isMounted) {
          setExchangeInfo(null);
        }
        return;
      }

      try {
        if (isMounted) {
          setIsCalculating(true);
          setError('');
        }

        const fiatCurrency = FIAT_CURRENCIES.find(c => c.code === selectedFiat);
        const stablecoin = STABLECOINS.find(c => c.symbol === selectedStablecoin);

        if (!fiatCurrency || !stablecoin) {
          throw new Error('无效的货币选择');
        }

        // 转换为USD金额
        const usdAmount = (parseFloat(amount) / fiatCurrency.rate).toString();

        // 创建Token对象
        const tokenOut = new Token(
          1,
          stablecoin.address,
          stablecoin.decimals,
          stablecoin.symbol,
          stablecoin.name
        );

        const dexService = DirectDexService.getInstance();
        const quote = await dexService.getQuote({
          tokenIn: {
            symbol: 'ETH',
            name: 'Ethereum',
            address: 'native',
            decimals: 18
          } as Token,
          tokenOut,
          amount: usdAmount,
          slippageTolerance: 0.5,
          fee: 3000
        });

        if (isMounted) {
          setExchangeInfo(quote);
          setEstimatedAmount(quote.estimatedAmount);
        }
      } catch (error) {
        console.error('计算兑换信息失败:', error);
        if (isMounted) {
          setError(error instanceof Error ? error.message : '计算兑换信息失败');
          setExchangeInfo(null);
        }
      } finally {
        if (isMounted) {
          setIsCalculating(false);
        }
      }
    };

    const debounceTimeout = setTimeout(calculateExchange, 500);

    return () => {
      isMounted = false;
      clearTimeout(debounceTimeout);
    };
  }, [selectedFiat, selectedStablecoin, amount]);

  const handlePaymentSuccess = async () => {
    if (!selectedFiat || !selectedStablecoin || !amount || !selectedWallet || !exchangeInfo) {
      return;
    }

    try {
      setError('');
      setTransactionStatus({ status: 'pending' });

      const stablecoin = STABLECOINS.find(c => c.symbol === selectedStablecoin);
      if (!stablecoin) {
        throw new Error('无效的稳定币选择');
      }

      const tokenOut = new Token(
        1,
        stablecoin.address,
        stablecoin.decimals,
        stablecoin.symbol,
        stablecoin.name
      );

      const dexService = DirectDexService.getInstance();
      
      const txHash = await dexService.executeTrade({
        tokenIn: {
          symbol: 'ETH',
          name: 'Ethereum',
          address: 'native',
          decimals: 18
        } as Token,
        tokenOut,
        amount: exchangeInfo.estimatedAmount,
        recipient: selectedWallet.address,
        slippageTolerance: 1.0,
        privateKey: selectedWallet.privateKey
      });

      // 更新用户资产
      const existingAsset = assets.find(
        asset => asset.symbol === stablecoin.symbol && asset.network === stablecoin.network
      );

      if (existingAsset) {
        const currentBalance = parseFloat(existingAsset.balance);
        const newAmount = parseFloat(exchangeInfo.estimatedAmount);
        dispatch(updateAsset({
          ...existingAsset,
          balance: (currentBalance + newAmount).toString()
        }));
      } else {
        dispatch(updateAsset({
          symbol: stablecoin.symbol,
          name: stablecoin.name,
          network: stablecoin.network,
          balance: exchangeInfo.estimatedAmount,
          price: '1',
          icon: `/icons/${stablecoin.symbol.toLowerCase()}.png`,
          contractAddress: stablecoin.address,
          decimals: stablecoin.decimals
        }));
      }

      setTransactionStatus({
        status: 'success',
        hash: txHash,
        message: '交易成功！'
      });

      // 重置表单
      setTimeout(() => {
        setAmount('');
        setSelectedStablecoin('');
        setTransactionStatus({ status: 'idle' });
        setQRCodePayment(null);
      }, 2000);

    } catch (error) {
      console.error('交易失败:', error);
      setError(error instanceof Error ? error.message : '交易失败');
      setTransactionStatus({
        status: 'error',
        message: error instanceof Error ? error.message : '交易失败'
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFiat || !selectedStablecoin || !amount || !selectedWallet || !exchangeInfo) {
      return;
    }

    try {
      setError('');
      
      if (selectedFiat === 'CNY' && paymentMethod !== 'crypto') {
        // Generate QR code for WeChat/Alipay payment
        const mockQRCode = `https://example.com/pay/${Date.now()}`;
        setQRCodePayment({
          qrCode: mockQRCode,
          orderId: Date.now().toString(),
          amount,
          currency: 'CNY',
          status: 'pending'
        });
        return;
      }

      // For non-CNY or crypto payment method
      await handlePaymentSuccess();
    } catch (error) {
      console.error('交易失败:', error);
      setError(error instanceof Error ? error.message : '交易失败');
      setTransactionStatus({
        status: 'error',
        message: error instanceof Error ? error.message : '交易失败'
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-sm p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-gray-900">
            {t('fiat.buyTitle')}
          </h2>
        </div>

        <form className="space-y-6" onSubmit={handleSubmit}>
          {/* Transaction Status */}
          {transactionStatus.status !== 'idle' && (
            <div className={`p-4 rounded-md ${
              transactionStatus.status === 'pending' ? 'bg-blue-50 text-blue-700' :
              transactionStatus.status === 'success' ? 'bg-green-50 text-green-700' :
              'bg-red-50 text-red-700'
            }`}>
              {transactionStatus.status === 'pending' && (
                <div className="flex items-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2"></div>
                  <span>交易处理中...</span>
                </div>
              )}
              {transactionStatus.status === 'success' && (
                <div className="flex items-center">
                  <svg className="h-4 w-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span>{transactionStatus.message}</span>
                  {transactionStatus.hash && (
                    <span className="ml-2 text-sm">
                      交易哈希: {transactionStatus.hash.slice(0, 6)}...{transactionStatus.hash.slice(-4)}
                    </span>
                  )}
                </div>
              )}
              {transactionStatus.status === 'error' && (
                <div className="flex items-center">
                  <svg className="h-4 w-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  <span>{transactionStatus.message}</span>
                </div>
              )}
            </div>
          )}

          {/* Error Display */}
          {error && (
            <div className="text-red-500 text-sm p-3 bg-red-50 rounded-md">
              {error}
            </div>
          )}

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
                {FIAT_CURRENCIES.map((currency) => (
                  <option key={currency.code} value={currency.code}>
                    {currency.name} ({currency.code})
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Method Selection for CNY */}
            {selectedFiat === 'CNY' && (
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  支付方式
                </label>
                <div className="mt-2 grid grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('wechat')}
                    className={`flex items-center justify-center px-4 py-2 border rounded-md ${
                      paymentMethod === 'wechat'
                        ? 'border-blue-500 text-blue-600 bg-blue-50'
                        : 'border-gray-300 text-gray-700'
                    }`}
                  >
                    <img src="/icons/wechat.svg" alt="WeChat" className="h-5 w-5 mr-2" />
                    微信支付
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('alipay')}
                    className={`flex items-center justify-center px-4 py-2 border rounded-md ${
                      paymentMethod === 'alipay'
                        ? 'border-blue-500 text-blue-600 bg-blue-50'
                        : 'border-gray-300 text-gray-700'
                    }`}
                  >
                    <img src="/icons/alipay.svg" alt="Alipay" className="h-5 w-5 mr-2" />
                    支付宝
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('crypto')}
                    className={`flex items-center justify-center px-4 py-2 border rounded-md ${
                      paymentMethod === 'crypto'
                        ? 'border-blue-500 text-blue-600 bg-blue-50'
                        : 'border-gray-300 text-gray-700'
                    }`}
                  >
                    <img src="/icons/eth.svg" alt="Crypto" className="h-5 w-5 mr-2" />
                    加密货币
                  </button>
                </div>
              </div>
            )}

            {/* QR Code Display */}
            {qrCodePayment && (
              <div className="bg-gray-50 p-4 rounded-md space-y-4">
                <div className="text-center">
                  <h3 className="text-lg font-medium text-gray-900">
                    {paymentMethod === 'wechat' ? '微信支付' : '支付宝'}扫码支付
                  </h3>
                  <p className="mt-1 text-sm text-gray-500">
                    请使用{paymentMethod === 'wechat' ? '微信' : '支付宝'}扫描二维码完成支付
                  </p>
                </div>
                <div className="flex justify-center">
                  <div className="p-4 bg-white rounded-lg">
                    <QRCodeSVG value={qrCodePayment.qrCode} size={200} />
                  </div>
                </div>
                <div className="text-center text-sm text-gray-500">
                  订单金额: {qrCodePayment.amount} {qrCodePayment.currency}
                </div>
                {qrCodePayment.status === 'pending' && (
                  <div className="flex items-center justify-center text-blue-600">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2"></div>
                    <span>等待支付...</span>
                  </div>
                )}
              </div>
            )}

            {/* Cryptocurrency Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700">
                {t('fiat.selectStablecoin')}
              </label>
              <select
                value={selectedStablecoin}
                onChange={(e) => setSelectedStablecoin(e.target.value)}
                className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
              >
                <option value="">{t('common.select')}</option>
                {STABLECOINS.map((coin) => (
                  <option key={coin.symbol} value={coin.symbol}>
                    {coin.name} ({coin.symbol})
                  </option>
                ))}
              </select>
            </div>

            {/* Amount Input */}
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
                  step="any"
                />
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                  <span className="text-gray-500 sm:text-sm">
                    {selectedFiat}
                  </span>
                </div>
              </div>
            </div>

            {/* Estimated Amount */}
            {exchangeInfo && selectedStablecoin && (
              <div className="bg-gray-50 p-4 rounded-md space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">
                    {t('fiat.estimatedStablecoin')}
                  </span>
                  <span className="text-gray-900">
                    {estimatedAmount} {selectedStablecoin}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">交易所:</span>
                  <span className="text-gray-900">{exchangeInfo.dexInfo.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Gas费用:</span>
                  <span className="text-gray-900">{exchangeInfo.gasFee} {exchangeInfo.gasFeeToken}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">当前汇率:</span>
                  <span className="text-gray-900">
                    1 USD = {FIAT_CURRENCIES.find(c => c.code === selectedFiat)?.rate} {selectedFiat}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">价格影响:</span>
                  <span className={`${
                    parseFloat(exchangeInfo.priceImpact.toString()) > 5 ? 'text-red-500' : 'text-gray-900'
                  }`}>
                    {exchangeInfo.priceImpact}%
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            disabled={!selectedFiat || !selectedStablecoin || !amount || isCalculating || 
                     transactionStatus.status === 'pending' || 
                     (qrCodePayment?.status === 'pending')}
          >
            {isCalculating ? '计算中...' : 
             transactionStatus.status === 'pending' ? '交易处理中...' :
             qrCodePayment?.status === 'pending' ? '等待支付完成...' :
             selectedFiat === 'CNY' && paymentMethod !== 'crypto' ? '生成支付二维码' : 
             t('fiat.buyNow')}
          </button>
        </form>
      </div>
    </div>
  );
};

export default FiatExchange;