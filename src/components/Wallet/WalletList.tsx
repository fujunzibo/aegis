import React, { useEffect, useState, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { RootState } from '../../store';
import { getWallets, deleteWallet } from '../../api/auth';
import { saveCurrentWallet } from '../../utils/storage';
// import { BrowserProvider, parseEther } from 'ethers';
import { setSelectedWallet, setWallets as setUserWallets } from '../../store/slices/userSlice';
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
  const [confirmIndex, setConfirmIndex] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // 加载钱包列表
  const loadWallets = useCallback(async () => {
    if (!user.username) return;
    
    setIsLoading(true);
    setError('');
    
    try {
      const walletList = await getWallets(user.username);
      setWallets(walletList);
      dispatch(setUserWallets(walletList));
      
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

  const removeWallet = async (index: number) => {
    if (!user.username || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const next = await deleteWallet(user.username, index);
      setWallets(next);
      dispatch(setUserWallets(next));
      const current = next.find((item) => item.address === selectedWallet?.address) || next[0] || null;
      saveCurrentWallet(user.username, current);
      setConfirmIndex(null);
    } catch (deleteFailure) {
      console.error('删除钱包失败:', deleteFailure);
      setDeleteError(t('errors.deleteWalletFailed') || 'Failed to delete wallet');
    } finally {
      setDeleting(false);
    }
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
    <div className="wallet-list space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="wallet-list-heading text-xl font-semibold text-gray-800">{t('common.myWallets')}</h2>
        {/* <div className="text-sm text-gray-500">
          钱包信息从 users.json 文件加载
        </div> */}
      </div>

      {deleteError && <div className="text-sm text-red-600">{deleteError}</div>}
      {wallets.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <p>{t('common.noWallets')}</p>
          <p className="text-sm mt-2">{t('common.walletsWillLoad')}</p>
        </div>
      ) : (
        <div className="wallet-list-items space-y-3">
          {wallets.map((wallet, index) => {
            const selectedIndex = wallets.findIndex((item) => item.address === selectedWallet?.address);
            const isSelected = index === selectedIndex;
            const shortAddress = wallet.address.length > 12
              ? `${wallet.address.slice(0, 6)}...${wallet.address.slice(-4)}`
              : wallet.address;
            return (
            <div
              key={`${wallet.address}-${index}`}
              className={`wallet-card border rounded-lg p-3 ${
                isSelected
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="wallet-card-head flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <h3 className="wallet-name truncate text-sm font-medium text-gray-800">
                    {wallet.name}
                  </h3>
                  {isSelected && (
                    <span className="wallet-selected-badge shrink-0 rounded bg-blue-100 px-1.5 py-0.5 text-[11px] text-blue-800">
                      {t('common.selected')}
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-mono text-xs text-gray-500">{shortAddress}</span>
              </div>
              <div className="wallet-card-actions">
                {confirmIndex === index ? (
                  <>
                    <button
                      onClick={() => removeWallet(index)}
                      disabled={deleting}
                      className="rounded bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {t('common.confirmDeleteWallet')}
                    </button>
                    <button
                      onClick={() => setConfirmIndex(null)}
                      disabled={deleting}
                      className="rounded bg-gray-100 text-gray-700 hover:bg-gray-200"
                    >
                      {t('common.cancel')}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => selectWallet(wallet)}
                      className={`rounded ${
                        isSelected
                          ? 'bg-gray-300 text-gray-600 cursor-not-allowed'
                          : 'bg-blue-500 text-white hover:bg-blue-600'
                      }`}
                      disabled={isSelected}
                    >
                      {isSelected ? t('common.selected') : t('common.select')}
                    </button>
                    <button
                      onClick={() => copyAddress(wallet.address)}
                      className="rounded bg-gray-500 text-white hover:bg-gray-600"
                    >
                      {t('common.copyAddress')}
                    </button>
                    <button
                      onClick={() => sendAssets(wallet)}
                      className="rounded bg-green-500 text-white hover:bg-green-600"
                    >
                      {t('common.sendAsset')}
                    </button>
                    <button
                      onClick={() => setConfirmIndex(index)}
                      className="rounded border border-red-200 bg-white text-red-600 hover:bg-red-50"
                    >
                      {t('common.deleteWallet')}
                    </button>
                  </>
                )}
              </div>
            </div>
            );
          })}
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