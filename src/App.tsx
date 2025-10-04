import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { register, login, getWallets } from './api/auth';
import { RootState } from './store';
import { setUser, logout, setError, setWallets } from './store/slices/userSlice';
import { setCurrentWallet } from './store/slices/walletSlice';
import { saveCurrentWallet, loadCurrentWallet } from './utils/storage';
import { 
  updateMarketAssets, 
  updateMarketPairs, 
  setTimeframe, 
  setLoading 
} from './store/slices/marketSlice';
import { getCryptoList } from './api/market';
import RegisterForm from './components/Auth/RegisterForm';
import LoginForm from './components/Auth/LoginForm';
import WalletOverview from './components/Wallet/WalletOverview';
import MarketList from './components/Market/MarketList';
import FiatExchange from './components/Fiat/FiatExchange';
import WalletAuthModal from './components/Wallet/WalletAuthModal';
import UserOptionsDialog from './components/Auth/UserOptionsDialog';
import MultiChainWalletManager from './components/Wallet/MultiChainWalletManager';

function App() {
  const [showUserOptions, setShowUserOptions] = useState(false);
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [showAuthModal, setShowAuthModal] = useState(true);
  const [showMultiChainManager, setShowMultiChainManager] = useState(false);
  const [activeTab, setActiveTab] = useState('assets');
  const [isLoading, setIsLoading] = useState(false);
  const user = useSelector((state: RootState) => state.user);

  // 初始化市场数据（实时）
  useEffect(() => {
    let cancelled = false;
    const initMarket = async () => {
      try {
        dispatch(setLoading(true));
        const data = await getCryptoList();
        if (!cancelled) {
          dispatch(updateMarketAssets(data));
        }
      } catch (e) {
        console.error('Init market failed:', e);
      } finally {
        if (!cancelled) dispatch(setLoading(false));
      }
    };
    initMarket();
    return () => { cancelled = true; };
  }, [dispatch]);

  // 检查登录状态
  useEffect(() => {
    // 检查是否已经登录
    if (!user.isAuthenticated || !user.loginTimestamp) {
      setShowAuthModal(true);
    } else {
      // 检查登录是否过期（24小时）
      const loginAge = Date.now() - user.loginTimestamp;
      if (loginAge > 24 * 60 * 60 * 1000) {
        console.log('Login expired, logging out...');
        dispatch(logout());
        setShowAuthModal(true);
      } else {
        setShowAuthModal(false);
      }
    }
  }, [user.isAuthenticated, user.loginTimestamp, dispatch]);

  // 处理登录和注册
  const handleAuth = async (username: string, password: string) => {
    try {
      console.log('Starting authentication process...', { username, authMode });
      setIsLoading(true);
      dispatch(setError(null)); // 清除之前的错误信息

      if (authMode === 'register') {
        console.log('Registering new user...');
        await register(username, password);
        await login(username, password);
        dispatch(setUser({ username }));
        const wallets = await getWallets(username);
        dispatch(setWallets(wallets));
        console.log('Auto-login after registration successful');
      } else {
        console.log('Attempting login...');
        const success = await login(username, password);
        if (success) {
          console.log('Login successful, setting user state...');
          dispatch(setUser({ username }));
          console.log('User state updated, fetching wallets...');
          try {
            const wallets = await getWallets(username);
            console.log('Wallets fetched successfully:', wallets.length);
            dispatch(setWallets(wallets));
            
            // 恢复上次选择的钱包
            const savedWallet = loadCurrentWallet(username);
            if (savedWallet) {
              const walletExists = wallets.find(w => w.address === savedWallet.address);
              if (walletExists) {
                dispatch(setCurrentWallet(savedWallet));
              }
            }
            
            console.log('Wallet state updated');
            setShowAuthModal(false);
            console.log('Auth modal closed');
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

  // 处理登出
  const handleLogout = () => {
    const username = user.username;
    if (username) {
      // 清除保存的钱包状态
      saveCurrentWallet(username, null);
    }
    
    // 重置所有用户状态
    dispatch(logout());
    
    // 重置所有市场相关状态
    dispatch(updateMarketAssets([]));
    dispatch(updateMarketPairs([]));
    dispatch(setTimeframe('1d'));
    dispatch(setLoading(false));
    
    // 延迟一下重新加载市场数据（实时），确保状态已经完全清理
    setTimeout(async () => {
      try {
        const data = await getCryptoList();
        dispatch(updateMarketAssets(data));
      } catch (e) {
        console.error('Reload market failed:', e);
      }
    }, 100);
    
    // 重置UI状态
    setShowAuthModal(true);
    setAuthMode('login');
    setActiveTab('assets');
  };

  // 渲染认证模态框
  const renderAuthModal = () => {
    if (!user.isAuthenticated && !showAuthModal) {
      // 未认证时强制显示登录窗口
      return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[40]" style={{zIndex: 9999}}>
          <div className="bg-white rounded-lg shadow-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">
                {authMode === 'login' ? t('common.login') : t('common.register')}
              </h2>
            </div>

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

            {user.error && (
              <div className="mb-4 text-red-500 text-sm text-center">{user.error}</div>
            )}

            {isLoading ? (
              <div className="flex justify-center items-center py-4">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
              </div>
            ) : (
              authMode === 'login' ? (
                <LoginForm onSubmit={handleAuth} />
              ) : (
                <RegisterForm onSubmit={handleAuth} />
              )
            )}
          </div>
        </div>
      );
    }

    if (!showAuthModal) return null;

    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[40]" style={{zIndex: 9999}}>
        <div className="bg-white rounded-lg shadow-lg p-6 w-full max-w-md">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold">
              {authMode === 'login' ? t('common.login') : t('common.register')}
            </h2>
          </div>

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

          {user.error && (
            <div className="mb-4 text-red-500 text-sm text-center">{user.error}</div>
          )}

          {isLoading ? (
            <div className="flex justify-center items-center py-4">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
            </div>
          ) : (
            authMode === 'login' ? (
              <LoginForm onSubmit={handleAuth} />
            ) : (
              <RegisterForm onSubmit={handleAuth} />
            )
          )}
        </div>
      </div>
    );
  };

  // 渲染主要内容
  const renderContent = () => {
    if (!user.isAuthenticated) {
      return null;  // 未登录时不显示内容
    }

    switch (activeTab) {
      case 'assets':
        return <WalletOverview />;
      case 'market':
        return <MarketList />;
      case 'fiat':
        return <FiatExchange />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* 导航栏 */}
      <nav className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex">
              <div className="flex-shrink-0 flex items-center">
                <h1 className="text-xl font-bold text-gray-900">{t('web3Wallet')}</h1>
              </div>
              {user.isAuthenticated && (
                <div className="hidden sm:ml-6 sm:flex sm:space-x-8">
                  {['assets', 'market', 'fiat'].map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`${
                        activeTab === tab
                          ? 'border-blue-500 text-gray-900'
                          : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                      } inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors`}
                    >
                      {t(`navigation.${tab}`)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="hidden sm:ml-6 sm:flex sm:items-center space-x-4">
              {user.isAuthenticated ? (
                <div className="flex items-center space-x-4">
                  <button
                    onClick={() => setShowMultiChainManager(true)}
                    className="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600"
                  >
                    {t('wallet.multiChainManager')}
                  </button>
                  <span 
                    className="text-gray-700 cursor-pointer hover:text-gray-900"
                    onClick={() => setShowUserOptions(true)}
                  >
                    {user.username}
                  </span>
                  <button
                    onClick={handleLogout}
                    className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
                  >
                    {t('common.logout')}
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    setAuthMode('login');
                    setShowAuthModal(true);
                  }}
                  className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
                >
                  {t('common.login')}
                </button>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* 主要内容区域 */}
      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          {renderContent()}
        </div>
      </main>

      {/* 认证模态框 */}
      {renderAuthModal()}

      {/* 钱包授权模态框 */}
      <WalletAuthModal />
      
      {/* 多链钱包管理器 */}
      {showMultiChainManager && (
        <MultiChainWalletManager 
          onClose={() => setShowMultiChainManager(false)}
        />
      )}
      
      <UserOptionsDialog 
        isOpen={showUserOptions}
        onClose={() => setShowUserOptions(false)}
      />
    </div>
  );
}

export default App;