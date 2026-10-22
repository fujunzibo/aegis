import React, { useEffect, useState, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { RootState } from '../../store';
import { getWallets } from '../../api/auth';
import { saveCurrentWallet } from '../../utils/storage';
// import { BrowserProvider, parseEther } from 'ethers';
import { setSelectedWallet } from '../../store/slices/userSlice';
import SendAssetDialog from './SendAssetDialog';

interface Wallet {
  name: string;
  address: string;
  privateKey: string;
}

// interface Asset {
//   symbol: string;
//   name: string;
//   balance: string;
//   contractAddress: string;
//   decimals: number;
// }

const WalletList: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useSelector((state: RootState) => state);
  const selectedWallet = user.selectedWallet;
  const dispatch = useDispatch();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  // const [assets, setAssets] = useState<Asset[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [showSendDialog, setShowSendDialog] = useState(false);
  const [selectedWalletForSend, setSelectedWalletForSend] = useState<Wallet | null>(null);

  // 加载钱包列表
  const loadWallets = useCallback(async () => {
    if (!user.username) return;
    
    setIsLoading(true);
    setError('');
    
    try {
      const walletList = await getWallets(user.username);
      setWallets(walletList);
      
      // 如果当前没有选中的钱包，选择第一个
      if (walletList.length > 0 && !selectedWallet) {
        dispatch(setSelectedWallet(walletList[0]));
        saveCurrentWallet(user.username, walletList[0]);
      }
    } catch (error) {
      console.error('加载钱包失败:', error);
      setError(t('errors.loadWalletsFailed') || 'Failed to load wallets');
    } finally {
      setIsLoading(false);
    }
  }, [user.username, selectedWallet, dispatch]);

  // 选择钱包
  const selectWallet = (wallet: Wallet) => {
    dispatch(setSelectedWallet(wallet));
    saveCurrentWallet(user.username!, wallet);
  };

  // 复制地址
  const copyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    // 这里可以添加一个提示
  };

  // 发送资产
  const sendAssets = (wallet: Wallet) => {
    setSelectedWalletForSend(wallet);
    setShowSendDialog(true);
  };

  useEffect(() => {
    loadWallets();
  }, [loadWallets]);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
          <p className="mt-2 text-gray-600">{t('common.loadingWallets')}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8">
        <div className="text-red-600 mb-4">{error}</div>
        <button
          onClick={loadWallets}
          className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
        >
          {t('common.retry')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold text-gray-800">{t('common.myWallets')}</h2>
        {/* <div className="text-sm text-gray-500">
          钱包信息从 users.json 文件加载
        </div> */}
      </div>

      {wallets.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <p>{t('common.noWallets')}</p>
          <p className="text-sm mt-2">{t('common.walletsWillLoad')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {wallets.map((wallet, index) => (
            <div
              key={index}
              className={`border rounded-lg p-4 ${
                selectedWallet?.address === wallet.address
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-base font-medium text-gray-800">
                      {wallet.name}
                    </h3>
                    {selectedWallet?.address === wallet.address && (
                      <span className="px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded">
                        {t('common.selected')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => selectWallet(wallet)}
                    className={`whitespace-nowrap px-3 py-1 text-sm rounded ${
                      selectedWallet?.address === wallet.address
                        ? 'bg-gray-300 text-gray-600 cursor-not-allowed'
                        : 'bg-blue-500 text-white hover:bg-blue-600'
                    }`}
                    disabled={selectedWallet?.address === wallet.address}
                  >
                    {selectedWallet?.address === wallet.address ? t('common.selected') : t('common.select')}
                  </button>
                  <button
                    onClick={() => copyAddress(wallet.address)}
                    className="whitespace-nowrap px-3 py-1 text-sm bg-gray-500 text-white rounded hover:bg-gray-600"
                  >
                    {t('common.copyAddress')}
                  </button>
                  <button
                    onClick={() => sendAssets(wallet)}
                    className="whitespace-nowrap px-3 py-1 text-sm bg-green-500 text-white rounded hover:bg-green-600"
                  >
                    {t('common.sendAsset')}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* <div className="text-center text-sm text-gray-500 mt-6">
        <p>创建和导入钱包功能已移除</p>
        <p>钱包信息从 users.json 文件中加载</p>
      </div> */}

      {/* 发送资产对话框 */}
      <SendAssetDialog
        open={showSendDialog}
        onOpenChange={setShowSendDialog}
        selectedWallet={selectedWalletForSend}
      />
    </div>
  );
};

export default WalletList;