import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { 
  createMultiChainWallet,
  importWallet,
  getAllWallets, 
  getSupportedNetworks,
  MultiChainWallet 
} from '../services/multiChainWalletService';
import { clearAssets, setSelectedWallet, setWallets } from '../store/slices/userSlice';
import { getWallets, importWalletsFromMnemonic } from '../api/auth';
import { RootState } from '../store';
import { inferWalletNetwork, sameWalletAddress } from '../utils/walletAddress';
import { WalletInfo } from '../types/auth';

const MultiChainPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user } = useSelector((state: RootState) => state);
  
  const [wallets, setWalletsState] = useState<MultiChainWallet[]>([]);
  const [supportedNetworks] = useState<string[]>(getSupportedNetworks());
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [showMnemonicImportForm, setShowMnemonicImportForm] = useState(false);
  const [selectedNetworks, setSelectedNetworks] = useState<string[]>(['ETHEREUM']);
  const [walletName, setWalletName] = useState('');
  const [importPrivateKey, setImportPrivateKey] = useState('');
  const [importNetwork, setImportNetwork] = useState('ETHEREUM');
  const [importMnemonic, setImportMnemonic] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadWallets();
  }, []);

  const loadWallets = async () => {
    if (!user.username) {
      setError(t('errors.pleaseLoginFirst') || 'Please login first');
      return;
    }
    
    setLoading(true);
    try {
      const allWallets = await getAllWallets(user.username);
      setWalletsState(allWallets);
      const rawWallets = await getWallets(user.username);
      dispatch(setWallets(rawWallets));
      
    } catch (error) {
      console.error('加载钱包失败:', error);
      const message = error instanceof Error ? error.message : '';
      if (/锁定|locked/i.test(message)) return;
      setError(t('errors.loadWalletsFailed') || 'Failed to load wallets');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateWallet = async () => {
    if (!walletName.trim()) {
      setError(t('wallet.nameAndNetworksRequired') || 'Please enter wallet name');
      return;
    }

    if (selectedNetworks.length === 0) {
      setError(t('wallet.nameAndNetworksRequired') || 'Please select at least one network');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const newWallet = await createMultiChainWallet({
        name: walletName.trim(),
        networks: selectedNetworks,
        username: user.username!
      });
      
      setWalletsState(prev => [...prev, newWallet]);
      setWalletName('');
      setSelectedNetworks(['ETHEREUM']);
      setShowCreateForm(false);
      
      // 重新加载钱包列表
      await loadWallets();
      
    } catch (error) {
      console.error('创建钱包失败:', error);
      setError(t('wallet.createFailed') || 'Failed to create wallet');
    } finally {
      setLoading(false);
    }
  };

  const handleImportWallet = async () => {
    if (!importPrivateKey.trim()) {
      setError(t('wallet.nameAndPrivateKeyRequired') || 'Please enter private key');
      return;
    }

    if (!importNetwork) {
      setError(t('common.selectNetwork') || 'Please select network');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const importedWallet = await importWallet({
        name: walletName.trim(),
        network: importNetwork,
        privateKey: importPrivateKey.trim(),
        username: user.username!
      });
      
      setWalletsState(prev => [...prev, importedWallet]);
      setImportPrivateKey('');
      setImportNetwork('ETHEREUM');
      setShowImportForm(false);
      
      // 重新加载钱包列表
      await loadWallets();
      
    } catch (error) {
      console.error('导入钱包失败:', error);
      setError(t('wallet.importFailed') || 'Failed to import wallet');
    } finally {
      setLoading(false);
    }
  };

  const handleImportFromMnemonic = async () => {
    if (!importMnemonic.trim()) {
      setError(t('errors.pleaseEnterMnemonic') || 'Please enter mnemonic');
      return;
    }

    // 验证助记词格式（12个单词）
    const words = importMnemonic.trim().split(/\s+/);
    if (![12, 15, 18, 21, 24].includes(words.length)) {
      setError(t('errors.mnemonicMustBe12Words') || '请输入 12、15、18、21 或 24 个单词的助记词');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await importWalletsFromMnemonic(user.username!, importMnemonic, walletName);
      const latest = await getWallets(user.username!);
      dispatch(setWallets(latest));
      setImportMnemonic('');
      setWalletName('');
      setShowMnemonicImportForm(false);
      
      // 重新加载钱包列表
      await loadWallets();
      
    } catch (error) {
      console.error('从助记词导入钱包失败:', error);
      setError(error instanceof Error ? error.message : (t('errors.importMnemonicFailed') || '从助记词导入钱包失败'));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectWallet = (
    wallet: MultiChainWallet,
    event?: React.MouseEvent,
    networkId?: string
  ) => {
    event?.preventDefault();
    event?.stopPropagation();

    const entries = Object.entries(wallet.networks || {});
    const picked = (networkId && entries.find(([id]) => id === networkId)) || entries[0];
    if (!picked?.[1]?.address) {
      setError(t('wallet.noWalletSelected') || '该钱包没有可用地址');
      return;
    }

    const [, networkData] = picked;
    const stored = (user.wallets || []).find((item) =>
      sameWalletAddress(item.address, networkData.address)
    );
    const nextWallet: WalletInfo = stored || {
      name: wallet.name,
      address: networkData.address,
      privateKey: networkData.privateKey || ''
    };

    dispatch(setSelectedWallet(nextWallet));
    dispatch(clearAssets());
    navigate('/app');
  };

  const walletIsSelected = (wallet: MultiChainWallet) =>
    Object.values(wallet.networks || {}).some((network) =>
      sameWalletAddress(network.address, user.selectedWallet?.address)
    );

  const getNetworkDisplayName = (networkId: string, address?: string): string => {
    const inferred = inferWalletNetwork(address);
    const resolvedId =
      inferred === 'SOLANA' || inferred === 'BITCOIN' || inferred === 'SUI'
        ? inferred
        : networkId;
    const networkKey = resolvedId.toLowerCase();
    const translatedName = t(`networks.${networkKey}`);
    // 如果翻译存在且不是键本身，返回翻译
    if (translatedName && translatedName !== `networks.${networkKey}`) {
      return translatedName;
    }
    // 否则返回默认名称
    const defaultNames: { [key: string]: string } = {
      'ethereum': 'Ethereum',
      'polygon': 'Polygon',
      'arbitrum': 'Arbitrum',
      'optimism': 'Optimism',
      'base': 'Base',
      'bsc': 'BNB Chain',
      'avalanche': 'Avalanche',
      'celo': 'Celo',
      'zksync': 'zkSync Era',
      'world': 'World Chain',
      'zora': 'Zora',
      'blast': 'Blast',
      'manta': 'Manta',
      'alienx': 'AlienX',
      'bitcoin': 'Bitcoin',
      'solana': 'Solana',
      'sui': 'Sui',
      'aegis': 'Aegis',
      'aegis_mainnet': 'Aegis'
    };
    const base = defaultNames[networkKey.toLowerCase()] || networkId;
    if (resolvedId === 'AEGIS_MAINNET') return `${base} · ${t('common.mainnet')}`;
    if (resolvedId === 'AEGIS') return `${base} · ${t('common.testnet')}`;
    return base;
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* 导航栏 */}
      <nav className="app-header bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <button
                onClick={() => navigate('/app')}
                className="flex items-center text-gray-600 hover:text-gray-900 mr-4"
              >
                <svg className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                {t('common.back')}
              </button>
              <h1 className="text-xl font-bold text-gray-900">{t('common.multiChainWalletManager')}</h1>
            </div>
          </div>
        </div>
      </nav>

      {/* 主要内容区域 */}
      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          <div className="bg-white rounded-lg shadow-lg p-6">
            {/* 页面标题 */}
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                {t('wallet.multiChainManager')}
              </h2>
              <p className="text-gray-600">
                {t('common.manageMultiChainWallets')}
              </p>
            </div>

            {/* 操作按钮 */}
            <div className="flex space-x-4 mb-6">
              <button
                onClick={() => setShowCreateForm(true)}
                className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors"
              >
                {t('wallet.createWallet')}
              </button>
              <button
                onClick={() => setShowImportForm(true)}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
              >
                {t('wallet.importWallet')}
              </button>
              <button
                onClick={() => setShowMnemonicImportForm(true)}
                className="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition-colors"
              >
                {t('common.importMnemonicWallet')}
              </button>
            </div>

            {error && (
              <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
                {error}
              </div>
            )}

            {/* 创建钱包表单 */}
            {showCreateForm && (
              <div className="bg-gray-50 p-4 rounded-lg mb-6">
                <h3 className="text-lg font-semibold mb-4">{t('common.createMultiChainWallet')}</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('wallet.name')}
                    </label>
                    <input
                      type="text"
                      value={walletName}
                      onChange={(e) => setWalletName(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder={t('common.enterWalletName')}
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('common.selectNetworks')}
                    </label>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                      {supportedNetworks.map(network => (
                        <label key={network} className="flex items-center space-x-2">
                          <input
                            type="checkbox"
                            checked={selectedNetworks.includes(network)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedNetworks(prev => [...prev, network]);
                              } else {
                                setSelectedNetworks(prev => prev.filter(n => n !== network));
                              }
                            }}
                            className="rounded"
                          />
                          <span className="text-sm">{getNetworkDisplayName(network)}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  
                  <div className="flex space-x-4">
                    <button
                      onClick={handleCreateWallet}
                      disabled={loading}
                      className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:opacity-50"
                    >
                      {loading ? t('common.creating') : t('wallet.createWallet')}
                    </button>
                    <button
                      onClick={() => setShowCreateForm(false)}
                      className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 导入钱包表单 */}
            {showImportForm && (
              <div className="bg-gray-50 p-4 rounded-lg mb-6">
                <h3 className="text-lg font-semibold mb-4">{t('wallet.importWallet')}</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('wallet.privateKey')}
                    </label>
                    <input
                      type="password"
                      value={importPrivateKey}
                      onChange={(e) => setImportPrivateKey(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder={t('wallet.enterPrivateKey')}
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('common.selectNetwork')}
                    </label>
                    <select
                      value={importNetwork}
                      onChange={(e) => setImportNetwork(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {supportedNetworks.map(network => (
                        <option key={network} value={network}>
                          {getNetworkDisplayName(network)}
                        </option>
                      ))}
                    </select>
                  </div>
                  
                  <div className="flex space-x-4">
                    <button
                      onClick={handleImportWallet}
                      disabled={loading}
                      className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50"
                    >
                      {loading ? t('common.importing') : t('wallet.importWallet')}
                    </button>
                    <button
                      onClick={() => setShowImportForm(false)}
                      className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 助记词导入表单 */}
            {showMnemonicImportForm && (
              <div className="bg-gray-50 p-4 rounded-lg mb-6">
                <h3 className="text-lg font-semibold mb-4">{t('common.importMnemonicWalletTitle')}</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('wallet.name')}
                    </label>
                    <input
                      type="text"
                      value={walletName}
                      onChange={(e) => setWalletName(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      placeholder={t('common.enterWalletNameOptional')}
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('common.mnemonic')}
                    </label>
                    <textarea
                      value={importMnemonic}
                      onChange={(e) => setImportMnemonic(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      placeholder={t('common.enterMnemonic')}
                      rows={3}
                    />
                    <p className="text-sm text-gray-500 mt-1">
                      {t('common.autoCreateWallets')}
                    </p>
                  </div>
                  
                  <div className="flex space-x-4">
                    <button
                      onClick={handleImportFromMnemonic}
                      disabled={loading}
                      className="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 disabled:opacity-50"
                    >
                      {loading ? t('common.importing') : t('common.importMnemonicWallet')}
                    </button>
                    <button
                      onClick={() => setShowMnemonicImportForm(false)}
                      className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 钱包列表 */}
            <div>
              <h3 className="text-lg font-semibold mb-4">{t('common.myWallets')}</h3>
              {loading ? (
                <div className="flex justify-center items-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                </div>
              ) : wallets.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  {t('common.noWalletsCreateImport')}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {wallets.map((wallet) => {
                    const selected = walletIsSelected(wallet);
                    return (
                    <div
                      key={wallet.id}
                      className={`border rounded-lg p-4 hover:shadow-md transition-shadow ${
                        selected ? 'border-blue-500 bg-blue-50' : 'border-gray-200'
                      }`}
                    >
                      <div className="flex justify-between items-start mb-2 gap-2">
                        <h4 className="font-semibold text-gray-900">{wallet.name}</h4>
                        <button
                          type="button"
                          onClick={(event) => handleSelectWallet(wallet, event)}
                          className={`px-3 py-1 text-sm rounded shrink-0 ${
                            selected
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-blue-500 text-white hover:bg-blue-600'
                          }`}
                        >
                          {selected ? t('common.selected') : t('common.select')}
                        </button>
                      </div>
                      <div className="space-y-1">
                        {Object.entries(wallet.networks).map(([networkId, networkInfo]) => (
                          <button
                            type="button"
                            key={networkId}
                            onClick={(event) => handleSelectWallet(wallet, event, networkId)}
                            className="w-full text-left text-sm text-gray-600 rounded px-1 py-0.5 hover:bg-white"
                          >
                            <span className="font-medium">{getNetworkDisplayName(networkId, networkInfo.address)}:</span>
                            <span className="ml-2 font-mono">{networkInfo.address.slice(0, 8)}...{networkInfo.address.slice(-6)}</span>
                            {(inferWalletNetwork(networkInfo.address) === 'BITCOIN' || inferWalletNetwork(networkInfo.address) === 'SUI') && (
                              <span className="ml-2 text-[11px] text-gray-500">仅收发</span>
                            )}
                            {(inferWalletNetwork(networkInfo.address) === 'ETHEREUM' || inferWalletNetwork(networkInfo.address) === 'SOLANA') && (
                              <span className="ml-2 text-[11px] text-gray-500">可连接网站</span>
                            )}
                          </button>
                        ))}
                      </div>
                      <div className="text-xs text-gray-400 mt-2">
                        {t('common.createTime')}: {new Date(wallet.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default MultiChainPage;
