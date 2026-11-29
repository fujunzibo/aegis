import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  createMultiChainWallet,
  importWallet,
  getAllWallets, 
  getSupportedNetworks,
  MultiChainWallet 
} from '../../services/multiChainWalletService';
import { useDispatch, useSelector } from 'react-redux';
import { clearAssets, setSelectedWallet, setWallets } from '../../store/slices/userSlice';
import { getWallets } from '../../api/auth';
import { RootState } from '../../store';
import { sameWalletAddress } from '../../utils/walletAddress';

interface MultiChainWalletManagerProps {
  onClose: () => void;
}

const MultiChainWalletManager: React.FC<MultiChainWalletManagerProps> = ({ onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { user } = useSelector((state: RootState) => state);
  
  const [wallets, setWalletsState] = useState<MultiChainWallet[]>([]);
  const [supportedNetworks] = useState<string[]>(getSupportedNetworks());
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [selectedNetworks, setSelectedNetworks] = useState<string[]>(['ETHEREUM']);
  const [walletName, setWalletName] = useState('');
  const [importPrivateKey, setImportPrivateKey] = useState('');
  const [importNetwork, setImportNetwork] = useState('ETHEREUM');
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
      const rawWallets = await getWallets(user.username);
      dispatch(setWallets(rawWallets));
      
    } catch (error) {
      console.error('加载钱包失败:', error);
      setError('加载钱包失败');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateWallet = async () => {
    if (!walletName.trim() || selectedNetworks.length === 0) {
      setError(t('wallet.nameAndNetworksRequired'));
      return;
    }

    if (!user.username) {
      setError('请先登录');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await createMultiChainWallet({
        name: walletName,
        networks: selectedNetworks,
        username: user.username
      });

      // 重新加载钱包列表
      await loadWallets();
      
      setWalletName('');
      setSelectedNetworks(['ETHEREUM']);
      setShowCreateForm(false);

      setError(null);
    } catch (error) {
      console.error('创建钱包失败:', error);
      setError(t('wallet.createFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleImportWallet = async () => {
    if (!walletName.trim() || !importPrivateKey.trim()) {
      setError(t('wallet.nameAndPrivateKeyRequired'));
      return;
    }

    if (!user.username) {
      setError('请先登录');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await importWallet({
        name: walletName,
        network: importNetwork,
        privateKey: importPrivateKey,
        username: user.username
      });

      // 重新加载钱包列表
      await loadWallets();
      
      setWalletName('');
      setImportPrivateKey('');
      setImportNetwork('ETHEREUM');
      setShowImportForm(false);

      setError(null);
    } catch (error) {
      console.error('导入钱包失败:', error);
      setError(t('wallet.importFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectWallet = (wallet: MultiChainWallet, event?: React.MouseEvent) => {
    event?.preventDefault();
    event?.stopPropagation();
    const networkData = Object.values(wallet.networks || {})[0];
    if (!networkData?.address) {
      setError('该钱包没有可用地址');
      return;
    }
    const stored = (user.wallets || []).find((item) =>
      sameWalletAddress(item.address, networkData.address)
    );
    dispatch(setSelectedWallet(stored || {
      name: wallet.name,
      address: networkData.address,
      privateKey: networkData.privateKey || ''
    }));
    dispatch(clearAssets());
    onClose();
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString('zh-CN');
  };

  const getNetworkDisplayName = (networkId: string) => {
    const networkNames: { [key: string]: string } = {
      'ETHEREUM': '以太坊',
      'POLYGON': 'Polygon',
      'ARBITRUM': 'Arbitrum',
      'OPTIMISM': 'Optimism',
      'BASE': 'Base',
      'BNB': 'BNB Chain',
      'AVALANCHE': 'Avalanche',
      'CELO': 'Celo',
      'ZKSYNC_ERA': 'zkSync Era',
      'WORLD_CHAIN': 'World Chain',
      'ZORA': 'Zora',
      'BLAST': 'Blast',
      'MANTA': 'Manta',
      'ALIENX': 'AlienX',
      'BITCOIN': '比特币',
      'SOLANA': 'Solana',
      'SUI': 'Sui',
      'AEGIS': 'Aegis Testnet',
      'AEGIS_MAINNET': 'Aegis'
    };
    return networkNames[networkId] || networkId;
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-4xl max-h-[80vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">
            {t('wallet.multiChainManager')}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-2xl"
          >
            ×
          </button>
        </div>

        {/* 操作按钮 */}
        <div className="flex space-x-4 mb-6">
          <button
            onClick={() => setShowCreateForm(true)}
            className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600"
          >
            {t('wallet.createWallet')}
          </button>
          <button
            onClick={() => setShowImportForm(true)}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
          >
            {t('wallet.importWallet')}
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
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="请输入钱包名称"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  选择网络
                </label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {supportedNetworks.map(network => (
                    <label key={network} className="flex items-center">
                      <input
                        type="checkbox"
                        checked={selectedNetworks.includes(network)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedNetworks([...selectedNetworks, network]);
                          } else {
                            setSelectedNetworks(selectedNetworks.filter(n => n !== network));
                          }
                        }}
                        className="mr-2"
                      />
                      <span className="text-sm">{getNetworkDisplayName(network)}</span>
                    </label>
                  ))}
                </div>
              </div>
              
              <div className="flex space-x-2">
                <button
                  onClick={handleCreateWallet}
                  disabled={loading}
                  className="px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600 disabled:opacity-50"
                >
                  {loading ? '创建中...' : '创建钱包'}
                </button>
                <button
                  onClick={() => setShowCreateForm(false)}
                  className="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600"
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
                  钱包名称
                </label>
                <input
                  type="text"
                  value={walletName}
                  onChange={(e) => setWalletName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="请输入钱包名称"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  选择网络
                </label>
                <select
                  value={importNetwork}
                  onChange={(e) => setImportNetwork(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {supportedNetworks.map(network => (
                    <option key={network} value={network}>
                      {getNetworkDisplayName(network)}
                    </option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  私钥
                </label>
                <textarea
                  value={importPrivateKey}
                  onChange={(e) => setImportPrivateKey(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="请输入私钥"
                  rows={3}
                />
              </div>
              
              <div className="flex space-x-2">
                <button
                  onClick={handleImportWallet}
                  disabled={loading}
                  className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50"
                >
                  {loading ? '导入中...' : '导入钱包'}
                </button>
                <button
                  onClick={() => setShowImportForm(false)}
                  className="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600"
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
            <p className="mt-2 text-gray-600">加载钱包中...</p>
          </div>
        ) : (
          <div>
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-gray-700 mb-4">
                现有钱包
              </h3>
              
              {wallets.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <p>暂无钱包</p>
                  <p className="text-sm mt-2">钱包信息将从 users.json 文件中加载</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {wallets.map((wallet) => (
                    <div
                      key={wallet.id}
                      className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 cursor-pointer"
                      onClick={() => handleSelectWallet(wallet)}
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <h4 className="text-lg font-medium text-gray-800 mb-2">
                            {wallet.name}
                          </h4>
                          <div className="text-sm text-gray-600 mb-2">
                            支持网络: {Object.keys(wallet.networks).map(getNetworkDisplayName).join(', ')}
                          </div>
                          <div className="text-sm text-gray-500">
                            创建时间: {formatDate(wallet.createdAt)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm text-gray-500 mb-1">
                            {Object.keys(wallet.networks).length} 个网络
                          </div>
                          <button
                            type="button"
                            onClick={(e) => handleSelectWallet(wallet, e)}
                            className="px-3 py-1 bg-blue-500 text-white text-sm rounded hover:bg-blue-600"
                          >
                            选择
                          </button>
                        </div>
                      </div>
                      
                      {/* 显示各网络地址 */}
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        <div className="text-sm text-gray-600 mb-2">网络地址:</div>
                        <div className="space-y-1">
                          {Object.entries(wallet.networks).map(([networkId, networkData]) => (
                            <div key={networkId} className="flex justify-between items-center text-xs">
                              <span className="text-gray-500">
                                {getNetworkDisplayName(networkId)}:
                              </span>
                              <span className="font-mono text-gray-700 truncate ml-2">
                                {networkData.address}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="text-center text-sm text-gray-500">
              <p>钱包信息从 users.json 文件中加载和保存</p>
              <p>支持创建和导入多链钱包</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MultiChainWalletManager;