import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import store, { RootState } from '../../store';
import { getWallets, deleteWallet, verifyPassword } from '../../api/auth';
import { loadCurrentWallet, saveCurrentWallet } from '../../utils/storage';
import { inferWalletNetwork, sameWalletAddress } from '../../utils/walletAddress';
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
  const [wallets, setWallets] = useState<Wallet[]>(() => user.wallets || []);
  // const [assets, setAssets] = useState<Asset[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [showSendDialog, setShowSendDialog] = useState(false);
  const [selectedWalletForSend, setSelectedWalletForSend] = useState<Wallet | null>(null);
  const [confirmIndex, setConfirmIndex] = useState<number | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState('');
  const copyToastTimer = useRef<number | null>(null);

  // 加载钱包列表
  const loadWallets = useCallback(async () => {
    if (!user.username) return;
    
    setIsLoading(true);
    setError('');
    
    try {
      const walletList = await getWallets(user.username);
      setWallets(walletList);
      dispatch(setUserWallets(walletList));
      
      const current = store.getState().user.selectedWallet;
      const saved = loadCurrentWallet(user.username);
      const preferred =
        (saved && walletList.find((wallet) => sameWalletAddress(wallet.address, saved.address))) ||
        (current && walletList.find((wallet) => sameWalletAddress(wallet.address, current.address))) ||
        walletList[0];
      if (preferred && !sameWalletAddress(current?.address, preferred.address)) {
        dispatch(setSelectedWallet(preferred));
      }
    } catch (error) {
      console.error('加载钱包失败:', error);
      const message = error instanceof Error ? error.message : '';
      if (/锁定|locked/i.test(message)) return;
      if ((store.getState().user.wallets || []).length > 0) return;
      setError(t('errors.loadWalletsFailed') || 'Failed to load wallets');
    } finally {
      setIsLoading(false);
    }
  }, [user.username, dispatch, t]);

  // 选择钱包
  const selectWallet = (wallet: Wallet) => {
    dispatch(setSelectedWallet(wallet));
    saveCurrentWallet(user.username!, wallet);
  };

  const showCopyToast = (message: string, address?: string) => {
    if (copyToastTimer.current) {
      window.clearTimeout(copyToastTimer.current);
    }
    setCopiedAddress(address || null);
    setCopyToast(message);
    copyToastTimer.current = window.setTimeout(() => {
      setCopiedAddress(null);
      setCopyToast('');
      copyToastTimer.current = null;
    }, 2000);
  };

  const copyAddress = async (address: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(address);
      } else {
        const input = document.createElement('textarea');
        input.value = address;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      showCopyToast(t('wallet.copied'), address);
    } catch (copyError) {
      console.error('复制地址失败:', copyError);
      showCopyToast(t('errors.copyFailed') || '复制失败');
    }
  };

  // 发送资产
  const sendAssets = (wallet: Wallet) => {
    setSelectedWalletForSend(wallet);
    setShowSendDialog(true);
  };

  const cancelDelete = () => {
    setConfirmIndex(null);
    setDeletePassword('');
    setDeleteError('');
  };

  const removeWallet = async (index: number) => {
    if (!user.username || deleting) return;
    if (!deletePassword) {
      setDeleteError(t('userOptions.enterPassphraseToDelete'));
      return;
    }
    setDeleting(true);
    setDeleteError('');
    try {
      await verifyPassword(user.username, deletePassword);
      const next = await deleteWallet(user.username, index);
      setWallets(next);
      dispatch(setUserWallets(next));
      const current = next.find((item) => item.address === selectedWallet?.address) || next[0] || null;
      saveCurrentWallet(user.username, current);
      setConfirmIndex(null);
      setDeletePassword('');
    } catch (deleteFailure) {
      console.error('删除钱包失败:', deleteFailure);
      const message = deleteFailure instanceof Error ? deleteFailure.message : '';
      const wrongPassword = message === 'Invalid credentials' || message === 'Invalid current password';
      setDeleteError(
        wrongPassword
          ? t('userOptions.wrongPassword')
          : (t('errors.deleteWalletFailed') || 'Failed to delete wallet')
      );
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (user.wallets?.length) setWallets(user.wallets);
  }, [user.wallets]);

  useEffect(() => {
    loadWallets();
  }, [loadWallets]);

  useEffect(() => {
    return () => {
      if (copyToastTimer.current) {
        window.clearTimeout(copyToastTimer.current);
      }
    };
  }, []);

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
      {copyToast && (
        <div
          role="status"
          className="fixed left-1/2 top-4 z-[200] -translate-x-1/2 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white shadow-lg"
        >
          {copyToast}
        </div>
      )}
      {deleteError && <div className="text-sm text-red-600">{deleteError}</div>}
      {wallets.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <p>{t('common.noWalletsCreateImport')}</p>
        </div>
      ) : (
        <div className="wallet-list-items space-y-3">
          {wallets.map((wallet, index) => {
            const isSelected = sameWalletAddress(wallet.address, selectedWallet?.address);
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
                  {(() => {
                    const network = inferWalletNetwork(wallet.address);
                    const label = network === 'BITCOIN' || network === 'SUI'
                      ? '仅收发'
                      : network === 'ETHEREUM' || network === 'SOLANA'
                        ? '可连接网站'
                        : '';
                    if (!label) return null;
                    return (
                      <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600">{label}</span>
                    );
                  })()}
                  {isSelected && (
                    <span className="wallet-selected-badge shrink-0 rounded bg-blue-100 px-1.5 py-0.5 text-[11px] text-blue-800">
                      {t('common.selected')}
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-mono text-xs text-gray-500">{shortAddress}</span>
              </div>
              <div className={`wallet-card-actions ${confirmIndex === index ? 'wallet-card-actions-confirm' : ''}`}>
                {confirmIndex === index ? (
                  <>
                    <input
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void removeWallet(index);
                      }}
                      className="wallet-delete-passphrase w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder={t('userOptions.enterPassphraseToDelete')}
                      autoComplete="current-password"
                      disabled={deleting}
                    />
                    <button
                      onClick={() => void removeWallet(index)}
                      disabled={deleting || !deletePassword}
                      className="rounded bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {t('common.confirmDeleteWallet')}
                    </button>
                    <button
                      onClick={cancelDelete}
                      disabled={deleting}
                      className="rounded bg-gray-100 text-gray-700 hover:bg-gray-200"
                    >
                      {t('common.cancel')}
                    </button>
                    {deleteError && (
                      <p className="w-full text-xs text-red-600">{deleteError}</p>
                    )}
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
                      className={`rounded text-white ${
                        copiedAddress === wallet.address
                          ? 'bg-green-600 hover:bg-green-600'
                          : 'bg-gray-500 hover:bg-gray-600'
                      }`}
                    >
                      {copiedAddress === wallet.address ? t('wallet.copied') : t('common.copyAddress')}
                    </button>
                    <button
                      onClick={() => sendAssets(wallet)}
                      className="rounded bg-green-500 text-white hover:bg-green-600"
                    >
                      {t('common.sendAsset')}
                    </button>
                    <button
                      onClick={() => {
                        setConfirmIndex(index);
                        setDeletePassword('');
                        setDeleteError('');
                      }}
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