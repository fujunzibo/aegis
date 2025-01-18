import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { setUser } from '../../store/slices/userSlice';
import { addWallet } from '../../store/slices/walletSlice';
import { createWallet } from '../../api/auth';

interface RegisterFormProps {
  onSubmit: (username: string, password: string) => Promise<void>;
}

const RegisterForm: React.FC<RegisterFormProps> = ({ onSubmit }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [step, setStep] = useState<1 | 2>(1);
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    walletName: '',
  });
  const [walletInfo, setWalletInfo] = useState<{
    address: string;
    privateKey: string;
  } | null>(null);
  const [error, setError] = useState('');

  const handleFirstStep = async (e: React.FormEvent) => {
    e.preventDefault();

    if (formData.password !== formData.confirmPassword) {
      setError(t('errors.passwordMismatch'));
      return;
    }

    try {
      await onSubmit(formData.username, formData.password);
      setStep(2);
    } catch (err) {
      console.error('Registration failed:', err);
      setError(t('errors.usernameTaken'));
    }
  };

  const handleSecondStep = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const wallet = await createWallet(formData.username, formData.walletName);
      dispatch(setUser({ username: formData.username }));
      dispatch(addWallet(wallet));
      setWalletInfo(wallet);
    } catch (err) {
      console.error('Registration failed:', err);
      setError(t('errors.walletNameTaken'));
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
    setError('');
  };

  if (walletInfo) {
    return (
      <div className="space-y-4">
        <div className="bg-green-50 p-4 rounded-lg">
          <h3 className="text-lg font-medium text-green-800 mb-2">
            {t('wallet.createSuccess')}
          </h3>
          <div className="space-y-2">
            <div>
              <label className="text-sm font-medium text-gray-700">
                {t('wallet.address')}:
              </label>
              <p className="mt-1 text-sm text-gray-900 break-all bg-gray-50 p-2 rounded">
                {walletInfo.address}
              </p>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">
                {t('wallet.privateKey')}:
              </label>
              <p className="mt-1 text-sm text-gray-900 break-all bg-gray-50 p-2 rounded">
                {walletInfo.privateKey}
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-red-600">
            {t('wallet.privateKeyWarning')}
          </p>
        </div>
      </div>
    );
  }

  if (step === 1) {
    return (
      <form onSubmit={handleFirstStep} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">
            {t('common.username')}
          </label>
          <input
            type="text"
            name="username"
            value={formData.username}
            onChange={handleChange}
            className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
            required
            minLength={3}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700">
            {t('common.password')}
          </label>
          <input
            type="password"
            name="password"
            value={formData.password}
            onChange={handleChange}
            className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
            required
            minLength={6}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700">
            {t('common.confirmPassword')}
          </label>
          <input
            type="password"
            name="confirmPassword"
            value={formData.confirmPassword}
            onChange={handleChange}
            className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
            required
          />
        </div>

        {error && (
          <div className="text-red-500 text-sm">
            {error}
          </div>
        )}

        <button
          type="submit"
          className="w-full px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
        >
          {t('common.confirm')}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleSecondStep} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700">
          {t('common.walletName')}
        </label>
        <input
          type="text"
          name="walletName"
          value={formData.walletName}
          onChange={handleChange}
          className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
          required
          placeholder="例如：主钱包"
        />
        <p className="mt-1 text-sm text-gray-500">
          为您的钱包设置一个名称，方便识别
        </p>
      </div>

      {error && (
        <div className="text-red-500 text-sm">
          {error}
        </div>
      )}

      <button
        type="submit"
        className="w-full px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
      >
        {t('common.confirm')}
      </button>
    </form>
  );
};

export default RegisterForm;