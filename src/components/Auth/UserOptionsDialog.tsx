import { useState } from 'react';
import { useSelector } from 'react-redux';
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
      setError('新密码与确认密码不匹配');
      return;
    }
    setError('');
    setSuccess('');
    setIsLoading(true);

    try {
      await changePassword(username, currentPassword, newPassword);
      setSuccess('密码修改成功');
      setNewPassword('');
      setConfirmPassword('');
      setCurrentPassword('');
      setTimeout(() => {
        setMode('menu');
        setSuccess('');
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改密码失败');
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
      setSuccess('用户数据导出成功！');
      setTimeout(() => {
        setSuccess('');
        setMode('menu');
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : '导出失败，请稍后重试');
    } finally {
      setIsExporting(false);
    }
  };

  const renderMenu = () => (
    <div>
      <DialogHeader>
        <DialogTitle>用户选项</DialogTitle>
      </DialogHeader>
      <div className="space-y-4 p-4">
        <Button
          onClick={() => setMode('password')}
          className="w-full justify-start"
          variant="outline"
        >
          修改密码
        </Button>
        <Button
          onClick={() => setMode('privateKey')}
          className="w-full justify-start"
          variant="outline"
          disabled={!selectedWallet}
        >
          显示当前钱包私钥
        </Button>
        <Button
          onClick={handleExport}
          className="w-full justify-start"
          variant="outline"
          disabled={isExporting}
        >
          {isExporting ? '导出中...' : '导出用户数据'}
        </Button>
        {error && <div className="text-red-500 text-sm">{error}</div>}
        {success && <div className="text-green-500 text-sm">{success}</div>}
      </div>
    </div>
  );

  const renderPasswordChange = () => (
    <div>
      <DialogHeader>
        <DialogTitle>修改密码</DialogTitle>
      </DialogHeader>
      <div className="space-y-4 p-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            当前密码
          </label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            placeholder="输入当前密码"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            新密码
          </label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            placeholder="输入新密码"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            确认新密码
          </label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            placeholder="再次输入新密码"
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
            返回
          </Button>
          <Button
            onClick={handlePasswordChange}
            className="flex-1"
            disabled={isLoading || !currentPassword || !newPassword || !confirmPassword}
          >
            {isLoading ? '提交中...' : '确认修改'}
          </Button>
        </div>
      </div>
    </div>
  );

  const renderPrivateKey = () => (
    <div>
      <DialogHeader>
        <DialogTitle>钱包私钥</DialogTitle>
      </DialogHeader>
      <div className="space-y-4 p-4">
        {mode === 'privateKey' ? (
          <>
            <div className="text-sm text-red-500 mb-4">
              警告：请勿将私钥分享给任何人，私钥代表着对钱包的完全控制权。
            </div>
            <Button
              onClick={() => setMode('privateKeyDisplay')}
              className="w-full"
              variant="outline"
            >
              显示私钥
            </Button>
          </>
        ) : (
          <>
            <div className="bg-gray-50 p-4 rounded-md break-all font-mono text-sm">
              {selectedWallet?.privateKey}
            </div>
            <div className="text-sm text-red-500">
              警告：请勿将私钥分享给任何人，私钥代表着对钱包的完全控制权。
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