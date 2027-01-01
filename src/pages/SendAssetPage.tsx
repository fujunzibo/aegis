import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../store';
import { Asset } from '../types/auth';
import { updateAsset } from '../store/slices/userSlice';
import sendAssetService from '../services/sendAssetService';
import { nativeGasSymbol } from '../utils/constants';
import { isAegisNetwork } from '../services/aegisServiceFee';

const SendAssetPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const assets = useSelector((state: RootState) => state.user.assets);
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [recipientAddress, setRecipientAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [gasFee, setGasFee] = useState('0');

  // 获取当前钱包的资产 - 只显示选中钱包的资产
  const walletAssets = assets.filter(asset => {
    const balance = parseFloat(asset.balance || '0');
    const isCurrentWallet = !selectedWallet || !asset.walletAddress || asset.walletAddress === selectedWallet.address;
    return balance > 0 && isCurrentWallet; // 只显示有余额且属于当前钱包的资产
  });

  // 只显示真实的钱包资产，不添加测试资产
  const availableAssets = walletAssets;

  // 重置表单
  useEffect(() => {
    setSelectedAsset(null);
    setRecipientAddress('');
    setAmount('');
    setMemo('');
    setError('');
    setGasFee('0');
  }, []);

  // 当选择资产时，估算费用
  useEffect(() => {
    if (selectedAsset && amount && parseFloat(amount) > 0) {
      estimateGasFee();
    }
  }, [selectedAsset, amount]);

  const handleAssetSelect = (asset: Asset) => {
    setSelectedAsset(asset);
    setAmount('');
  };

  const handleMaxAmount = () => {
    if (selectedAsset) {
      const networkFee = parseFloat(gasFee);
      const serviceFee = isAegisNetwork(selectedAsset.network) ? networkFee : 0;
      const maxAmount = parseFloat(selectedAsset.balance) - networkFee - serviceFee;
      setAmount(Math.max(0, maxAmount).toString());
    }
  };

  const estimateGasFee = async () => {
    if (!selectedAsset || !amount) return;
    
    try {
      // 模拟费用估算
      const fee = selectedAsset.network === 'ETHEREUM' ? '0.005' : '0.001';
      setGasFee(fee);
    } catch (error) {
      console.error('估算费用失败:', error);
      setGasFee('0.001'); // 默认费用
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !recipientAddress || !amount || !selectedWallet) {
      setError(t('errors.fillAllRequiredFields') || 'Please fill all required fields');
      return;
    }

    if (parseFloat(amount) <= 0) {
      setError(t('errors.amountMustBeGreaterThanZero') || 'Amount must be greater than 0');
      return;
    }

    if (parseFloat(amount) > parseFloat(selectedAsset.balance)) {
      setError(t('errors.amountExceedsBalance') || 'Amount exceeds available balance');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      // 使用真正的发送服务
      const result = await sendAssetService.sendAsset({
        asset: selectedAsset,
        recipientAddress,
        amount,
        memo,
        privateKey: selectedWallet.privateKey,
        fromAddress: selectedWallet.address
      });

      if (result.success) {
        // 更新本地资产余额
        const newBalance = (parseFloat(selectedAsset.balance) - parseFloat(amount)).toString();
        dispatch(updateAsset({
          ...selectedAsset,
          balance: newBalance
        }));

        // 显示成功消息
        alert(t('sendAsset.successMessage', { 
          txHash: result.txHash, 
          amount, 
          symbol: selectedAsset.symbol, 
          address: recipientAddress 
        }) || `Asset sent successfully!\nTransaction Hash: ${result.txHash}\nSent: ${amount} ${selectedAsset.symbol}\nTo: ${recipientAddress}`);
        
        // 重置表单
        setSelectedAsset(null);
        setRecipientAddress('');
        setAmount('');
        setMemo('');
        setGasFee('0');
      } else {
        setError(result.error || t('errors.sendFailed') || 'Send failed');
      }
      
    } catch (err) {
      setError(err instanceof Error ? err.message : (t('errors.sendFailed') || 'Send failed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* 导航栏 */}
      <nav className="app-header bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <button
                onClick={() => navigate('/app')}
                className="flex items-center text-gray-600 hover:text-gray-900 mr-4"
              >
                <svg className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                {t('common.back')}
              </button>
              <h1 className="text-xl font-bold text-gray-900">{t('sendAsset.title') || t('common.sendAsset')}</h1>
            </div>
          </div>
        </div>
      </nav>

      {/* 主要内容区域 */}
      <main className="max-w-2xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          <div className="bg-white rounded-lg shadow-lg p-6">
            {/* 页面标题 */}
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-2">{t('sendAsset.title') || t('common.sendAsset')}</h2>
              <p className="text-gray-600">
                {t('sendAsset.description') || 'Securely and quickly send your digital assets to any address'}
              </p>
            </div>

            {/* 发送表单 */}
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* 选择资产 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t('sendAsset.selectAsset') || t('wallet.selectAsset')}
                </label>
                {availableAssets.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <p>{t('sendAsset.noAssetsAvailable') || 'No assets available'}</p>
                    <p className="text-sm mt-2">{t('sendAsset.noAssetsToSend') || "You don't have any assets in your wallet to send"}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3">
                    {availableAssets.map((asset) => (
                      <div
                        key={`${asset.symbol}-${asset.network}`}
                        onClick={() => handleAssetSelect(asset)}
                        className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                          selectedAsset?.symbol === asset.symbol && selectedAsset?.network === asset.network
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                              <span className="text-sm font-semibold text-gray-600">
                                {asset.symbol.charAt(0)}
                              </span>
                            </div>
                            <div>
                              <div className="font-semibold text-gray-900">{asset.symbol}</div>
                              <div className="text-sm text-gray-500">{asset.name}</div>
                              <div className="text-xs text-gray-400">{asset.network}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold text-gray-900">{asset.balance}</div>
                            <div className="text-sm text-gray-500">{t('sendAsset.availableBalance') || t('wallet.availableBalance')}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 接收地址 */}
              <div>
                <label htmlFor="recipientAddress" className="block text-sm font-medium text-gray-700 mb-2">
                  {t('sendAsset.recipientAddress') || t('wallet.recipientAddress')}
                </label>
                <input
                  type="text"
                  id="recipientAddress"
                  value={recipientAddress}
                  onChange={(e) => setRecipientAddress(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder={t('sendAsset.recipientAddressPlaceholder') || t('wallet.recipientAddressPlaceholder')}
                  required
                />
              </div>

              {/* 发送数量 */}
              <div>
                <label htmlFor="amount" className="block text-sm font-medium text-gray-700 mb-2">
                  {t('sendAsset.amount') || t('wallet.amount')}
                </label>
                <div className="flex space-x-2">
                  <input
                    type="number"
                    id="amount"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    step="0.000001"
                    min="0"
                    className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder={t('sendAsset.amountPlaceholder') || 'Enter amount'}
                    required
                  />
                  <button
                    type="button"
                    onClick={handleMaxAmount}
                    className="px-4 py-3 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors"
                  >
                    {t('sendAsset.max') || t('wallet.max')}
                  </button>
                </div>
                {selectedAsset && (
                  <div className="mt-2 text-sm text-gray-500">
                    {t('sendAsset.availableBalance') || t('wallet.availableBalance')}: {selectedAsset.balance} {selectedAsset.symbol}
                  </div>
                )}
              </div>

              {/* 备注（可选） */}
              <div>
                <label htmlFor="memo" className="block text-sm font-medium text-gray-700 mb-2">
                  {t('sendAsset.memo') || t('wallet.memo')}
                </label>
                <input
                  type="text"
                  id="memo"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder={t('sendAsset.memoPlaceholder') || t('wallet.memoPlaceholder')}
                />
              </div>

              {/* 费用信息 */}
              {selectedAsset && amount && parseFloat(amount) > 0 && (
                <div className="bg-gray-50 p-4 rounded-lg">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm text-gray-600">{t('sendAsset.gasFee') || t('wallet.gasFee')}</span>
                    <span className="text-sm font-semibold text-gray-900">{gasFee} {nativeGasSymbol(selectedAsset.network)}</span>
                  </div>
                  {isAegisNetwork(selectedAsset.network) && (
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-sm text-gray-600">{t('sendAsset.serviceFee') || '服务费'}</span>
                      <span className="text-sm font-semibold text-gray-900">{gasFee} {nativeGasSymbol(selectedAsset.network)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">{t('sendAsset.total') || t('exchange.total')}</span>
                    <span className="text-sm font-semibold text-gray-900">
                      {parseFloat(amount) + parseFloat(gasFee) + (isAegisNetwork(selectedAsset.network) ? parseFloat(gasFee) : 0)} {selectedAsset.symbol}
                    </span>
                  </div>
                </div>
              )}

              {/* 错误信息 */}
              {error && (
                <div className="bg-red-100 border border-red-300 text-red-700 px-4 py-3 rounded-lg">
                  {error}
                </div>
              )}

              {/* 提交按钮 */}
              <button
                type="submit"
                disabled={isLoading || !selectedAsset || !recipientAddress || !amount}
                className="w-full py-3 px-4 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isLoading ? (
                  <div className="flex items-center justify-center">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                    {t('sendAsset.sending') || t('wallet.sending')}
                  </div>
                ) : (
                  t('sendAsset.send') || t('common.sendAsset')
                )}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
};

export default SendAssetPage;
