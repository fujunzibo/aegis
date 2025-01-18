import React, { useEffect, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../../store';
import { setAssets } from '../../store/slices/walletSlice';
import { NETWORKS } from '../../utils/constants';
import { fetchAllNetworkAssets, fetchWalletBalances } from '../../services/walletService';
import { getBatchTokenPrices } from '../../services/price';
import { ALL_NETWORKS_ID } from '../NetworkSelector/NetworkSelector';
import { CryptoAsset } from '../../api/mockMarketData';

interface AssetListProps {
  selectedNetwork: string;
}

interface Asset {
  symbol: string;
  name: string;
  icon: string;
  balance: string;
  price: string;
  value: string;
  network: string;
  address: string;
  decimals: number;
  contractAddress: string;
}

interface NetworkConfig {
  name: string;
  chainId: number;
  rpcUrl: string;
  explorer: string;
  symbol: string;
}

type NetworksType = {
  [key: string]: NetworkConfig;
} & typeof NETWORKS;

const AssetsList: React.FC<AssetListProps> = ({ selectedNetwork }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { currentWallet, assets } = useSelector((state: RootState) => state.wallet);
  const marketAssets = useSelector((state: RootState) => state.market.assets);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [displayAssets, setDisplayAssets] = useState<Asset[]>([]);
  // 移除未使用的状态

  // 从市场数据中获取资产信息
  const getAssetInfo = useCallback((symbol: string): Partial<CryptoAsset> => {
    const marketAsset = marketAssets.find(asset => asset.symbol.toLowerCase() === symbol.toLowerCase());
    return marketAsset || { name: symbol, icon: '/icons/eth.svg' }; // 默认使用 ETH 图标
  }, [marketAssets]);

  // 添加价格和资产缓存状态
  const [priceCache, setPriceCache] = useState<Map<string, { price: string; timestamp: number }>>(new Map());
  const PRICE_CACHE_DURATION = 600000; // 10分钟缓存
  const BATCH_SIZE = 50; // 增加批处理大小到50
  const UPDATE_INTERVAL = 30000; // 30秒更新一次最新数据

  // 获取缓存的价格
  const getCachedPrice = useCallback((symbol: string, network: string) => {
    const key = `${symbol}_${network}`;
    const cached = priceCache.get(key);
    if (cached && Date.now() - cached.timestamp < PRICE_CACHE_DURATION) {
      return cached.price;
    }
    return null;
  }, [priceCache]);

  // 预处理资产数据
  const preprocessAssets = useCallback((rawAssets: Asset[]) => {
    const validAssets = rawAssets.filter(asset => parseFloat(asset.balance || '0') > 0);
    const assetMap = new Map<string, Asset>();
    
    validAssets.forEach(asset => {
      const key = `${asset.network}-${asset.symbol}`;
      assetMap.set(key, {
        ...asset,
        name: asset.name || asset.symbol,
        icon: asset.icon || `/icons/${asset.symbol.toLowerCase()}.svg`,
        price: asset.price || '0',
        value: asset.value || '0'
      });
    });
    
    return assetMap;
  }, []);

  // 批量获取价格
  const batchGetPrices = useCallback(async (assets: Map<string, Asset>) => {
    const priceRequests = Array.from(assets.values()).map(asset => ({
      symbol: asset.symbol,
      network: asset.network
    }));

    const prices = await getBatchTokenPrices(priceRequests);
    return prices;
  }, []);

  // 分批处理资产
  const processBatchAssets = useCallback(async (assets: Map<string, Asset>, useCachedPrices: boolean = false) => {
    const processedAssets: Asset[] = [];
    const assetsArray = Array.from(assets.values());
    const batches = Math.ceil(assetsArray.length / BATCH_SIZE);
    
    for (let i = 0; i < batches; i++) {
      const batchAssets = assetsArray.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE);
      const batchPrices = useCachedPrices ? 
        new Map(batchAssets.map(asset => [
          `${asset.symbol}_${asset.network}`,
          getCachedPrice(asset.symbol, asset.network) || '0'
        ])) :
        await batchGetPrices(new Map(batchAssets.map(asset => [`${asset.network}-${asset.symbol}`, asset])));

  const batchResults = batchAssets
    .filter((asset): asset is Asset => !!asset.symbol && !!asset.network)
    .map(asset => {
      const price = (batchPrices.get(`${asset.symbol}_${asset.network}`) || '0').toString();
      const value = ((parseFloat(asset.balance || '0') * parseFloat(price || '0')).toFixed(2)).toString();
      const assetInfo = getAssetInfo(asset.symbol);

        if (!useCachedPrices) {
          setPriceCache(prev => new Map(prev).set(`${asset.symbol}_${asset.network}`, {
            price: price.toString(),
            timestamp: Date.now()
          }));
        }

        return {
          ...asset,
          name: assetInfo.name || asset.symbol,
          icon: assetInfo.icon || `/icons/${asset.symbol.toLowerCase()}.svg`,
          price,
          value
        };
      });

      const validResults = batchResults.filter((result): result is Asset => result !== null);
      processedAssets.push(...validResults);
      
      // 只在每批次完成时更新一次显示
      if (processedAssets.length > 0) {
        const sortedAssets = [...processedAssets].sort((a, b) => 
          parseFloat(b.value) - parseFloat(a.value)
        );
        setDisplayAssets(sortedAssets);
      }
    }

    return processedAssets;
  }, [getCachedPrice, getAssetInfo]);

  // 更新资产显示
  const updateDisplayAssets = useCallback(async (rawAssets: Asset[], useCachedPrices: boolean = false) => {
    try {
      const assetsMap = preprocessAssets(rawAssets);
      if (assetsMap.size === 0) {
        setDisplayAssets([]);
        return;
      }

      const processedAssets = await processBatchAssets(assetsMap, useCachedPrices);
      const sortedAssets = processedAssets.sort((a, b) => 
        parseFloat(b.value) - parseFloat(a.value)
      );
      
      setDisplayAssets(sortedAssets);
      dispatch(setAssets(sortedAssets));

    } catch (error) {
      console.error('Error updating assets:', error);
    }
  }, [dispatch, processBatchAssets, preprocessAssets]);

  useEffect(() => {
    const fetchBalances = async () => {
      if (!currentWallet) {
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        setError(null);

        const normalizedSelectedNetwork = selectedNetwork.toUpperCase();
        
  // 过滤资产的函数
  const filterAssets = (rawAssets: Partial<Asset>[]) => {
    return rawAssets.filter((asset): asset is Asset => {
      if (!asset.symbol || !asset.balance || !asset.network) return false;
      const hasBalance = parseFloat(asset.balance || '0') > 0;
      return hasBalance && (
        normalizedSelectedNetwork === ALL_NETWORKS_ID || 
        asset.network === normalizedSelectedNetwork
      );
    }) as Asset[];
  };

  // 1. 先显示缓存数据
  const filteredAssets = filterAssets(assets || []);
  await updateDisplayAssets(filteredAssets, true);
        setIsLoading(false);

        // 2. 后台更新最新数据
        if (normalizedSelectedNetwork === ALL_NETWORKS_ID) {
          await fetchAllNetworkAssets();
        } else {
          await fetchWalletBalances(normalizedSelectedNetwork);
        }

        // 3. 使用最新数据更新显示
        const updatedFilteredAssets = filterAssets(assets);
        await updateDisplayAssets(updatedFilteredAssets, false);

      } catch (error) {
        console.error('Error fetching balances:', error);
        setError(t('assets.errorFetchingBalances'));
      }
    };

    // 初始获取数据
    fetchBalances();

    // 设置定期更新
    const timer = setInterval(() => {
      if (currentWallet) {
        fetchBalances();
      }
    }, UPDATE_INTERVAL);

    setUpdateTimer(timer);

    // 清理定时器
    return () => {
      if (timer) {
        clearInterval(timer);
      }
    };
  }, [dispatch, currentWallet, selectedNetwork, t, assets, updateDisplayAssets, UPDATE_INTERVAL]);

  const calculateTotalValue = () => {
    return displayAssets.reduce((total, asset) => {
      return total + parseFloat(asset.value || '0');
    }, 0).toFixed(2);
  };

  const getNetworkName = (networkKey: string) => {
    const networks = NETWORKS as NetworksType;
    return networks[networkKey]?.name || networkKey;
  };

  if (!currentWallet) {
    return (
      <div className="text-center p-6">
        <p className="text-gray-600">{t('assets.noWalletSelected')}</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center p-6">
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white overflow-hidden shadow rounded-lg">
        <div className="p-6">
          <h2 className="text-2xl font-bold text-gray-900">
            {t('assets.totalValue')}: ${calculateTotalValue()}
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            {t('assets.wallet')}: {currentWallet.address}
          </p>
        </div>
      </div>

      <div className="bg-white shadow overflow-x-auto rounded-lg">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                {t('assets.cryptocurrency')}
              </th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                {t('assets.network')}
              </th>
              <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                {t('assets.amount')}
              </th>
              <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                {t('assets.price')} (USD)
              </th>
              <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                {t('assets.marketValue')}
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {displayAssets.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-4 text-center text-sm text-gray-500">
                  {t('assets.noAssets')}
                </td>
              </tr>
            ) : (
              displayAssets
                .filter(asset => parseFloat(asset.balance || '0') > 0) // 添加过滤条件
                .map((asset) => (
                  <tr key={`${asset.network}-${asset.symbol}-${asset.address}`} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 flex items-center">
                      <img src={asset.icon} alt={asset.symbol} className="w-6 h-6 mr-2" />
                      <span>{asset.name}</span>
                      <span className="ml-2 text-gray-500">({asset.symbol})</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {getNetworkName(asset.network)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 text-right">
                      {parseFloat(asset.balance || '0').toFixed(4)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 text-right">
                      ${parseFloat(asset.price || '0').toFixed(2)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 text-right">
                      ${parseFloat(asset.value || '0').toFixed(2)}
                    </td>
                  </tr>
                ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AssetsList;