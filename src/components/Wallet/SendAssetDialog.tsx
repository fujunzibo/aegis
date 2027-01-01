import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent } from '../ui/Dialog';
import { useTranslation } from 'react-i18next';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../../store';
import { Asset } from '../../types/auth';
import { updateAsset } from '../../store/slices/userSlice';
import sendAssetService from '../../services/sendAssetService';
import { nativeGasSymbol } from '../../utils/constants';
import { isAegisNetwork } from '../../services/aegisServiceFee';

interface SendAssetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedWallet: any;
}

const SendAssetDialog: React.FC<SendAssetDialogProps> = ({ 
  open, 
  onOpenChange, 
  selectedWallet 
}) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const assets = useSelector((state: RootState) => state.user.assets);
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

  // 调试信息（可选）
  // console.log('SendAssetDialog - assets:', assets);
  // console.log('SendAssetDialog - walletAssets:', walletAssets);
  // console.log('SendAssetDialog - availableAssets:', availableAssets);
  // console.log('SendAssetDialog - selectedWallet:', selectedWallet);

  // 重置表单
  useEffect(() => {
    if (open) {
      setSelectedAsset(null);
      setRecipientAddress('');
      setAmount('');
      setMemo('');
      setError('');
      setGasFee('0');
    }
  }, [open]);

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
    if (!selectedAsset) return;
    const isNative = !selectedAsset.contractAddress || selectedAsset.contractAddress === 'native';
    if (isNative && parseFloat(gasFee) > 0) {
      const feeMultiplier = isAegisNetwork(selectedAsset.network) ? 2.4 : 1.2;
      const max = parseFloat(selectedAsset.balance) - parseFloat(gasFee) * feeMultiplier;
      setAmount(max > 0 ? max.toFixed(Math.min(selectedAsset.decimals || 8, 8)) : '0');
      return;
    }
    setAmount(selectedAsset.balance);
  };

  // 估算 gas 费用
  const estimateGasFee = async () => {
    if (!selectedAsset) return;
    
    try {
      const fee = await sendAssetService.estimateGasFee(selectedAsset, amount);
      setGasFee(fee);
    } catch (error) {
      console.error('估算费用失败:', error);
      setGasFee('0.001'); // 默认费用
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset || !recipientAddress || !amount || !selectedWallet) {
      setError('请填写所有必填字段');
      return;
    }

    if (parseFloat(amount) <= 0) {
      setError('发送数量必须大于0');
      return;
    }

    if (parseFloat(amount) > parseFloat(selectedAsset.balance)) {
      setError('发送数量不能超过可用余额');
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
        alert(`资产发送成功！\n交易哈希: ${result.txHash}\n发送: ${amount} ${selectedAsset.symbol}\n到: ${recipientAddress}`);
        
        // 关闭对话框
        onOpenChange(false);
      } else {
        setError(result.error || '发送失败');
      }
      
    } catch (err) {
      setError(err instanceof Error ? err.message : '发送失败');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    if (!isLoading) {
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="w-full sm:w-[520px] max-w-full sm:max-w-lg">
        <div className="px-4 sm:px-6 pt-4 sm:pt-6 pb-4 sm:pb-6">
          <div className="text-lg font-semibold mb-4">
            {t('wallet.sendAsset')}{selectedAsset ? ` · ${selectedAsset.symbol} (${selectedAsset.network})` : ''}
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* 选择资产 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('wallet.selectAsset')}
              </label>
              <select
                value={selectedAsset ? `${selectedAsset.symbol}-${selectedAsset.network}` : ''}
                onChange={(e) => {
                  const [symbol, network] = e.target.value.split('-');
                  const asset = availableAssets.find(a => a.symbol === symbol && a.network === network);
                  if (asset) handleAssetSelect(asset);
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              >
                <option value="">{t('wallet.selectAssetPlaceholder')}</option>
                {availableAssets.map((asset, index) => (
                  <option key={index} value={`${asset.symbol}-${asset.network}`}>
                    {asset.symbol} ({asset.network}) - {parseFloat(asset.balance).toFixed(6)}
                  </option>
                ))}
              </select>
            </div>

            {/* 接收地址 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('wallet.recipientAddress')}
              </label>
              <input
                type="text"
                value={recipientAddress}
                onChange={(e) => setRecipientAddress(e.target.value)}
                placeholder={t('wallet.recipientAddressPlaceholder')}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            {/* 发送数量 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('wallet.amount')}
              </label>
              <div className="flex space-x-2">
                <input
                  type="number"
                  step="0.000001"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
                <button
                  type="button"
                  onClick={handleMaxAmount}
                  className="px-3 py-2 text-sm bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200"
                >
                  {t('wallet.max')}
                </button>
              </div>
              {selectedAsset && (
                <div className="text-xs text-gray-500 mt-1">
                  {t('wallet.availableBalance')}: {parseFloat(selectedAsset.balance).toFixed(6)} {selectedAsset.symbol}
                </div>
              )}
            </div>

            {/* 备注 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('wallet.memo')} ({t('common.optional')})
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder={t('wallet.memoPlaceholder')}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* 交易费用 */}
            {selectedAsset && gasFee !== '0' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t('wallet.gasFee')}
                </label>
                <div className="px-3 py-2 bg-gray-50 border border-gray-300 rounded-md text-sm text-gray-600">
                  {gasFee} {nativeGasSymbol(selectedAsset.network)}
                </div>
                {isAegisNetwork(selectedAsset.network) && (
                  <div className="mt-2 px-3 py-2 bg-gray-50 border border-gray-300 rounded-md text-sm text-gray-600">
                    {t('sendAsset.serviceFee') || '服务费'}: {gasFee} {nativeGasSymbol(selectedAsset.network)}
                  </div>
                )}
              </div>
            )}

            {/* 错误信息 */}
            {error && (
              <div className="text-red-500 text-sm">
                {error}
              </div>
            )}

            {/* 按钮 */}
            <div className="flex space-x-3 pt-4">
              <button
                type="button"
                onClick={handleClose}
                disabled={isLoading}
                className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={isLoading || !selectedAsset || !recipientAddress || !amount}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors disabled:opacity-50"
              >
                {isLoading ? t('wallet.sending') : t('wallet.send')}
              </button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SendAssetDialog;
