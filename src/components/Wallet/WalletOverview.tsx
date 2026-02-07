import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '../../store';
import WalletList from './WalletList';
import AssetsList from '../Assets/AssetsList';
import NFTList from '../NFT/NFTList';
import { getCryptoList } from '../../api/market';
import { startBalanceUpdates, fetchWalletBalances, fetchAllNetworkAssets } from '../../services/walletService';
import NetworkSelector from '../NetworkSelector/NetworkSelector';
import { SUPPORTED_NETWORKS, ALL_NETWORKS_ID } from '../NetworkSelector/networkConstants';
import { logout } from '../../store/slices/userSlice';
//import { updateAsset } from '../../store/slices/userSlice';
//import { setAssets } from '../../store/slices/assetsSlice';

interface CryptoAsset {
  symbol: string;
  name: string;
  balance: string;
  price: string;
  value: string;
  change24h: string;
  icon: string;
  network?: string;
}

// interface PriceUpdateData {
//   s: string;  // Symbol
//   c: string;  // Current price
//   P: string;  // Price change percentage
// }

// interface PriceCacheEntry {
//   price: string;
//   change24h: string;
//   timestamp: number;
// }

//const CACHE_DURATION = 20 * 60 * 1000; // 20分钟缓存时间

const WalletOverview: React.FC = () => {
  const { t } = useTranslation();
  const [assets, setAssets] = useState<CryptoAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedNetwork, setSelectedNetwork] = useState<string>(ALL_NETWORKS_ID);
  const [activeTab, setActiveTab] = useState<'assets' | 'nfts'>('assets');
  const userAssets = useSelector((state: RootState) => state.user.assets);
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  // const [priceCache, setPriceCache] = useState<Map<string, PriceCacheEntry>>(new Map());

  // // 更新价格缓存的函数
  // const updatePriceCache = useCallback((symbol: string, price: string, change24h: string = '0') => {
  //   setPriceCache(prev => new Map(prev).set(symbol, {
  //     price,
  //     change24h,
  //     timestamp: Date.now()
  //   }));
  // }, []);

  // // 从缓存获取价格
  // const getPriceFromCache = useCallback((symbol: string): PriceCacheEntry | null => {
  //   const cached = priceCache.get(symbol);
  //   if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
  //     return cached;
  //   }
  //   return null;
  // }, [priceCache]);

  // // WebSocket价格更新回调
  // const updatePrices = useCallback((data: PriceUpdateData[]) => {
  //   const updates = new Map<string, { price: string; change24h: string }>();
   
  //   // 收集显著的价格更新
  //   data.forEach(ticker => {
  //     const symbol = ticker.s.replace('USDT', '').toUpperCase();
  //     const newPrice = parseFloat(ticker.c);
  //     const cachedEntry = getPriceFromCache(symbol);
  //     const currentPrice = cachedEntry ? parseFloat(cachedEntry.price) : newPrice;
  //     const priceChange = Math.abs((newPrice - currentPrice) / currentPrice);
      
  //     if (priceChange > 0.05) {
  //       updates.set(symbol, {
  //         price: ticker.c,
  //         change24h: ticker.P
  //       });
  //       updatePriceCache(symbol, ticker.c, ticker.P);
  //     }
  //   });

  //   // 只在有显著更新时更新资产状态
  //   if (updates.size > 0) {
  //     setAssets(prevAssets => {
  //       const newAssets = prevAssets.map(asset => {
  //         const update = updates.get(asset.symbol);
  //         if (!update) return asset;
          
  //         const value = (parseFloat(asset.balance) * parseFloat(update.price)).toFixed(2);
  //         return {
  //           ...asset,
  //           price: update.price,
  //           value,
  //           change24h: update.change24h
  //         };
  //       });
  //       return newAssets;
  //     });
  //   }
  // }, [updatePriceCache, getPriceFromCache]);

  // When embedded in extension iframe: push accounts and chainId to parent for EIP-1193 provider
  useEffect(() => {
    if (typeof window === 'undefined' || window.parent === window) return;
    const accounts = selectedWallet ? [selectedWallet.address] : [];
    window.parent.postMessage({ type: 'WALLET51_SET_ACCOUNTS', accounts }, '*');
  }, [selectedWallet]);

  useEffect(() => {
    if (typeof window === 'undefined' || window.parent === window) return;
    const net = selectedNetwork === ALL_NETWORKS_ID
      ? null
      : SUPPORTED_NETWORKS.find((n) => n.id === selectedNetwork);
    const chainId = net && net.chainId ? '0x' + net.chainId.toString(16) : '0x1';
    window.parent.postMessage({ type: 'WALLET51_SET_CHAIN_ID', chainId }, '*');
  }, [selectedNetwork]);

  // 处理网络切换
  const handleNetworkChange = useCallback(async (networkId: string) => {
    console.log('切换到网络:', networkId);
    const normalizedNetworkId = networkId.toUpperCase();
    setSelectedNetwork(normalizedNetworkId);
    setIsLoading(true);
    setAssets([]); // Clear existing assets when switching networks
    
    if (selectedWallet) {
      try {
        if (normalizedNetworkId === ALL_NETWORKS_ID) {
          await fetchAllNetworkAssets();
        } else {
          await fetchWalletBalances(normalizedNetworkId);
        }
      } catch (error) {
        console.error('获取网络余额失败:', normalizedNetworkId, error);
      } finally {
        setIsLoading(false);
      }
    }
  }, [selectedWallet]);

  // 初始化钱包余额更新
  useEffect(() => {
    let intervalId: NodeJS.Timeout;
    let isMounted = true;
    
    const initializeBalances = async () => {
      if (selectedWallet && selectedNetwork && isMounted) {
        console.log('初始化钱包余额，地址:', selectedWallet.address, '网络:', selectedNetwork);
        try {
          if (selectedNetwork === ALL_NETWORKS_ID) {
            await fetchAllNetworkAssets();
          } else {
            await fetchWalletBalances(selectedNetwork);
          }
          
          if (isMounted) {
            intervalId = startBalanceUpdates({
              intervalMs: 3000000, // 50分钟更新间隔，减少频繁更新
              networkId: selectedNetwork,
              allNetworks: selectedNetwork === ALL_NETWORKS_ID
            });
          }
        } catch (error) {
          console.error('初始化余额失败:', error);
        } finally {
          if (isMounted) {
            setIsLoading(false);
          }
        }
      }
    };

    initializeBalances();

    return () => {
      isMounted = false;
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [selectedWallet, selectedNetwork]);

  // 初始化资产列表
  useEffect(() => {
    const fetchAssets = async () => {
      if (!selectedNetwork || !selectedWallet) {
        setAssets([]);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const marketData = await getCryptoList();
        const networkIconMap: Record<string, string> = SUPPORTED_NETWORKS.reduce((acc, net) => {
          acc[net.id] = net.icon;
          return acc;
        }, {} as Record<string, string>);
        
        // 过滤逻辑：只显示有余额的资产
        const filteredAssets = userAssets
          .filter(userAsset => {
            const balance = parseFloat(userAsset.balance || '0');
            // 只显示余额大于 0 的资产
            if (balance <= 0 || isNaN(balance)) {
              return false;
            }
            // 确保资产有有效的符号和网络
            if (!userAsset.symbol || !userAsset.network) {
              return false;
            }
            // 网络过滤
            return selectedNetwork === ALL_NETWORKS_ID || userAsset.network === selectedNetwork;
          })
          .map(userAsset => {
            const normalizedSymbol = userAsset.symbol.toUpperCase();
            const marketInfo = marketData.find(market => market.symbol.toUpperCase() === normalizedSymbol);
            const price = userAsset.price || '0';
            
            // 尝试从缓存获取价格
            //const cachedPrice = getPriceFromCache(normalizedSymbol);
            //const price = cachedPrice ? cachedPrice.price : '0';
            const change24h = (userAsset as any).change24h || '0'; //cachedPrice ? cachedPrice.change24h : '0';
            const value = (parseFloat(userAsset.balance || '0') * parseFloat(price || '0')).toFixed(2);

            return {
              symbol: normalizedSymbol,
              name: marketInfo?.name || userAsset.name,
              balance: userAsset.balance || '0',
              price,
              value,
              change24h,
              icon: marketInfo?.icon || userAsset.icon || networkIconMap[userAsset.network?.toUpperCase() || ''] || '',
              network: userAsset.network?.toUpperCase()
            };
          });

        // 去重逻辑：避免显示重复的资产
        const uniqueAssets = filteredAssets.reduce((acc, current) => {
          const existing = acc.find(asset => 
            asset.symbol === current.symbol && asset.network === current.network
          );
          
          if (!existing) {
            acc.push(current);
          } else {
            // 如果已存在，保留余额更大的那个
            const existingBalance = parseFloat(existing.balance || '0');
            const currentBalance = parseFloat(current.balance || '0');
            if (currentBalance > existingBalance) {
              const index = acc.indexOf(existing);
              acc[index] = current;
            }
          }
          
          return acc;
        }, [] as CryptoAsset[]);

        console.log('🔍 过滤后的资产数量:', filteredAssets.length);
        console.log('🔍 去重后的资产数量:', uniqueAssets.length);
        console.log('🔍 最终资产列表:');
        uniqueAssets.forEach(asset => {
          console.log(`  - ${asset.symbol} (${asset.network}): ${asset.balance}`);
        });

        setAssets(uniqueAssets);
      } catch (error) {
        console.error('获取资产失败:', error);
        setAssets([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchAssets();
  }, [userAssets, selectedNetwork, selectedWallet]);  //, getPriceFromCache

  // WebSocket订阅价格更新
  // useEffect(() => {
  //   addPriceUpdateCallback(updatePrices);
  //   return () => removePriceUpdateCallback(updatePrices);
  // }, [updatePrices]);

  const totalValue = useMemo(() => {
    const total = assets.reduce((sum, asset) => {
      const value = parseFloat(asset.value || '0');
      console.log(`💰 ${asset.symbol}: 余额=${asset.balance}, 价格=${asset.price}, 价值=${value}`);
      return sum + value;
    }, 0);
    console.log(`📊 总资产计算: ${total.toFixed(2)}`);
    return total;
  }, [assets]);

  const selectedNetworkInfo = selectedNetwork === ALL_NETWORKS_ID 
    ? null 
    : SUPPORTED_NETWORKS.find(n => n.id === selectedNetwork);

  const dispatch = useDispatch();
  if (!selectedWallet) {
    dispatch(logout());
    return null;
  }

  if (isLoading && assets.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        <div className="mt-4">{t('common.loading')}</div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <WalletList />
      <NetworkSelector
        selectedNetwork={selectedNetwork}
        onNetworkChange={handleNetworkChange}
      />
      
      {/* 标签页切换 */}
      <div className="bg-white rounded-lg shadow-sm">
        <div className="border-b border-gray-200">
          <nav className="flex -mb-px">
            <button
              onClick={() => setActiveTab('assets')}
              className={`py-4 px-6 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'assets'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {t('navigation.assets')}
            </button>
            <button
              onClick={() => setActiveTab('nfts')}
              className={`py-4 px-6 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'nfts'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {t('navigation.nfts') || 'NFT'}
            </button>
          </nav>
        </div>

        <div className="p-6">
          {activeTab === 'assets' ? (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-lg font-semibold text-gray-900">
                  {t('assets.totalValue')}: ${totalValue.toFixed(2)}
                </h2>
                {selectedNetworkInfo ? (
                  <div className="flex items-center text-sm text-gray-500">
                    <img
                      src={selectedNetworkInfo.icon}
                      alt={selectedNetworkInfo.name}
                      className="w-5 h-5 mr-2"
                    />
                    {selectedNetworkInfo.name}
                  </div>
                ) : (
                  <div className="flex items-center text-sm text-gray-500">
                    <svg 
                      viewBox="0 0 24 24" 
                      fill="none" 
                      className="w-5 h-5 mr-2"
                      stroke="currentColor" 
                      strokeWidth="2"
                    >
                      <path 
                        strokeLinecap="round" 
                        strokeLinejoin="round" 
                        d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    {t('common.allNetworks')}
                  </div>
                )}
              </div>
              <AssetsList 
                assets={assets as any}
                showNetworkColumn={selectedNetwork === ALL_NETWORKS_ID}
                isLoading={isLoading}
              />
            </div>
          ) : (
            <NFTList selectedNetwork={selectedNetwork} />
          )}
        </div>
      </div>
    </div>
  );
};

export default WalletOverview;