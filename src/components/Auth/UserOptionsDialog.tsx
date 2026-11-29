import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RootState } from '../../store';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { changePassword, deleteAccount, getMnemonic, verifyPassword } from '../../api/auth';
import { lockWallet, logout } from '../../store/slices/userSlice';
import { isInExtension, lockExtensionWallet } from '../../api/extensionApiBridge';
import { clearWallets } from '../../store/slices/walletSlice';
import { saveCurrentWallet } from '../../utils/storage';
import { sameWalletAddress, inferWalletNetwork } from '../../utils/walletAddress';
import { generateWalletsFromMnemonic } from '../../utils/mnemonic';
import { formatSolanaPrivateKeyForDisplay } from '../../services/solanaWalletService';

type Props = {
  isOpen: boolean;
  onClose: () => void;
};

function UserOptionsDialog({ isOpen, onClose }: Props) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [mode, setMode] = useState('menu');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [mnemonic, setMnemonic] = useState('');
  const username = useSelector((state: RootState) => state.user.username);
  const selectedFromStore = useSelector((state: RootState) => state.user.selectedWallet);
  const wallets = useSelector((state: RootState) => state.user.wallets);
  const selectedWallet =
    wallets.find((wallet) => sameWalletAddress(wallet.address, selectedFromStore?.address)) ||
    selectedFromStore;
  const displayPrivateKey = selectedWallet?.privateKey
    ? (inferWalletNetwork(selectedWallet.address) === 'SOLANA'
      ? formatSolanaPrivateKeyForDisplay(selectedWallet.privateKey)
      : selectedWallet.privateKey)
    : '';

  useEffect(() => {
    if (isOpen) return;
    setMode('menu');
    setCurrentPassword('');
    setMnemonic('');
    setError('');
    setSuccess('');
  }, [isOpen]);

  const handlePasswordChange = async () => {
    if (!username) return;
    if (newPassword !== confirmPassword) {
      setError(t('userOptions.passwordMismatch') || 'New password and confirm password do not match');
      return;
    }
    setError('');
    setSuccess('');
    setIsLoading(true);

    try {
      await changePassword(username, currentPassword, newPassword);
      setSuccess(t('userOptions.passwordChangeSuccess') || 'Password changed successfully');
      setNewPassword('');
      setConfirmPassword('');
      setCurrentPassword('');
      setTimeout(() => {
        setMode('menu');
        setSuccess('');
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : (t('userOptions.passwordChangeFailed') || 'Failed to change password'));
    } finally {
      setIsLoading(false);
    }
  };

  const renderMenu = () => (
    <div>
      <DialogHeader>
        <DialogTitle>{t('userOptions.title') || 'User Options'}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4 p-4">
        <Button
          onClick={() => setMode('password')}
          className="w-full justify-start"
          variant="outline"
        >
          {t('userOptions.changePassword') || 'Change Password'}
        </Button>
        <Button
          onClick={() => {
            setError('');
            setCurrentPassword('');
            setMode('privateKey');
          }}
          className="w-full justify-start"
          variant="outline"
          disabled={!selectedWallet}
        >
          {t('userOptions.showPrivateKey') || 'Show Current Wallet Private Key'}
        </Button>
        <Button
          onClick={() => {
            setError('');
            setCurrentPassword('');
            setMnemonic('');
            setMode('mnemonic');
          }}
          className="w-full justify-start"
          variant="outline"
        >
          {t('userOptions.showMnemonic') || '显示助记词'}
        </Button>
        <Button
          onClick={() => {
            dispatch(lockWallet());
            if (isInExtension()) void lockExtensionWallet();
            onClose();
            navigate('/login');
          }}
          className="w-full justify-start"
          variant="outline"
        >
          {t('userOptions.lockWallet')}
        </Button>
        {error && <div className="text-red-500 text-sm">{error}</div>}
        {success && <div className="text-green-500 text-sm">{success}</div>}
        <div className="border-t border-gray-200 pt-3">
          <button
            type="button"
            onClick={() => {
              setError('');
              setSuccess('');
              setCurrentPassword('');
              setMode('delete');
            }}
            className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
          >
            {t('userOptions.deleteAccount')}
          </button>
        </div>
      </div>
    </div>
  );

  const handleDeleteAccount = async () => {
    if (!username || !currentPassword) return;
    setError('');
    setIsLoading(true);
    try {
      await deleteAccount(username, currentPassword);
      saveCurrentWallet(username, null);
      dispatch(clearWallets());
      dispatch(logout());
      onClose();
      navigate('/login');
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      const wrongPassword = message === 'Invalid credentials' || message === 'Invalid current password';
      setError(wrongPassword ? t('userOptions.wrongPassword') : (message || t('userOptions.deleteAccountFailed')));
    } finally {
      setIsLoading(false);
    }
  };

  const renderDeleteAccount = () => (
    <div>
      <DialogHeader>
        <DialogTitle>{t('userOptions.deleteAccount')}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4 p-4">
        <p className="text-sm text-red-600">{t('userOptions.deleteAccountWarning')}</p>
        {username && <p className="text-sm text-gray-700">{username}</p>}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('userOptions.currentPassword')}
          </label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            placeholder={t('userOptions.enterCurrentPassword')}
          />
        </div>
        {error && <div className="text-red-500 text-sm">{error}</div>}
        <div className="flex space-x-2">
          <Button
            onClick={() => {
              setMode('menu');
              setError('');
              setCurrentPassword('');
            }}
            variant="outline"
            className="flex-1"
          >
            {t('common.back')}
          </Button>
          <button
            type="button"
            onClick={handleDeleteAccount}
            disabled={isLoading || !currentPassword}
            className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:opacity-50"
          >
            {isLoading ? t('userOptions.submitting') : t('userOptions.confirmDelete')}
          </button>
        </div>
      </div>
    </div>
  );

  const renderPasswordChange = () => (
    <div>
      <DialogHeader>
        <DialogTitle>{t('userOptions.changePassword') || 'Change Password'}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4 p-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('userOptions.currentPassword') || 'Current Password'}
          </label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            placeholder={t('userOptions.enterCurrentPassword') || 'Enter current password'}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('userOptions.newPassword') || 'New Password'}
          </label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            placeholder={t('userOptions.enterNewPassword') || 'Enter new password'}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('userOptions.confirmNewPassword') || 'Confirm New Password'}
          </label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            placeholder={t('userOptions.enterNewPasswordAgain') || 'Enter new password again'}
          />
        </div>
        {error && <div className="text-red-500 text-sm">{error}</div>}
        {success && <div className="text-green-500 text-sm">{success}</div>}
        <div className="flex space-x-2">
          <Button
            onClick={() => {
              setMode('menu');
              setError('');
              setSuccess('');
              setNewPassword('');
              setConfirmPassword('');
              setCurrentPassword('');
            }}
            variant="outline"
            className="flex-1"
          >
            {t('common.back') || 'Back'}
          </Button>
          <Button
            onClick={handlePasswordChange}
            className="flex-1"
            disabled={isLoading || !currentPassword || !newPassword || !confirmPassword}
          >
            {isLoading ? (t('userOptions.submitting') || 'Submitting...') : (t('userOptions.confirmChange') || 'Confirm Change')}
          </Button>
        </div>
      </div>
    </div>
  );

  const revealPrivateKey = async () => {
    if (!username || !currentPassword) return;
    setError('');
    setIsLoading(true);
    try {
      await verifyPassword(username, currentPassword);
      setCurrentPassword('');
      setMode('privateKeyDisplay');
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      const wrongPassword = message === 'Invalid credentials' || message === 'Invalid current password';
      setError(wrongPassword ? t('userOptions.wrongPassword') : (message || t('userOptions.wrongPassword')));
    } finally {
      setIsLoading(false);
    }
  };

  const revealMnemonic = async () => {
    if (!username || !currentPassword) return;
    setError('');
    setIsLoading(true);
    try {
      const saved = await getMnemonic(username, currentPassword);
      const ownPhrase = (selectedWallet as { mnemonic?: string } | null)?.mnemonic?.trim();
      const derived = saved ? generateWalletsFromMnemonic(saved, 4) : [];
      const belongsToAccount = derived.some((wallet) => sameWalletAddress(wallet.address, selectedWallet?.address));
      setMnemonic(ownPhrase || (belongsToAccount ? saved : ''));
      setCurrentPassword('');
      setMode('mnemonicDisplay');
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      const wrongPassword = message === 'Invalid credentials' || message === 'Invalid current password';
      setError(wrongPassword ? t('userOptions.wrongPassword') : (message || t('userOptions.mnemonicMissing')));
    } finally {
      setIsLoading(false);
    }
  };

  const renderMnemonic = () => (
    <div>
      <DialogHeader>
        <DialogTitle>{t('common.mnemonic') || '助记词'}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4 p-4">
        {mode === 'mnemonic' ? (
          <>
            <div className="text-sm text-red-500">
              {t('common.mnemonicSecurity') || '请将助记词抄写在纸上，不要截图或保存在联网设备上'}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('common.passphrase')}
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void revealMnemonic();
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder={t('userOptions.enterPassphraseToRevealMnemonic') || '请输入口令以显示助记词'}
                autoComplete="current-password"
              />
            </div>
            {error && <div className="text-red-500 text-sm">{error}</div>}
            <Button
              onClick={() => void revealMnemonic()}
              className="w-full"
              disabled={isLoading || !currentPassword}
            >
              {isLoading ? t('userOptions.submitting') : (t('userOptions.showMnemonic') || '显示助记词')}
            </Button>
          </>
        ) : (
          <>
            <div className="text-sm text-gray-700">
              <div className="font-medium">{selectedWallet?.name || '-'}</div>
              <div className="mt-1 break-all font-mono text-xs text-gray-500">{selectedWallet?.address}</div>
            </div>
            <div className={`p-4 rounded-md break-all text-sm leading-6 ${mnemonic ? 'bg-gray-50 font-mono' : 'bg-amber-50 text-amber-900'}`}>
              {mnemonic || (t('userOptions.importedWalletNoMnemonic') || '这个钱包是通过私钥单独导入的，没有助记词。只有注册时生成的那四个钱包共用一组助记词。')}
            </div>
            {mnemonic && (
            <div className="text-sm text-red-500">
              {t('common.mnemonicDescription') || '助记词是恢复钱包的唯一方式，请务必妥善保管'}
            </div>
            )}
            <Button
              onClick={() => {
                if (!mnemonic) return;
                void navigator.clipboard.writeText(mnemonic);
                setSuccess(t('common.mnemonicCopied') || '助记词已复制到剪贴板');
              }}
              variant="outline"
              className="w-full"
              disabled={!mnemonic}
            >
              {t('common.copy') || '复制'}
            </Button>
            {success && <div className="text-green-600 text-sm">{success}</div>}
          </>
        )}
        <Button
          onClick={() => {
            setMode('menu');
            setError('');
            setSuccess('');
            setCurrentPassword('');
            setMnemonic('');
          }}
          variant="outline"
          className="w-full"
        >
          {t('common.back')}
        </Button>
      </div>
    </div>
  );

  const renderPrivateKey = () => (
    <div>
      <DialogHeader>
        <DialogTitle>{t('userOptions.walletPrivateKey') || 'Wallet Private Key'}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4 p-4">
        {mode === 'privateKey' ? (
          <>
            <div className="text-sm text-red-500">
              {t('userOptions.privateKeyWarning') || 'Warning: Do not share your private key with anyone. The private key represents full control over the wallet.'}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('common.passphrase')}
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void revealPrivateKey();
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                placeholder={t('userOptions.enterPassphraseToReveal')}
                autoComplete="current-password"
              />
            </div>
            {error && <div className="text-red-500 text-sm">{error}</div>}
            <Button
              onClick={() => void revealPrivateKey()}
              className="w-full"
              disabled={isLoading || !currentPassword}
            >
              {isLoading ? t('userOptions.submitting') : t('userOptions.showPrivateKey')}
            </Button>
          </>
        ) : (
          <>
            <div className="text-sm text-gray-700">
              <div className="font-medium">{selectedWallet?.name || '-'}</div>
              <div className="mt-1 break-all font-mono text-xs text-gray-500">
                {selectedWallet?.address}
              </div>
            </div>
            <div className="bg-gray-50 p-4 rounded-md break-all font-mono text-sm">
              {displayPrivateKey || t('userOptions.privateKeyMissing') || '当前钱包没有可用的私钥'}
            </div>
            <div className="text-sm text-red-500">
              {t('userOptions.privateKeyWarning') || 'Warning: Do not share your private key with anyone. The private key represents full control over the wallet.'}
            </div>
          </>
        )}
        <Button
          onClick={() => {
            setMode('menu');
            setError('');
            setCurrentPassword('');
          }}
          variant="outline"
          className="w-full"
        >
          {t('common.back')}
        </Button>
      </div>
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="!max-w-md">
        {mode === 'menu' && renderMenu()}
        {mode === 'password' && renderPasswordChange()}
        {mode === 'delete' && renderDeleteAccount()}
        {(mode === 'privateKey' || mode === 'privateKeyDisplay') && renderPrivateKey()}
        {(mode === 'mnemonic' || mode === 'mnemonicDisplay') && renderMnemonic()}
      </DialogContent>
    </Dialog>
  );
}

export default UserOptionsDialog;