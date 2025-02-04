import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch,useSelector } from 'react-redux';
import { RootState } from '../../store';
import WalletList from './WalletList';
import AssetsList from '../Assets/AssetsList';
import { getCryptoList, addPriceUpdateCallback, removePriceUpdateCallback } from '../../api/market';
import { startBalanceUpdates, fetchWalletBalances, fetchAllNetworkAssets } from '../../services/walletService';
import NetworkSelector from '../NetworkSelector/NetworkSelector';
import { SUPPORTED_NETWORKS, ALL_NETWORKS_ID } from '../NetworkSelector/networkConstants';
import { logout } from '../../store/slices/userSlice';
//import LoginForm from '../Auth/LoginForm';
//import { login } from '../../api/auth';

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

interface PriceUpdateData {
  s: string;  // Symbol
  c: string;  // Current price
  P: string;  // Price change percentage
}

interface PriceCacheEntry {
  price: string;
  change24h: string;
  timestamp: number;
}

const CACHE_DURATION = 20 * 60 * 1000; // 20分钟缓存时间

const WalletOverview: React.FC = () => {
  const { t } = useTranslation();
  const [assets, setAssets] = useState<CryptoAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedNetwork, setSelectedNetwork] = useState<string>(ALL_NETWORKS_ID);
  const userAssets = useSelector((state: RootState) => state.user.assets);
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const [priceCache, setPriceCache] = useState<Map<string, PriceCacheEntry>>(new Map());
 // const [updateCounter, setUpdateCounter] = useState(0);

  // 更新价格缓存的函数
  const updatePriceCache = useCallback((symbol: string, price: string, change24h: string = '0') => {
    setPriceCache(prev => new Map(prev).set(symbol, {
      price,
      change24h,
      timestamp: Date.now()
    }));
  }, []);

  // const [cachedPriceCache, setCachedPriceCache] = useState(priceCache);
  // const cachedPriceCache = parseFloat(cachedPriceCache.get('symbol')?.price);

  // useEffect(() => {
  //   if (Math.abs((cachedPriceCache - priceCache) / cachedPriceCache) > 0.05) {
  //     setCachedPriceCache(cachedPriceCache);
  //   }
  // }, [priceCache]);

  // 从缓存获取价格
  const getPriceFromCache = useCallback((symbol: string): PriceCacheEntry | null => {
    const cached = priceCache.get(symbol);
    if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
      return cached;
    }
    return null;
  },[ priceCache ]);     //priceCache

  // WebSocket价格更新回调
  const updatePrices = useCallback((data: PriceUpdateData[]) => {
    const updates = new Map<string, { price: string; change24h: string }>();
   
    // 首先收集所有更新
    data.forEach(ticker => {
      const symbol = ticker.s.replace('USDT', '').toUpperCase();
      const newPrice = parseFloat(ticker.c);
      
      // 获取当前缓存的价格
      const cachedEntry = getPriceFromCache(symbol);
      const currentPrice = cachedEntry ? parseFloat(cachedEntry.price) : newPrice;
      
      // 计算价格变化百分比
      const priceChange = Math.abs((newPrice - currentPrice) / currentPrice);
      
      updates.set(symbol, {
        price: ticker.c,
        change24h: ticker.P
      });
      
      // 只有当价格变化超过5%时才更新缓存
      if (priceChange > 0.05) {
        updatePriceCache(symbol, ticker.c, ticker.P);
      }
    });

    
    // 只有当价格变化超过阈值时才更新资产
    setAssets(prevAssets => {
      let hasSignificantChanges = false;
      const newAssets = prevAssets.map(asset => {
        const update = updates.get(asset.symbol);
        if (!update) return asset;
        
        const currentPrice = parseFloat(asset.price);
        const newPrice = parseFloat(update.price);
        const priceChange = Math.abs((newPrice - currentPrice) / currentPrice);
        
        // 只有当价格变化超过5%时才更新
        if (priceChange > 0.05) {
          hasSignificantChanges = true;
          const value = (parseFloat(asset.balance) * newPrice).toFixed(2);
          return {
            ...asset,
            price: update.price,
            value,
            change24h: update.change24h
          };
 
        }
        return asset;
      });
      
      return hasSignificantChanges ? newAssets : prevAssets;
    });
  }, [updatePriceCache, getPriceFromCache]);//updatePriceCache, getPriceFromCache

  // 处理网络切换
  const handleNetworkChange = useCallback(async (networkId: string) => {
    console.log('切换到网络:', networkId);
    const normalizedNetworkId = networkId.toUpperCase();
    setSelectedNetwork(normalizedNetworkId);
    setIsLoading(true);
    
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
    
    const initializeBalances = async () => {
      if (selectedWallet && selectedNetwork) {
        console.log('初始化钱包余额，地址:', selectedWallet.address, '网络:', selectedNetwork);
        try {
          if (selectedNetwork === ALL_NETWORKS_ID) {
            await fetchAllNetworkAssets();
          } else {
            await fetchWalletBalances(selectedNetwork);
          }
          
          intervalId = startBalanceUpdates({
            intervalMs: 1200000, // 20分钟更新间隔
            networkId: selectedNetwork,
            allNetworks: selectedNetwork === ALL_NETWORKS_ID
          });
        } catch (error) {
          console.error('初始化余额失败:', error);
        } finally {
          setIsLoading(false);
        }
      }
    };

    initializeBalances();

    return () => {
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [selectedWallet, selectedNetwork]);

  // 初始化资产列表
 useEffect(() => {
    const fetchAssets = async () => {
      if (selectedNetwork && selectedWallet) {
        setIsLoading(true);
        try {
          // 获取市场数据（仅用于资产名称和图标）
          const marketData = await getCryptoList();
          
          // 根据选定的网络过滤用户资产
          const filteredAssets = userAssets
            .filter(userAsset => {
              if(parseFloat(userAsset.balance)  > 0.00000001)
           { if (selectedNetwork === ALL_NETWORKS_ID) {
                return true;
              }
              return userAsset.network === selectedNetwork;
            }})
            .map(userAsset => {
              const normalizedSymbol = userAsset.symbol.toUpperCase();
              const marketInfo = marketData.find(market => market.symbol.toUpperCase() === normalizedSymbol);
              
              // 尝试从缓存获取价格
              const cachedPrice = getPriceFromCache(normalizedSymbol);
              const price = cachedPrice ? cachedPrice.price : '0';
              const change24h = cachedPrice ? cachedPrice.change24h : '0';
              const value = (parseFloat(userAsset.balance || '0') * parseFloat(price)).toFixed(2);

              return {
                symbol: normalizedSymbol,
                name: marketInfo?.name || userAsset.name,
                balance: userAsset.balance || '0',
                price: price,
                value: value,
                change24h: change24h,
                icon: marketInfo?.icon || userAsset.icon || '', // 优先使用市场数据的图标，如果没有则使用用户资产的图标
                network: userAsset.network?.toUpperCase()
              };
            });

          setAssets(filteredAssets);
        } catch (error) {
          console.error('获取资产失败:', error);
          ////市场数据获取失败时，仍然显示资产，但使用用户资产中的基本信息
          // const fallbackAssets = userAssets
          //   .filter(userAsset => selectedNetwork === ALL_NETWORKS_ID || userAsset.network === selectedNetwork)
          //   .map(userAsset => {
          //     const normalizedSymbol = userAsset.symbol.toUpperCase();
          //     const cachedPrice = getPriceFromCache(normalizedSymbol);
              
          //     const price = cachedPrice ? cachedPrice.price : '0';
          //     const change24h = cachedPrice ? cachedPrice.change24h : '0';
          //     const value = (parseFloat(userAsset.balance || '0') * parseFloat(price)).toFixed(2);

          //     return {
          //       symbol: normalizedSymbol,
          //       name: userAsset.name,
          //       balance: userAsset.balance || '0',
          //       price: price,
          //       value: value,
          //       change24h: change24h,
          //       icon: userAsset.icon || '', // 使用用户资产中的图标
          //       network: userAsset.network?.toUpperCase()
          //     };
          //   });
          // setAssets(fallbackAssets);
        } finally {
          setIsLoading(false);
        }
      } else {
       setIsLoading(false);
      }
    };

    fetchAssets();
    
  }, [ userAssets, selectedNetwork, selectedWallet, getPriceFromCache  ]);  //userAssets, selectedNetwork, selectedWallet, getPriceFromCache

  // WebSocket订阅价格更新
  useEffect(() => {
    addPriceUpdateCallback(updatePrices);
    return () => removePriceUpdateCallback(updatePrices);
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps -- updatePrices

  const totalValue = useMemo(() => {
    return assets.reduce(
      (sum, asset) => sum + parseFloat(asset.value || '0'),
      0
    );
  }, [assets]);   //assets

  const selectedNetworkInfo = selectedNetwork === ALL_NETWORKS_ID 
    ? null 
    : SUPPORTED_NETWORKS.find(n => n.id === selectedNetwork);

    const dispatch = useDispatch();
    if (!selectedWallet) {
      dispatch(logout());


      // return (

      //   <div>
      //     <LoginForm 
      //       // onSubmit={(username, password) => {
      //       //   // 处理登录逻辑，例如发起 API 请求
      //       //   console.log('Login credentials:', username, password);
      //       //   // 可以在这里调用登录 API 并更新 selectedWallet 状态
      //       // }}
      //     />
      //   </div>
      // );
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

      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex justify-between items-center mb-6">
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
                全部网络
              </div>
            )}
          </div>
          
          <AssetsList 
            assets={assets}
            showNetworkColumn={selectedNetwork === ALL_NETWORKS_ID}
            isLoading={isLoading}
          />
        </div>
      </div>
    </div>
  );
};

export default WalletOverview;