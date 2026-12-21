import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { lockWallet } from '../store/slices/userSlice';
import { isInExtension, lockExtensionWallet } from '../api/extensionApiBridge';
import { buyCryptoFields, createOnramperWidget } from '../services/onramper';
import { 
  updateMarketAssets, 
  updateMarketPairs, 
  setTimeframe, 
  setLoading 
} from '../store/slices/marketSlice';
import { getCryptoList } from '../api/market';
import WalletOverview from '../components/Wallet/WalletOverview';
import ShieldPanel from '../components/Wallet/ShieldPanel';
import MarketList from '../components/Market/MarketList';
import WalletAuthModal from '../components/Wallet/WalletAuthModal';
import UserOptionsDialog from '../components/Auth/UserOptionsDialog';
import { WalletConnectButton } from '../components/Wallet/WalletConnectHost';
import LanguageSwitcher from '../components/common/LanguageSwitcher';
import Logo from '../components/common/Logo';
import { RootState } from '../store';

const AppPage: React.FC = () => {
  const [showUserOptions, setShowUserOptions] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('assets');
  const [shieldOpened, setShieldOpened] = useState(false);
  const [buyUrl, setBuyUrl] = useState('');
  const [buyError, setBuyError] = useState('');
  const [buyLoading, setBuyLoading] = useState(false);
  const user = useSelector((state: RootState) => state.user);

  const openBuyCrypto = () => {
    setShowMobileMenu(false);
    setActiveTab('fiat');
    if (buyUrl || buyLoading) return;
    setBuyError('');
    setBuyLoading(true);
    const fields = buyCryptoFields(user.wallets || []);
    void createOnramperWidget(fields).then((result) => {
      setBuyUrl(result.url);
    }).catch((error: unknown) => {
      setBuyUrl('');
      setBuyError(error instanceof Error ? error.message : '无法打开购买页');
    }).finally(() => setBuyLoading(false));
  };

  // 检查登录状态，如果未登录则重定向到登录页
  useEffect(() => {
    if (!user.isAuthenticated) {
      navigate('/login');
    }
  }, [user.isAuthenticated, navigate]);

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

  // 锁定钱包（保持账号，下次需输入密码）
  const handleLogout = () => {
    dispatch(lockWallet());
    if (isInExtension()) {
      void lockExtensionWallet();
    }
    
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
      case 'shield':
        return null;
      case 'market':
        return <MarketList />;
      case 'fiat':
        return (
          <>
            {buyError && (
              <p className="p-4 text-sm text-red-600">{buyError}</p>
            )}
            {!buyError && !buyUrl && (
              <p className="p-4 text-sm text-gray-500">正在打开购买页…</p>
            )}
            {buyUrl && (
              <iframe
                title="Buy crypto"
                src={buyUrl}
                className="buy-crypto-frame"
                allow="accelerometer; autoplay; camera; gyroscope; payment"
              />
            )}
          </>
        );
      default:
        return null;
    }
  };

  return (
    <div className={activeTab === 'fiat' ? 'buy-crypto-panel bg-gray-100' : 'min-h-screen bg-gray-100'}>
      {/* 导航栏 */}
      <nav className="app-header shrink-0 bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex">
              <div className="flex min-w-0 flex-shrink items-center gap-2">
                <h1 className="text-xl font-bold text-gray-900">
                  <Logo markClassName="h-8 w-8" />
                </h1>
                <div id="aegis-account-anchor" className="aegis-account-anchor" />
              </div>
              {/* 桌面端导航菜单 */}
              <div className="hidden sm:ml-6 sm:flex sm:space-x-8">
                {['assets', 'shield', 'market', 'fiat'].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => {
                      if (tab === 'fiat') {
                        openBuyCrypto();
                        return;
                      }
                      if (tab === 'shield') setShieldOpened(true);
                      setActiveTab(tab);
                    }}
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
            </div>

            {/* 桌面端右侧按钮 */}
            <div className="hidden sm:ml-6 sm:flex sm:items-center space-x-4">
              <div className="flex items-center space-x-3">
                <WalletConnectButton />
                <LanguageSwitcher />
                <button
                  onClick={() => navigate('/multichain')}
                  className="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 text-sm"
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
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm"
                >
                  {t('common.logout')}
                </button>
              </div>
            </div>

            {/* 移动端：连接图标 + 菜单 */}
            <div className="sm:hidden flex items-center gap-0.5">
              <WalletConnectButton />
              <button
                onClick={() => setShowMobileMenu(!showMobileMenu)}
                className="inline-flex items-center justify-center p-2 rounded-md text-gray-700 hover:text-gray-900 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                aria-label="Toggle menu"
              >
                {showMobileMenu ? (
                  <svg className="block h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                ) : (
                  <svg className="block h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* 移动端下拉菜单 */}
          {showMobileMenu && (
            <div className="sm:hidden border-t border-gray-200">
              <div className="pt-2 pb-3 space-y-1">
                {/* 导航标签 */}
                {['assets', 'shield', 'market', 'fiat'].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => {
                      if (tab === 'fiat') {
                        openBuyCrypto();
                        return;
                      }
                      if (tab === 'shield') setShieldOpened(true);
                      setActiveTab(tab);
                      setShowMobileMenu(false);
                    }}
                    className={`${
                      activeTab === tab
                        ? 'bg-blue-50 border-blue-500 text-blue-700'
                        : 'border-transparent text-gray-600 hover:bg-gray-50 hover:border-gray-300 hover:text-gray-800'
                    } block pl-3 pr-4 py-2 border-l-4 text-base font-medium w-full text-left`}
                  >
                    {t(`navigation.${tab}`)}
                  </button>
                ))}
              </div>
              
              {/* 功能按钮 */}
              <div className="pt-4 pb-3 border-t border-gray-200 space-y-2 px-4">
                <div className="px-2">
                  <LanguageSwitcher />
                </div>
                <button
                  onClick={() => {
                    navigate('/multichain');
                    setShowMobileMenu(false);
                  }}
                  className="block w-full px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 text-center text-sm font-medium"
                >
                  {t('wallet.multiChainManager')}
                </button>
                <button
                  onClick={() => {
                    setShowUserOptions(true);
                    setShowMobileMenu(false);
                  }}
                  className="block w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-center text-sm font-medium"
                >
                  {user.username}
                </button>
                <button
                  onClick={() => {
                    handleLogout();
                    setShowMobileMenu(false);
                  }}
                  className="block w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-center text-sm font-medium"
                >
                  {t('common.logout')}
                </button>
              </div>
            </div>
          )}
        </div>
      </nav>

      {/* 主要内容区域 */}
      <main className={activeTab === 'fiat' ? 'buy-crypto-main' : 'max-w-7xl mx-auto py-6 sm:px-6 lg:px-8'}>
        <div className={activeTab === 'fiat' ? 'buy-crypto-stage' : 'px-4 py-6 sm:px-0'}>
          {shieldOpened && (
            <div className={activeTab === 'shield' ? '' : 'hidden'}>
              <ShieldPanel />
            </div>
          )}
          {activeTab !== 'shield' && renderContent()}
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
