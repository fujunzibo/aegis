import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { register, login, getWallets } from '../api/auth';
import { setUser, setError, setWallets, setSelectedWallet } from '../store/slices/userSlice';
import { setCurrentWallet } from '../store/slices/walletSlice';
import { loadCurrentWallet } from '../utils/storage';
import { MOBILE_CONFIG } from '../config/mobile';

const SimpleLoginPage: React.FC = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    username: '',
    password: '',
  });
  
  const formRef = useRef<HTMLFormElement>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // 简化的键盘检测
  useEffect(() => {
    const handleResize = () => {
      const currentHeight = window.innerHeight;
      const initialHeight = window.screen.height;
      const heightDiff = initialHeight - currentHeight;
      
      if (heightDiff > 200) {
        setKeyboardHeight(heightDiff);
      } else {
        setKeyboardHeight(0);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    
    try {
      console.log('开始认证...', { username: formData.username, authMode });
      
      if (authMode === 'register') {
        const success = await register(formData.username, formData.password);
        if (success) {
          console.log('注册成功');
          dispatch(setUser({ username: formData.username }));
          navigate('/app');
        }
      } else {
        const success = await login(formData.username, formData.password);
        if (success) {
          console.log('登录成功');
          dispatch(setUser({ username: formData.username }));
          
          try {
            const wallets = await getWallets(formData.username);
            dispatch(setWallets(wallets));
            
            const savedWallet = loadCurrentWallet(formData.username);
            if (savedWallet) {
              const walletExists = wallets.find(w => w.address === savedWallet.address);
              if (walletExists) {
                dispatch(setSelectedWallet(walletExists));
                dispatch(setCurrentWallet(walletExists));
              }
            }
            
            navigate('/app');
          } catch (walletError) {
            console.error('获取钱包失败:', walletError);
            navigate('/app');
          }
        }
      }
    } catch (err: unknown) {
      console.error('认证错误:', err);
      let errorMessage = '';
      
      if (err instanceof Error) {
        if (err.message.includes('无法连接到服务器') || err.message.includes('Network Error')) {
          errorMessage = '无法连接到服务器，请检查网络连接和服务器IP配置';
        } else if (err.message.includes('timeout')) {
          errorMessage = '连接超时，请稍后重试';
        } else {
          errorMessage = err.message;
        }
      } else {
        errorMessage = authMode === 'register' ? '注册失败' : '登录失败';
      }
      
      dispatch(setError(errorMessage));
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
    <div 
      className="min-h-screen bg-gray-100 flex flex-col"
      style={{ 
        paddingBottom: keyboardHeight > 0 ? `${keyboardHeight}px` : '0px',
        transition: 'padding-bottom 0.3s ease'
      }}
    >
      {/* 顶部标题区域 */}
      <div className="flex-shrink-0 pt-8 pb-4 px-4">
        <div className="text-center">
          <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-blue-100 mb-4">
            <svg className="h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">aegis</h1>
          <p className="text-gray-600">安全、便捷的数字资产管理</p>
        </div>
      </div>

      {/* 登录表单区域 */}
      <div className="flex-1 flex items-center justify-center px-4 pb-8">
        <div className="w-full max-w-sm">
          <div className="bg-white rounded-2xl shadow-xl p-6">
            {/* 切换按钮 */}
            <div className="flex mb-6 bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => {
                  setAuthMode('login');
                  dispatch(setError(null));
                }}
                className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                  authMode === 'login'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
                disabled={isLoading}
              >
                登录
              </button>
              <button
                onClick={() => {
                  setAuthMode('register');
                  dispatch(setError(null));
                }}
                className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                  authMode === 'register'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
                disabled={isLoading}
              >
                注册
              </button>
            </div>

            {/* 表单 */}
            <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="username" className="block text-sm font-medium text-gray-700 mb-2">
                  用户名
                </label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={formData.username}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base"
                  placeholder="请输入用户名"
                  style={{ fontSize: '16px' }}
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                  密码
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={formData.password}
                  onChange={handleChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base"
                  placeholder="请输入密码"
                  style={{ fontSize: '16px' }}
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-4 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isLoading ? (
                  <div className="flex items-center justify-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    处理中...
                  </div>
                ) : (
                  authMode === 'login' ? '登录' : '注册'
                )}
              </button>
            </form>

            {/* 错误信息 */}
            <div className="mt-4">
              {/* 这里会显示错误信息 */}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SimpleLoginPage;
