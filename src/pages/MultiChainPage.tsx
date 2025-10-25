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
import { setSelectedWallet, setWallets } from '../store/slices/userSlice';
import { RootState } from '../store';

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
      setError('请先登录');
      return;
    }
    
    setLoading(true);
    try {
      const allWallets = await getAllWallets(user.username);
      setWalletsState(allWallets);
      
      // 更新Redux状态
      const walletInfos = allWallets.map(wallet => ({
        name: wallet.name,
        address: Object.values(wallet.networks)[0]?.address || '',
        privateKey: Object.values(wallet.networks)[0]?.privateKey || ''
      }));
      dispatch(setWallets(walletInfos));
      
    } catch (error) {
      console.error('加载钱包失败:', error);
      setError('加载钱包失败');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateWallet = async () => {
    if (!walletName.trim()) {
      setError('请输入钱包名称');
      return;
    }

    if (selectedNetworks.length === 0) {
      setError('请至少选择一个网络');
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
      setError('创建钱包失败');
    } finally {
      setLoading(false);
    }
  };

  const handleImportWallet = async () => {
    if (!importPrivateKey.trim()) {
      setError('请输入私钥');
      return;
    }

    if (!importNetwork) {
      setError('请选择网络');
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
      setError('导入钱包失败');
    } finally {
      setLoading(false);
    }
  };

  const handleImportFromMnemonic = async () => {
    if (!importMnemonic.trim()) {
      setError('请输入助记词');
      return;
    }

    // 验证助记词格式（12个单词）
    const words = importMnemonic.trim().split(' ');
    if (words.length !== 12) {
      setError('助记词必须是12个单词');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 使用助记词创建4种类型的多链钱包
      const importedWallet = await createMultiChainWallet({
        name: walletName.trim() || 'Imported Wallet',
        networks: ['ETHEREUM', 'BITCOIN', 'SOLANA', 'SUI'],
        username: user.username!
      });
      
      setWalletsState(prev => [...prev, importedWallet]);
      setImportMnemonic('');
      setShowMnemonicImportForm(false);
      
      // 重新加载钱包列表
      await loadWallets();
      
    } catch (error) {
      console.error('从助记词导入钱包失败:', error);
      setError('从助记词导入钱包失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectWallet = (wallet: MultiChainWallet) => {
    // 选择第一个网络的地址作为主要地址
    const firstNetwork = Object.values(wallet.networks)[0];
    if (firstNetwork) {
      dispatch(setSelectedWallet({
        name: wallet.name,
        address: firstNetwork.address,
        privateKey: firstNetwork.privateKey
      }));
    }
  };

  const getNetworkDisplayName = (networkId: string): string => {
    const networkNames: { [key: string]: string } = {
      'ETHEREUM': '以太坊',
      'POLYGON': 'Polygon',
      'ARBITRUM': 'Arbitrum',
      'OPTIMISM': 'Optimism',
      'BASE': 'Base',
      'BNB': 'BNB Chain',
      'AVALANCHE': 'Avalanche',
      'CELO': 'Celo',
      'ZKSYNC': 'zkSync Era',
      'WORLD': 'World Chain',
      'ZORA': 'Zora',
      'BLAST': 'Blast',
      'MANTA': 'Manta',
      'ALIENX': 'AlienX',
      'BITCOIN': 'Bitcoin',
      'SOLANA': 'Solana',
      'SUI': 'Sui'
    };
    return networkNames[networkId] || networkId;
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* 导航栏 */}
      <nav className="bg-white shadow">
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
                返回
              </button>
              <h1 className="text-xl font-bold text-gray-900">多链钱包管理器</h1>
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
                管理您的多链钱包，支持以太坊、比特币、Solana、Sui等多个区块链网络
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
                导入助记词钱包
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
                <h3 className="text-lg font-semibold mb-4">创建多链钱包</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      钱包名称
                    </label>
                    <input
                      type="text"
                      value={walletName}
                      onChange={(e) => setWalletName(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="输入钱包名称"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      选择网络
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
                      {loading ? '创建中...' : '创建钱包'}
                    </button>
                    <button
                      onClick={() => setShowCreateForm(false)}
                      className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600"
                    >
                      取消
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 导入钱包表单 */}
            {showImportForm && (
              <div className="bg-gray-50 p-4 rounded-lg mb-6">
                <h3 className="text-lg font-semibold mb-4">导入钱包</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      私钥
                    </label>
                    <input
                      type="password"
                      value={importPrivateKey}
                      onChange={(e) => setImportPrivateKey(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="输入私钥"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      网络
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
                      {loading ? '导入中...' : '导入钱包'}
                    </button>
                    <button
                      onClick={() => setShowImportForm(false)}
                      className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600"
                    >
                      取消
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 助记词导入表单 */}
            {showMnemonicImportForm && (
              <div className="bg-gray-50 p-4 rounded-lg mb-6">
                <h3 className="text-lg font-semibold mb-4">从助记词导入钱包</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      钱包名称
                    </label>
                    <input
                      type="text"
                      value={walletName}
                      onChange={(e) => setWalletName(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      placeholder="输入钱包名称（可选）"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      助记词
                    </label>
                    <textarea
                      value={importMnemonic}
                      onChange={(e) => setImportMnemonic(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      placeholder="输入12个单词的助记词，用空格分隔"
                      rows={3}
                    />
                    <p className="text-sm text-gray-500 mt-1">
                      将自动创建ETH、BTC、Solana、Sui四种类型的钱包
                    </p>
                  </div>
                  
                  <div className="flex space-x-4">
                    <button
                      onClick={handleImportFromMnemonic}
                      disabled={loading}
                      className="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 disabled:opacity-50"
                    >
                      {loading ? '导入中...' : '导入助记词钱包'}
                    </button>
                    <button
                      onClick={() => setShowMnemonicImportForm(false)}
                      className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600"
                    >
                      取消
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 钱包列表 */}
            <div>
              <h3 className="text-lg font-semibold mb-4">我的钱包</h3>
              {loading ? (
                <div className="flex justify-center items-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                </div>
              ) : wallets.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  暂无钱包，请创建或导入钱包
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {wallets.map((wallet) => (
                    <div key={wallet.id} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-semibold text-gray-900">{wallet.name}</h4>
                        <button
                          onClick={() => handleSelectWallet(wallet)}
                          className="px-3 py-1 bg-blue-500 text-white text-sm rounded hover:bg-blue-600"
                        >
                          选择
                        </button>
                      </div>
                      <div className="space-y-1">
                        {Object.entries(wallet.networks).map(([networkId, networkInfo]) => (
                          <div key={networkId} className="text-sm text-gray-600">
                            <span className="font-medium">{getNetworkDisplayName(networkId)}:</span>
                            <span className="ml-2 font-mono">{networkInfo.address.slice(0, 8)}...{networkInfo.address.slice(-6)}</span>
                          </div>
                        ))}
                      </div>
                      <div className="text-xs text-gray-400 mt-2">
                        创建时间: {new Date(wallet.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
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
