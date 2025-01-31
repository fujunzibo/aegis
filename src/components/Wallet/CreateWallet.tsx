import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { createWallet } from '../../api/auth';

interface CreateWalletProps {
  onSuccess: () => void;
}

const CreateWallet: React.FC<CreateWalletProps> = ({ onSuccess }) => {
  const { t } = useTranslation();
  const { username } = useSelector((state: RootState) => state.user);
  const [walletName, setWalletName] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await createWallet(username!, walletName);
      onSuccess();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message || t('errors.walletNameTaken'));
      } else {
        setError(t('errors.unknownError'));
      }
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
          placeholder="例如：交易钱包"
        />
        <p className="mt-1 text-sm text-gray-500">
          为新钱包设置一个名称，方便识别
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
          {isLoading ? t('common.loading') : t('common.create')}
        </button>
      </div>
    </form>
  );
};

export default CreateWallet;