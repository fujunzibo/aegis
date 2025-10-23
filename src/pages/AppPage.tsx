import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { logout, setError, setWallets } from '../store/slices/userSlice';
import { setCurrentWallet } from '../store/slices/walletSlice';
import { saveCurrentWallet, loadCurrentWallet } from '../utils/storage';
import { 
  updateMarketAssets, 
  updateMarketPairs, 
  setTimeframe, 
  setLoading 
} from '../store/slices/marketSlice';
import { getCryptoList } from '../api/market';
import WalletOverview from '../components/Wallet/WalletOverview';
import MarketList from '../components/Market/MarketList';
import FiatExchange from '../components/Fiat/FiatExchange';
import WalletAuthModal from '../components/Wallet/WalletAuthModal';
import UserOptionsDialog from '../components/Auth/UserOptionsDialog';
import { RootState } from '../store';

const AppPage: React.FC = () => {
  const [showUserOptions, setShowUserOptions] = useState(false);
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('assets');
  const user = useSelector((state: RootState) => state.user);

  // 检查登录状态，如果未登录则重定向到登录页
  useEffect(() => {
    if (!user.isAuthenticated) {
      navigate('/login');
      return;
    }

    // 检查登录是否过期（24小时）
    if (user.loginTimestamp) {
      const loginAge = Date.now() - user.loginTimestamp;
      if (loginAge > 24 * 60 * 60 * 1000) {
        console.log('Login expired, logging out...');
        dispatch(logout());
        navigate('/login');
      }
    }
  }, [user.isAuthenticated, user.loginTimestamp, dispatch, navigate]);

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
    
    // 导航到登录页
    navigate('/login');
  };

  // 渲染主要内容
  const renderContent = () => {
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
                <button
                  onClick={() => navigate('/exchange')}
                  className="border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors"
                >
                  币币兑换
                </button>
                <button
                  onClick={() => navigate('/send')}
                  className="border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium transition-colors"
                >
                  发送资产
                </button>
              </div>
            </div>

            <div className="hidden sm:ml-6 sm:flex sm:items-center space-x-4">
              <div className="flex items-center space-x-4">
                <button
                  onClick={() => navigate('/multichain')}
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

      {/* 钱包授权模态框 */}
      <WalletAuthModal />
      
      
      <UserOptionsDialog 
        isOpen={showUserOptions}
        onClose={() => setShowUserOptions(false)}
      />
    </div>
  );
};

export default AppPage;
