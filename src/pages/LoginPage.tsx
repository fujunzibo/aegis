import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { register, login, getWallets, listUsernames } from '../api/auth';
import { isInExtension } from '../api/extensionApiBridge';
import { setUser, setError, setWallets } from '../store/slices/userSlice';
import { RootState } from '../store';
import { setCurrentWallet } from '../store/slices/walletSlice';
import { loadCurrentWallet } from '../utils/storage';
import { SERVER_CONFIG } from '../config/server';
import LanguageSwitcher from '../components/common/LanguageSwitcher';
import store from '../store';

const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [isLoading, setIsLoading] = useState(false);
  const rememberedUsername = useSelector((state: RootState) => state.user.username);
  const [formData, setFormData] = useState({
    username: rememberedUsername || '',
    password: '',
    confirmPassword: '',
  });
  const unlockMode = authMode === 'login' && !!formData.username;

  useEffect(() => {
    if (rememberedUsername && !formData.username) {
      setFormData((prev) => ({ ...prev, username: rememberedUsername }));
    }
  }, [rememberedUsername, formData.username]);
  
  // 用于键盘检测和滚动
  const containerRef = useRef<HTMLDivElement>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  
  // 助记词显示状态
  const [showMnemonic, setShowMnemonic] = useState(false);
  const [generatedMnemonic, setGeneratedMnemonic] = useState('');
  
  // 本地错误状态
  const [localError, setLocalError] = useState('');
  const [savedUsernames, setSavedUsernames] = useState<string[]>([]);

  useEffect(() => {
    listUsernames().then((names) => {
      setSavedUsernames(names);
      if (names.length === 1 && !formData.username) {
        setFormData((prev) => ({ ...prev, username: names[0] }));
      }
    }).catch(() => {});
  }, []);


  // 键盘检测和自动滚动
  useEffect(() => {
    let initialHeight = window.innerHeight;
    
    const handleResize = () => {
      const currentHeight = window.innerHeight;
      const heightDifference = initialHeight - currentHeight;
      
      // 如果高度减少超过150px，认为键盘弹出了
      if (heightDifference > 150) {
        setKeyboardVisible(true);
        // 延迟滚动，确保键盘完全弹出
        setTimeout(() => {
          if (containerRef.current) {
            containerRef.current.scrollIntoView({ 
              behavior: 'smooth', 
              block: 'center' 
            });
          }
        }, 300);
      } else {
        setKeyboardVisible(false);
      }
    };

    const handleFocus = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT') {
        // 延迟滚动，确保键盘弹出
        setTimeout(() => {
          target.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'center' 
          });
        }, 500);
      }
    };

    // 监听视口变化（Android键盘）
    const handleViewportChange = () => {
      const currentHeight = window.innerHeight;
      const heightDifference = initialHeight - currentHeight;
      
      if (heightDifference > 150) {
        setKeyboardVisible(true);
        setTimeout(() => {
          if (containerRef.current) {
            containerRef.current.scrollIntoView({ 
              behavior: 'smooth', 
              block: 'center' 
            });
          }
        }, 300);
      } else {
        setKeyboardVisible(false);
      }
    };

    // 监听键盘事件
    const handleKeyboardShow = () => {
      setKeyboardVisible(true);
      setTimeout(() => {
        if (containerRef.current) {
          containerRef.current.scrollIntoView({ 
            behavior: 'smooth', 
            block: 'center' 
          });
        }
      }, 300);
    };

    const handleKeyboardHide = () => {
      setKeyboardVisible(false);
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('resize', handleViewportChange);
    document.addEventListener('focusin', handleFocus);
    
    // Android键盘事件
    document.addEventListener('keyboardDidShow', handleKeyboardShow);
    document.addEventListener('keyboardDidHide', handleKeyboardHide);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('resize', handleViewportChange);
      document.removeEventListener('focusin', handleFocus);
      document.removeEventListener('keyboardDidShow', handleKeyboardShow);
      document.removeEventListener('keyboardDidHide', handleKeyboardHide);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('Form submitted!', { username: formData.username, authMode });
    
    // 清除之前的错误
    setLocalError('');
    dispatch(setError(null));
    
    // 注册模式下的密码确认验证
    if (authMode === 'register') {
      if (formData.password !== formData.confirmPassword) {
        setLocalError('两次输入的密码不一致，请重新输入');
        return;
      }
      if (formData.password.length < 6) {
        setLocalError('密码长度至少6位');
        return;
      }
    }
    
    // 显示当前API地址用于调试
    const apiUrl = SERVER_CONFIG.getApiBaseUrl();
    console.log('Current API URL:', apiUrl);
    console.log('Window location:', window.location.href);
    console.log('Is DEV mode:', import.meta.env.DEV);
    
    try {
      console.log('Starting authentication process...', { username: formData.username, authMode });
      setIsLoading(true);
      dispatch(setError(null)); // 清除之前的错误信息
      
      // 扩展内账户存在 chrome.storage，不访问本机 HTTP 服务
      if (!(isInExtension() || window.location.protocol === 'chrome-extension:')) {
        try {
          const healthResponse = await fetch(`${apiUrl}/api/health`);
          console.log('Health check response:', healthResponse.status);
        } catch (healthError) {
          console.error('Health check failed:', healthError);
          throw new Error('无法连接到服务器，请检查网络连接');
        }
      }

      if (authMode === 'register') {
        console.log('Registering new user...', { username: formData.username });
        try {
          const registerResult = await register(formData.username, formData.password);
          console.log('Registration successful, now logging in...');
          
          // 显示助记词界面
          console.log('Register result:', registerResult);
          if (registerResult.mnemonic) {
            console.log('Setting mnemonic and showing UI:', registerResult.mnemonic);
            setGeneratedMnemonic(registerResult.mnemonic);
            setShowMnemonic(true);
            console.log('Mnemonic UI should be visible now');
            return; // 不继续执行登录，等待用户确认助记词
          } else {
            alert('注册成功！欢迎使用 aegis 钱包！');
            await login(formData.username, formData.password);
            dispatch(setUser({ username: formData.username }));
            const wallets = await getWallets(formData.username);
            dispatch(setWallets(wallets));
            navigate('/app');
          }
        } catch (registerError) {
          console.error('Registration failed:', registerError);
          throw registerError;
        }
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
      let errorMessage = '';
      
      if (err instanceof Error) {
        if (err.message.includes('无法连接到服务器')) {
          errorMessage = '无法连接到服务器，请检查网络连接';
        } else if (err.message.includes('Invalid credentials')) {
          errorMessage = '用户名或密码不正确';
        } else if (err.message.includes('Network Error')) {
          errorMessage = '网络连接失败，请检查网络设置';
        } else if (err.message.includes('timeout')) {
          errorMessage = '连接超时，请稍后重试';
        } else if (err.message.includes('Connection refused')) {
          errorMessage = '服务器未响应，请检查服务器状态';
        } else if (err.message.includes('Username already taken')) {
          errorMessage = '用户名已被使用，请选择其他用户名。建议使用: user' + Date.now();
        } else {
          errorMessage = err.message;
        }
      } else {
        if (authMode === 'register') {
          errorMessage = '用户名已被使用';
        } else {
          errorMessage = '用户名或密码错误';
        }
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

  // 处理助记词确认
  const handleMnemonicConfirm = async () => {
    try {
      setIsLoading(true);
      console.log('✅ [登录页面] 用户确认已保存助记词，开始自动登录...');
      
      // 注册时钱包已经生成并保存，直接登录即可
      // 不需要再次恢复钱包，因为注册时已经生成了
      console.log('🔐 [登录页面] 尝试登录用户:', formData.username);
      const success = await login(formData.username, formData.password);
      
      if (success) {
        console.log('✅ [登录页面] 登录成功，设置用户状态...');
        dispatch(setUser({ username: formData.username }));
        
        // 获取钱包列表
        console.log('📂 [登录页面] 获取钱包列表...');
        try {
          const wallets = await getWallets(formData.username);
          console.log('✅ [登录页面] 钱包列表获取成功，数量:', wallets.length);
          dispatch(setWallets(wallets));
          
          // 恢复上次选择的钱包
          const savedWallet = loadCurrentWallet(formData.username);
          if (savedWallet) {
            const walletExists = wallets.find(w => w.address === savedWallet.address);
            if (walletExists) {
              dispatch(setCurrentWallet(savedWallet));
            }
          }
        } catch (walletError) {
          console.error('❌ [登录页面] 获取钱包列表失败:', walletError);
          // 即使获取钱包失败，也继续登录流程
        }
        
        setShowMnemonic(false);
        console.log('✅ [登录页面] 导航到主应用...');
        navigate('/app');
      } else {
        console.error('❌ [登录页面] 登录失败: success flag is false');
        throw new Error('登录失败');
      }
    } catch (error: any) {
      console.error('❌ [登录页面] 助记词确认后自动登录失败:', error);
      let errorMessage = '登录失败，请重试';
      
      if (error instanceof Error) {
        if (error.message.includes('Invalid credentials')) {
          errorMessage = '用户名或密码不正确';
        } else if (error.message.includes('无法连接到服务器')) {
          errorMessage = '无法连接到服务器，请检查网络连接';
        } else {
          errorMessage = error.message || '登录失败，请重试';
        }
      }
      
      dispatch(setError(errorMessage));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center py-4 px-4 sm:px-6 lg:px-8 overflow-y-auto relative">
      {/* 语言切换器 - 右上角 */}
      <div className="absolute top-4 right-4 z-10">
        <LanguageSwitcher />
      </div>
      
      <div 
        ref={containerRef}
        className={`max-w-md w-full space-y-6 transition-all duration-300 ${
          keyboardVisible ? 'mt-4 mb-4' : 'mt-8 mb-8'
        }`}
      >
        {/* 登录卡片 */}
        <div className="bg-gray-800 py-8 px-6 shadow-2xl rounded-2xl sm:px-10">
          {/* 顶部图标 */}
          <div className="mx-auto h-16 w-16 flex items-center justify-center rounded-full bg-gray-700 mb-4">
            <svg className="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          </div>
          
          {/* 标题和副标题 */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-white mb-2">{t('web3Wallet')}</h1>
            <p className="text-gray-300">
              {authMode === 'register'
                ? t('common.createNewAccount')
                : unlockMode
                  ? t('common.enterPasswordToUnlock')
                  : t('common.loginYourAccount')}
            </p>
            {unlockMode && (
              <p className="text-gray-500 text-xs mt-2">{t('common.autoLockHint')}</p>
            )}
          </div>

          {/* 登录/注册切换按钮 */}
          <div className="flex justify-center space-x-4 mb-6">
            <button
              onClick={() => {
                setAuthMode('login');
                dispatch(setError(null));
              }}
              className={`px-4 py-2 rounded-lg transition-colors ${
                authMode === 'login'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-600 text-gray-300 hover:bg-gray-500'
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
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-600 text-gray-300 hover:bg-gray-500'
              }`}
              disabled={isLoading}
            >
              {t('common.register')}
            </button>
          </div>

          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-white mb-2">
                {t('common.username')}
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={formData.username}
                onChange={handleChange}
                className="w-full px-4 py-3 rounded-lg bg-gray-700 border border-gray-600 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder={authMode === 'login' ? t('common.enterUsername') : t('common.enterNewUsername')}
                style={{ fontSize: '16px' }} // 防止iOS缩放
              />
              {authMode === 'login' && savedUsernames.length > 0 && (
                <div className="mt-2">
                  <p className="text-xs text-gray-400 mb-2">{t('common.accountsOnThisDevice')}</p>
                  <div className="flex flex-wrap gap-2">
                    {savedUsernames.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, username: name }))}
                        className={`px-3 py-1 rounded-full text-xs ${
                          formData.username === name
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-700 text-gray-200 hover:bg-gray-600'
                        }`}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-white mb-2">
                {t('common.password')}
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={formData.password}
                onChange={handleChange}
                className="w-full px-4 py-3 rounded-lg bg-gray-700 border border-gray-600 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder={authMode === 'login' ? t('common.enterPassword') : t('common.setPassword')}
                style={{ fontSize: '16px' }} // 防止iOS缩放
              />
            </div>

            {authMode === 'register' && (
              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-white mb-2">
                  {t('common.confirmPassword')}
                </label>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  className="w-full px-4 py-3 rounded-lg bg-gray-700 border border-gray-600 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder={t('common.enterPasswordAgain')}
                  style={{ fontSize: '16px' }} // 防止iOS缩放
                />
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-all duration-200 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <div className="flex items-center justify-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  {t('common.processing')}
                </div>
              ) : (
                authMode === 'register' ? t('common.register') : (unlockMode ? t('common.unlockWallet') : t('common.login'))
              )}
            </button>
          </form>

          {/* 注册链接 */}
          <div className="mt-6 text-center">
            <p className="text-gray-300">
              {authMode === 'login' ? t('common.noAccountYet') : t('common.alreadyHaveAccount')}
              <button
                onClick={() => {
                  setAuthMode(authMode === 'login' ? 'register' : 'login');
                  dispatch(setError(null));
                }}
                className="text-blue-400 font-semibold hover:text-blue-300 transition-colors ml-1"
              >
                {authMode === 'login' ? t('common.registerNow') : t('common.loginNow')}
              </button>
            </p>
          </div>
          
          
          {/* 错误信息显示 */}
          <div className="mt-4">
            {(localError || store.getState().user.error) && (
              <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg">
                {localError || store.getState().user.error}
              </div>
            )}
          </div>
        </div>

        {/* 助记词显示界面 */}
        {showMnemonic && (
          console.log('Rendering mnemonic UI, showMnemonic:', showMnemonic, 'mnemonic:', generatedMnemonic),
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-gray-800 rounded-2xl p-6 max-w-md w-full">
              <div className="text-center mb-6">
                <h2 className="text-2xl font-bold text-white mb-2">{t('common.important')}</h2>
                <p className="text-gray-300 text-sm">
                  {t('common.mnemonicDescription')}
                </p>
              </div>
              
              <div className="bg-gray-900 rounded-xl p-4 mb-6">
                <div className="text-center">
                  <p className="text-white font-mono text-sm leading-relaxed break-words">
                    {generatedMnemonic}
                  </p>
                </div>
              </div>
              
              <div className="bg-yellow-100 border border-yellow-400 text-yellow-700 px-4 py-3 rounded-lg mb-6">
                <div className="flex">
                  <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm">
                      <strong>{t('common.securityTip')}</strong>
                      {t('common.mnemonicSecurity')}
                    </p>
                  </div>
                </div>
              </div>
              
              <div className="flex space-x-3">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(generatedMnemonic);
                    alert(t('common.mnemonicCopied'));
                  }}
                  className="flex-1 py-2 px-4 bg-gray-600 text-white rounded-lg hover:bg-gray-500 transition-colors"
                >
                  {t('common.copyMnemonic')}
                </button>
                <button
                  onClick={handleMnemonicConfirm}
                  disabled={isLoading}
                  className="flex-1 py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {isLoading ? t('common.processing') : t('common.savedContinue')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 版权信息 */}
        <div className="text-center">
          <p className="text-gray-400 text-sm">
            {t('common.copyright')}
          </p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
