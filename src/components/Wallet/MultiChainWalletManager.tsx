import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  createMultiChainWallet, 
  importWallet, 
  getAllWallets, 
  getSupportedNetworks,
  MultiChainWallet 
} from '../../services/multiChainWalletService';
import { fetchWalletBalances } from '../../services/walletService';
import { useDispatch, useSelector } from 'react-redux';
import { setSelectedWallet, setWallets } from '../../store/slices/userSlice';
import { RootState } from '../../store';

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

  const loadWallets = () => {
    const allWallets = getAllWallets();
    setWalletsState(allWallets);
  };

  const handleCreateWallet = async () => {
    if (!walletName.trim() || selectedNetworks.length === 0) {
      setError(t('wallet.nameAndNetworksRequired'));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const newWallet = await createMultiChainWallet({
        name: walletName,
        networks: selectedNetworks
      });

      setWalletsState(prev => [...prev, newWallet]);
      setWalletName('');
      setSelectedNetworks(['ETHEREUM']);
      setShowCreateForm(false);
      
      // 更新Redux状态 - 将MultiChainWallet转换为WalletInfo格式
      const allWallets = getAllWallets();
      const walletInfos = allWallets.map(wallet => ({
        name: wallet.name,
        address: Object.values(wallet.networks)[0]?.address || '',
        privateKey: Object.values(wallet.networks)[0]?.privateKey || ''
      }));
      dispatch(setWallets(walletInfos));
      
      // 选择新创建的钱包
      dispatch(setSelectedWallet({
        name: newWallet.name,
        address: newWallet.networks[selectedNetworks[0]]?.address || '',
        privateKey: newWallet.networks[selectedNetworks[0]]?.privateKey || ''
      }));

      // 获取余额
      for (const networkId of selectedNetworks) {
        await fetchWalletBalances(networkId);
      }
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

    setLoading(true);
    setError(null);

    try {
      const importedWallet = await importWallet({
        name: walletName,
        network: importNetwork,
        privateKey: importPrivateKey
      });

      setWalletsState(prev => [...prev, importedWallet]);
      setWalletName('');
      setImportPrivateKey('');
      setImportNetwork('ETHEREUM');
      setShowImportForm(false);
      
      // 更新Redux状态 - 将MultiChainWallet转换为WalletInfo格式
      const allWallets = getAllWallets();
      const walletInfos = allWallets.map(wallet => ({
        name: wallet.name,
        address: Object.values(wallet.networks)[0]?.address || '',
        privateKey: Object.values(wallet.networks)[0]?.privateKey || ''
      }));
      dispatch(setWallets(walletInfos));
      
      // 选择导入的钱包
      dispatch(setSelectedWallet({
        name: importedWallet.name,
        address: importedWallet.networks[importNetwork]?.address || '',
        privateKey: importedWallet.networks[importNetwork]?.privateKey || ''
      }));

      // 获取余额
      await fetchWalletBalances(importNetwork);
    } catch (error) {
      console.error('导入钱包失败:', error);
      setError(t('wallet.importFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectWallet = (wallet: MultiChainWallet) => {
    // 选择第一个可用的网络地址
    const firstNetwork = Object.keys(wallet.networks)[0];
    if (firstNetwork) {
      dispatch(setSelectedWallet({
        name: wallet.name,
        address: wallet.networks[firstNetwork].address,
        privateKey: wallet.networks[firstNetwork].privateKey
      }));
    }
  };

  const toggleNetwork = (networkId: string) => {
    setSelectedNetworks(prev => 
      prev.includes(networkId) 
        ? prev.filter(id => id !== networkId)
        : [...prev, networkId]
    );
  };

  const getNetworkDisplayName = (networkId: string) => {
    const networkNames: { [key: string]: string } = {
      'ETHEREUM': 'Ethereum',
      'BITCOIN': 'Bitcoin',
      'SOLANA': 'Solana',
      'SUI': 'Sui',
      'POLYGON': 'Polygon',
      'ARBITRUM': 'Arbitrum',
      'OPTIMISM': 'Optimism',
      'BNB': 'BNB Chain',
      'AVALANCHE': 'Avalanche',
      'BLAST': 'Blast',
      'MANTA': 'Manta',
      'ALIENX': 'AlienX'
    };
    return networkNames[networkId] || networkId;
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold">{t('wallet.multiChainWalletManager')}</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-2xl"
          >
            ×
          </button>
        </div>

        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        {/* 操作按钮 */}
        <div className="flex gap-4 mb-6">
          <button
            onClick={() => {
              setShowCreateForm(true);
              setShowImportForm(false);
              setError(null);
            }}
            className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
          >
            {t('wallet.createWallet')}
          </button>
          <button
            onClick={() => {
              setShowImportForm(true);
              setShowCreateForm(false);
              setError(null);
            }}
            className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600"
          >
            {t('wallet.importWallet')}
          </button>
        </div>

        {/* 创建钱包表单 */}
        {showCreateForm && (
          <div className="border rounded-lg p-4 mb-6">
            <h3 className="text-lg font-semibold mb-4">{t('wallet.createNewWallet')}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">{t('wallet.walletName')}</label>
                <input
                  type="text"
                  value={walletName}
                  onChange={(e) => setWalletName(e.target.value)}
                  className="w-full border rounded px-3 py-2"
                  placeholder={t('wallet.enterWalletName')}
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-2">{t('wallet.selectNetworks')}</label>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  {supportedNetworks.map(networkId => (
                    <label key={networkId} className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={selectedNetworks.includes(networkId)}
                        onChange={() => toggleNetwork(networkId)}
                        className="rounded"
                      />
                      <span className="text-sm">{getNetworkDisplayName(networkId)}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleCreateWallet}
                  disabled={loading}
                  className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 disabled:opacity-50"
                >
                  {loading ? t('common.creating') : t('wallet.create')}
                </button>
                <button
                  onClick={() => setShowCreateForm(false)}
                  className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 导入钱包表单 */}
        {showImportForm && (
          <div className="border rounded-lg p-4 mb-6">
            <h3 className="text-lg font-semibold mb-4">{t('wallet.importWallet')}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">{t('wallet.walletName')}</label>
                <input
                  type="text"
                  value={walletName}
                  onChange={(e) => setWalletName(e.target.value)}
                  className="w-full border rounded px-3 py-2"
                  placeholder={t('wallet.enterWalletName')}
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-2">{t('wallet.selectNetwork')}</label>
                <select
                  value={importNetwork}
                  onChange={(e) => setImportNetwork(e.target.value)}
                  className="w-full border rounded px-3 py-2"
                >
                  {supportedNetworks.map(networkId => (
                    <option key={networkId} value={networkId}>
                      {getNetworkDisplayName(networkId)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">{t('wallet.privateKey')}</label>
                <textarea
                  value={importPrivateKey}
                  onChange={(e) => setImportPrivateKey(e.target.value)}
                  className="w-full border rounded px-3 py-2 h-20"
                  placeholder={t('wallet.enterPrivateKey')}
                />
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleImportWallet}
                  disabled={loading}
                  className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600 disabled:opacity-50"
                >
                  {loading ? t('common.importing') : t('wallet.import')}
                </button>
                <button
                  onClick={() => setShowImportForm(false)}
                  className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 钱包列表 */}
        <div>
          <h3 className="text-lg font-semibold mb-4">{t('wallet.existingWallets')}</h3>
          {wallets.length === 0 ? (
            <p className="text-gray-500">{t('wallet.noWalletsFound')}</p>
          ) : (
            <div className="space-y-4">
              {wallets.map(wallet => (
                <div
                  key={wallet.id}
                  className={`border rounded-lg p-4 cursor-pointer hover:bg-gray-50 ${
                    user.selectedWallet?.name === wallet.name ? 'bg-blue-50 border-blue-500' : ''
                  }`}
                  onClick={() => handleSelectWallet(wallet)}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-semibold">{wallet.name}</h4>
                      <p className="text-sm text-gray-500">
                        {Object.keys(wallet.networks).map(networkId => 
                          getNetworkDisplayName(networkId)
                        ).join(', ')}
                      </p>
                      <p className="text-xs text-gray-400">
                        {new Date(wallet.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600">
                        {Object.keys(wallet.networks).length} {t('wallet.networks')}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MultiChainWalletManager;
