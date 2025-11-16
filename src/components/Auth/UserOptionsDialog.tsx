import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { RootState } from '../../store';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { changePassword } from '../../api/auth';
import { exportUsersJson } from '../../services/exportService';

type Props = {
  isOpen: boolean;
  onClose: () => void;
};

function UserOptionsDialog({ isOpen, onClose }: Props) {
  const { t } = useTranslation();
  const [mode, setMode] = useState('menu');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  //const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const username = useSelector((state: RootState) => state.user.username);

  const selectedWalletAddress = useSelector((state: RootState) => state.user.selectedWallet?.address);
  const wallets = useSelector((state: RootState) => state.user.wallets);

  // 找到 selectedWalletAddress 对应的钱包对象
  const selectedWallet = wallets.find(wallet => wallet.address === selectedWalletAddress);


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

  const handleExport = async () => {
    setIsExporting(true);
    setError('');
    setSuccess('');

    try {
      await exportUsersJson();
      setSuccess(t('userOptions.exportSuccess') || 'User data exported successfully!');
      setTimeout(() => {
        setSuccess('');
        setMode('menu');
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : (t('userOptions.exportFailed') || 'Export failed, please try again later'));
    } finally {
      setIsExporting(false);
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
          onClick={() => setMode('privateKey')}
          className="w-full justify-start"
          variant="outline"
          disabled={!selectedWallet}
        >
          {t('userOptions.showPrivateKey') || 'Show Current Wallet Private Key'}
        </Button>
        <Button
          onClick={handleExport}
          className="w-full justify-start"
          variant="outline"
          disabled={isExporting}
        >
          {isExporting ? (t('userOptions.exporting') || 'Exporting...') : (t('userOptions.exportUserData') || 'Export User Data')}
        </Button>
        {error && <div className="text-red-500 text-sm">{error}</div>}
        {success && <div className="text-green-500 text-sm">{success}</div>}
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

  const renderPrivateKey = () => (
    <div>
      <DialogHeader>
        <DialogTitle>{t('userOptions.walletPrivateKey') || 'Wallet Private Key'}</DialogTitle>
      </DialogHeader>
      <div className="space-y-4 p-4">
        {mode === 'privateKey' ? (
          <>
            <div className="text-sm text-red-500 mb-4">
              {t('userOptions.privateKeyWarning') || 'Warning: Do not share your private key with anyone. The private key represents full control over the wallet.'}
            </div>
            <Button
              onClick={() => setMode('privateKeyDisplay')}
              className="w-full"
              variant="outline"
            >
              {t('userOptions.showPrivateKey') || 'Show Private Key'}
            </Button>
          </>
        ) : (
          <>
            <div className="bg-gray-50 p-4 rounded-md break-all font-mono text-sm">
              {selectedWallet?.privateKey}
            </div>
            <div className="text-sm text-red-500">
              {t('userOptions.privateKeyWarning') || 'Warning: Do not share your private key with anyone. The private key represents full control over the wallet.'}
            </div>
          </>
        )}
        <Button
          onClick={() => setMode('menu')}
          variant="outline"
          className="w-full"
        >
          返回
        </Button>
      </div>
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="!max-w-md">
        {mode === 'menu' && renderMenu()}
        {mode === 'password' && renderPasswordChange()}
        {(mode === 'privateKey' || mode === 'privateKeyDisplay') && renderPrivateKey()}
      </DialogContent>
    </Dialog>
  );
}

export default UserOptionsDialog;