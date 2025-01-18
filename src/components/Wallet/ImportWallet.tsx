import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { importWallet } from '../../api/auth';

interface ImportWalletProps {
  onSuccess: () => void;
}

const ImportWallet: React.FC<ImportWalletProps> = ({ onSuccess }) => {
  const { t } = useTranslation();
  const { username } = useSelector((state: RootState) => state.user);
  const [walletName, setWalletName] = useState('');
  const [privateKey, setPrivateKey] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await importWallet(username!, walletName, privateKey);
      onSuccess();
    } catch (err: any) {
      setError(err.message || t('errors.importFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700">
          {t('wallet.name')}
        </label>
        <input
          type="text"
          value={walletName}
          onChange={(e) => setWalletName(e.target.value)}
          className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
          required
          placeholder="例如：我的ETH钱包"
        />
        <p className="mt-1 text-sm text-gray-500">
          为导入的钱包设置一个名称，方便识别
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700">
          {t('wallet.privateKey')}
        </label>
        <input
          type="password"
          value={privateKey}
          onChange={(e) => setPrivateKey(e.target.value)}
          className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg font-mono"
          required
          placeholder="输入钱包私钥"
        />
        <p className="mt-1 text-sm text-gray-500">
          请输入要导入钱包的私钥，支持带0x或不带0x前缀的格式
        </p>
      </div>

      {error && (
        <div className="text-red-500 text-sm">
          {error}
        </div>
      )}

      <div className="flex justify-end space-x-4">
        <button
          type="submit"
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
          disabled={isLoading}
        >
          {isLoading ? t('common.loading') : t('wallet.import')}
        </button>
      </div>
    </form>
  );
};

export default ImportWallet;