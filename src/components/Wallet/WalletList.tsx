import React, { useEffect, useState, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../../store';
import { getWallets, importWallet, createWallet } from '../../api/auth';
import { BrowserProvider, parseEther } from 'ethers';
import { setSelectedWallet } from '../../store/slices/userSlice';

interface Wallet {
  name: string;
  address: string;
  privateKey: string;
}

interface Asset {
  symbol: string;
  name: string;
  balance: string;
  contractAddress: string;
  decimals: number;     //2025.01.04
}

interface CreateWalletModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

const CreateWalletModal: React.FC<CreateWalletModalProps> = ({ onClose, onSuccess }) => {
  const { username } = useSelector((state: RootState) => state.user);
  const [walletName, setWalletName] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await createWallet(username!, walletName);
      onSuccess();
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : '创建钱包失败');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-medium">创建新钱包</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">×</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">钱包名称</label>
            <input
              type="text"
              value={walletName}
              onChange={(e) => setWalletName(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
              placeholder="例如：我的ETH钱包"
              required
            />
          </div>

          {error && (
            <div className="text-red-500 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
            disabled={isLoading}
          >
            {isLoading ? '创建中...' : '创建钱包'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface ImportWalletModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

const ImportWalletModal: React.FC<ImportWalletModalProps> = ({ onClose, onSuccess }) => {
  const { username } = useSelector((state: RootState) => state.user);
  const [walletName, setWalletName] = useState('');
  const [privateKey, setPrivateKey] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await importWallet(username!, walletName, privateKey);
      onSuccess();
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : '导入钱包失败');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-medium">导入钱包</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">×</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">钱包名称</label>
            <input
              type="text"
              value={walletName}
              onChange={(e) => setWalletName(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
              placeholder="例如：我的ETH钱包"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">私钥</label>
            <input
              type="password"
              value={privateKey}
              onChange={(e) => setPrivateKey(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg font-mono"
              placeholder="输入钱包私钥"
              required
            />
            <p className="mt-1 text-sm text-gray-500">
              请输入要导入钱包的私钥，支持带0x或不带0x前缀的格式
            </p>
          </div>

          {error && (
            <div className="text-red-500 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            disabled={isLoading}
          >
            {isLoading ? '导入中...' : '导入钱包'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface SendAssetsModalProps {
  wallet: Wallet;
  onClose: () => void;
}

const SendAssetsModal: React.FC<SendAssetsModalProps> = ({ wallet, onClose }) => {
  const userAssets = useSelector((state: RootState) => state.user.assets) || [];
  const [toAddress, setToAddress] = useState('');
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleAssetChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const asset = userAssets.find(a => a.symbol === e.target.value);
    setSelectedAsset(asset || null);
    setAmount('');
    setError('');
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (selectedAsset) {
      if (parseFloat(value) > parseFloat(selectedAsset.balance)) {
        setError('金额超过可用余额');
      } else {
        setError('');
      }
    }
    setAmount(value);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAsset) {
      setError('请选择资产');
      return;
    }

    setError('');
    setIsLoading(true);

    try {
      if (typeof window.ethereum !== 'undefined') {
        const provider = new BrowserProvider(window.ethereum);
        const signer = await provider.getSigner(wallet.privateKey);   //使用 wallet.privateKey
        
        if (selectedAsset.symbol === 'ETH') {
          const tx = {
            to: toAddress,
            value: parseEther(amount)
          };
          const transaction = await signer.sendTransaction(tx);
          await transaction.wait();
        } else {
          throw new Error('暂不支持该代币的发送');
        }
        
        onClose();
      } else {
        throw new Error('请安装 MetaMask!');
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : '发送失败');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-medium">发送资产</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">×</button>
        </div>

        <form onSubmit={handleSend} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">发送地址</label>
            <input
              type="text"
              value={toAddress}
              onChange={(e) => setToAddress(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
              placeholder="0x..."
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">选择资产</label>
            {userAssets.length === 0 ? (
              <p className="text-gray-500 mt-1">暂无可用资产</p>
            ) : (
              <select
                onChange={handleAssetChange}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
                required
                defaultValue=""
              >
                <option value="" disabled>选择资产</option>
                {userAssets.map((asset) => (
                  <option key={asset.symbol} value={asset.symbol}>
                    {asset.name} ({asset.symbol}) - 可用: {asset.balance}
                  </option>
                ))}
              </select>
            )}
          </div>

          {selectedAsset && (
            <div>
              <label className="block text-sm font-medium text-gray-700">
                金额 ({selectedAsset.symbol})
              </label>
              <input
                type="number"
                value={amount}
                onChange={handleAmountChange}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg"
                placeholder="0.0"
                step="0.000000000000000001"
                max={selectedAsset.balance}
                required
              />
              <p className="mt-1 text-sm text-gray-500">
                可用余额: {selectedAsset.balance} {selectedAsset.symbol}
              </p>
            </div>
          )}

          {error && (
            <div className="text-red-500 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            disabled={isLoading || !!error}
          >
            {isLoading ? '发送中...' : '发送'}
          </button>
        </form>
      </div>
    </div>
  );
};

const WalletList: React.FC = () => {
  const dispatch = useDispatch();
  const { username, selectedWallet } = useSelector((state: RootState) => state.user);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [showSend, setShowSend] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [detailWallet, setDetailWallet] = useState<Wallet | null>(null);

  const fetchWallets = useCallback(async () => {
    try {
      if (username) {
        const userWallets = await getWallets(username);
        setWallets(userWallets);
        
        // Automatically select the first wallet if no wallet is selected
        if (userWallets.length > 0 && !selectedWallet) {
          dispatch(setSelectedWallet(userWallets[0]));
        }
      }
    } catch (err) {
      setError('无法加载钱包信息');
      console.error('Error fetching wallets:', err);
    } finally {
      setIsLoading(false);
    }
  }, [username, dispatch, selectedWallet]);

  useEffect(() => {
    fetchWallets();
  }, [username, selectedWallet, dispatch, fetchWallets]);

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      // 这里可以添加一个提示来显示复制成功
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const handleSelectWallet = (wallet: Wallet) => {
    dispatch(setSelectedWallet(wallet));
  };

  if (isLoading) {
    return <div>加载中...</div>;
  }

  if (error) {
    return <div className="text-red-500">{error}</div>;
  }

  if (wallets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">欢迎使用 Web3 钱包</h2>
          <p className="text-gray-600">请选择以下方式开始使用：</p>
        </div>
        
        <div className="flex flex-col space-y-4 w-full max-w-md">
          <button
            onClick={() => setShowImport(true)}
            className="flex items-center justify-center px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
          >
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            导入现有钱包
          </button>
          
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center justify-center px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
          >
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            创建新钱包
          </button>
        </div>

        <div className="mt-8 text-sm text-gray-500">
          <p>选择"导入现有钱包"如果您已经有以太坊钱包</p>
          <p>选择"创建新钱包"如果您是第一次使用加密货币钱包</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-medium text-gray-900">我的钱包</h3>
        <div className="flex space-x-2">
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600"
          >
            创建钱包
          </button>
          <button
            onClick={() => setShowImport(true)}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
          >
            导入钱包
          </button>
        </div>
      </div>

      <div className="bg-white shadow overflow-hidden sm:rounded-md">
        <ul className="divide-y divide-gray-200">
          {wallets.map((wallet, index) => (
            <li key={index} className={`${selectedWallet?.address === wallet.address ? 'bg-blue-50' : ''}`}>
              <div className="px-4 py-4 sm:px-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="text-sm font-medium text-gray-900">
                      {wallet.name}
                    </div>
                    {selectedWallet?.address === wallet.address && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        当前选中
                      </span>
                    )}
                  </div>
                  <div className="ml-2 flex-shrink-0 flex space-x-2">
                    <button
                      onClick={() => handleSelectWallet(wallet)}
                      className={`px-3 py-1 rounded-md text-sm font-medium ${
                        selectedWallet?.address === wallet.address
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-white text-blue-600 border border-blue-600 hover:bg-blue-50'
                      }`}
                    >
                      {selectedWallet?.address === wallet.address ? '已选择' : '选择'}
                    </button>
                    <button
                      onClick={() => copyToClipboard(wallet.address)}
                      className="px-2 py-1 text-xs text-blue-600 hover:text-blue-800"
                    >
                      复制地址
                    </button>
                    <button
                      onClick={() => {
                        setDetailWallet(wallet);
                        setShowSend(true);
                      }}
                      className="px-2 py-1 text-xs text-blue-600 hover:text-blue-800"
                    >
                      发送资产
                    </button>
                  </div>
                </div>
                <div className="mt-2 sm:flex sm:justify-between">
                  <div className="sm:flex">
                    <div className="text-sm text-gray-500">
                      {wallet.address}
                    </div>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {showCreate && (
        <CreateWalletModal
          onClose={() => setShowCreate(false)}
          onSuccess={fetchWallets}
        />
      )}

      {showImport && (
        <ImportWalletModal
          onClose={() => setShowImport(false)}
          onSuccess={fetchWallets}
        />
      )}

      {detailWallet && showSend && (
        <SendAssetsModal
          wallet={detailWallet}
          onClose={() => {
            setDetailWallet(null);
            setShowSend(false);
          }}
        />
      )}
    </div>
  );
};

export default WalletList;