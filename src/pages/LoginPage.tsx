import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { register, login, getWallets } from '../api/auth';
import { setUser, setError, setWallets } from '../store/slices/userSlice';
import { setCurrentWallet } from '../store/slices/walletSlice';
import { loadCurrentWallet } from '../utils/storage';

const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    username: '',
    password: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      console.log('Starting authentication process...', { username: formData.username, authMode });
      setIsLoading(true);
      dispatch(setError(null)); // 清除之前的错误信息

      if (authMode === 'register') {
        console.log('Registering new user...');
        await register(formData.username, formData.password);
        await login(formData.username, formData.password);
        dispatch(setUser({ username: formData.username }));
        const wallets = await getWallets(formData.username);
        dispatch(setWallets(wallets));
        console.log('Auto-login after registration successful');
      } else {
        console.log('Attempting login...');
        const success = await login(formData.username, formData.password);
        if (success) {
          console.log('Login successful, setting user state...');
          dispatch(setUser({ username: formData.username }));
          console.log('User state updated, fetching wallets...');
          try {
            const wallets = await getWallets(formData.username);
            console.log('Wallets fetched successfully:', wallets.length);
            dispatch(setWallets(wallets));
            
            // 恢复上次选择的钱包
            const savedWallet = loadCurrentWallet(formData.username);
            if (savedWallet) {
              const walletExists = wallets.find(w => w.address === savedWallet.address);
              if (walletExists) {
                dispatch(setCurrentWallet(savedWallet));
              }
            }
            
            console.log('Wallet state updated');
            // 登录成功后导航到主应用
            navigate('/app');
          } catch (walletError) {
            console.error('Failed to fetch wallets:', walletError);
          }
        } else {
          console.error('Login failed: success flag is false');
          throw new Error('登录失败');
        }
      }
    } catch (err: unknown) {
      console.error('Authentication error:', err);
      if (authMode === 'register') {
        dispatch(setError('用户名已被使用'));
      } else {
        dispatch(setError('用户名或密码错误'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div>
          <div className="mx-auto h-12 w-12 flex items-center justify-center rounded-full bg-blue-100">
            <svg className="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            {t('web3Wallet')}
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            {authMode === 'login' ? '登录您的账户' : '创建新账户'}
          </p>
        </div>
        
        <div className="bg-white py-8 px-4 shadow-xl rounded-lg sm:px-10">
          {/* 登录/注册切换按钮 */}
          <div className="flex justify-center space-x-4 mb-6">
            <button
              onClick={() => {
                setAuthMode('login');
                dispatch(setError(null));
              }}
              className={`px-4 py-2 rounded-lg transition-colors ${
                authMode === 'login'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
              disabled={isLoading}
            >
              {t('common.login')}
            </button>
            <button
              onClick={() => {
                setAuthMode('register');
                dispatch(setError(null));
              }}
              className={`px-4 py-2 rounded-lg transition-colors ${
                authMode === 'register'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
              disabled={isLoading}
            >
              {t('common.register')}
            </button>
          </div>

          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-gray-700">
                {t('common.username')}
              </label>
              <div className="mt-1">
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={formData.username}
                  onChange={handleChange}
                  className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-lg placeholder-gray-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                  placeholder="请输入用户名"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                {t('common.password')}
              </label>
              <div className="mt-1">
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={formData.password}
                  onChange={handleChange}
                  className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-lg placeholder-gray-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                  placeholder="请输入密码"
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={isLoading}
                className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <div className="flex items-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    处理中...
                  </div>
                ) : (
                  authMode === 'login' ? t('common.login') : t('common.register')
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
