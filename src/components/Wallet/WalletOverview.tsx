import React, { useEffect, useState, useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import store, { RootState } from '../../store';
import WalletList from './WalletList';
import AssetsList from '../Assets/AssetsList';
import NFTList from '../NFT/NFTList';
import { getCryptoList, getCryptoListFast } from '../../api/market';
import { startBalanceUpdates, fetchWalletBalances, fetchAllNetworkAssets, resetWeb3Connections, BalanceFetchResult } from '../../services/walletService';
import NetworkSelector from '../NetworkSelector/NetworkSelector';
import { ALL_NETWORKS_ID } from '../NetworkSelector/networkConstants';
import { getNetworkSnapshot, subscribeNetworks } from '../../services/customNetworks';
import { setSelectedWallet } from '../../store/slices/userSlice';
import { loadCurrentWallet } from '../../utils/storage';
import { inferWalletNetwork, networksCompatibleWithWallet, sameWalletAddress } from '../../utils/walletAddress';
import { isImportedToken } from '../../services/importedTokens';
import ImportToken from '../Assets/ImportToken';

interface CryptoAsset {
  symbol: string;
  name: string;
  balance: string;
  price: string;
  value: string;
  change24h: string;
  icon: string;
  network?: string;
  contractAddress?: string;
  decimals?: number;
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

// 纯函数：从 userAssets + marketData 计算要显示的资产列表
// 接受显式参数，避免闭包捕获旧值
const buildAssetsFromData = (
  rawUserAssets: any[],
  marketData: any[],
  networkId: string,
  allNetworksId: string,
  supportedNetworks: { id: string; icon: string; environment?: 'mainnet' | 'testnet' }[],
  walletAddress?: string
): CryptoAsset[] => {
  const networkIconMap: Record<string, string> = supportedNetworks.reduce((acc, net) => {
    acc[net.id] = net.icon;
    return acc;
  }, {} as Record<string, string>);
  const testnetIds = new Set(
    supportedNetworks.filter((net) => net.environment === 'testnet').map((net) => net.id.toUpperCase())
  );

  const STABLECOINS = new Set(['USDT', 'USDC', 'DAI', 'FDUSD', 'USDD']);
  const TOKEN_ICONS: Record<string, string> = {
    WAEG: '/icons/waeg.svg',
    USDAE: '/icons/usdae.svg'
  };

  const filteredAssets = rawUserAssets
    .filter(userAsset => {
      const balance = parseFloat(userAsset.balance || '0');
      const imported = walletAddress
        ? isImportedToken(walletAddress, String(userAsset.network || ''), userAsset.contractAddress)
        : false;
      if ((balance <= 0 || isNaN(balance)) && !imported) return false;
      if (!userAsset.symbol || !userAsset.network) return false;
      // 关键：按钱包地址过滤，防止跨钱包资产污染
      if (walletAddress && userAsset.walletAddress) {
        if (!sameWalletAddress(userAsset.walletAddress, walletAddress)) return false;
      }
      const assetNetwork = String(userAsset.network || '').toUpperCase();
      if (networkId === allNetworksId) return !testnetIds.has(assetNetwork);
      return assetNetwork === networkId;
    })
    .map(userAsset => {
      const normalizedSymbol = userAsset.symbol.toUpperCase();
      const network = userAsset.network?.toUpperCase() || '';
      const aegisPrice = network === 'AEGIS' || network === 'AEGIS_MAINNET';
      const marketInfo = marketData.find(market => market.symbol.toUpperCase() === normalizedSymbol);
      const fallbackPrice = normalizedSymbol === 'USDAE' || STABLECOINS.has(normalizedSymbol)
        ? '1'
        : (userAsset.price || '0');
      const marketPrice = aegisPrice && (normalizedSymbol === 'USDAE' || normalizedSymbol === 'AEG' || normalizedSymbol === 'WAEG')
        ? fallbackPrice
        : (marketInfo?.price && parseFloat(marketInfo.price) > 0 ? marketInfo.price : fallbackPrice);
      const change24h = marketInfo?.change24h || (userAsset as any).change24h || '0';
      const value = (parseFloat(userAsset.balance || '0') * parseFloat(marketPrice || '0')).toFixed(2);

      return {
        symbol: normalizedSymbol,
        name: userAsset.name || marketInfo?.name,
        balance: userAsset.balance || '0',
        price: marketPrice,
        value,
        change24h,
        icon: TOKEN_ICONS[normalizedSymbol] || userAsset.icon || marketInfo?.icon || networkIconMap[userAsset.network?.toUpperCase() || ''] || '',
        network: userAsset.network?.toUpperCase(),
        contractAddress: userAsset.contractAddress,
        decimals: userAsset.decimals
      };
    });

  // 去重：同一 symbol+network 只保留余额最大的
  // 使用 Map 记录每个 key 在 filteredAssets 中的索引，确保正确比较
  const seenIdx = new Map<string, number>();
  const uniqueAssets = filteredAssets.filter((asset, idx) => {
    const contract = String((asset as { contractAddress?: string }).contractAddress || '').toLowerCase();
    const key = contract && contract !== 'native'
      ? `${contract}-${asset.network}`
      : `${asset.symbol}-${asset.network}`;
    const prevIdx = seenIdx.get(key);
    if (prevIdx !== undefined) {
      if (parseFloat(asset.balance) > parseFloat(filteredAssets[prevIdx].balance)) {
        seenIdx.set(key, idx);
        return true;
      }
      return false;
    }
    seenIdx.set(key, idx);
    return true;
  });

  return uniqueAssets;
};

const WalletOverview: React.FC = () => {
  const { t } = useTranslation();
  const networks = useSyncExternalStore(subscribeNetworks, getNetworkSnapshot, getNetworkSnapshot);
  const [assets, setAssets] = useState<CryptoAsset[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedNetwork, setSelectedNetwork] = useState<string>(ALL_NETWORKS_ID);
  const [activeTab, setActiveTab] = useState<'assets' | 'nfts'>('assets');
  const [rpcUnavailable, setRpcUnavailable] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const dispatch = useDispatch();
  const userAssets = useSelector((state: RootState) => state.user.assets);
  const wallets = useSelector((state: RootState) => state.user.wallets);
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);

  const walletMatchesNetwork = (wallet: { name?: string; address?: string; networkType?: string }, networkId: string) => {
    const kind = inferWalletNetwork(wallet.address);
    const label = `${wallet.name || ''} ${wallet.networkType || ''}`.toUpperCase();
    if (networkId.startsWith('SOLANA')) return kind === 'SOLANA';
    if (networkId.startsWith('BITCOIN')) return kind === 'BITCOIN';
    if (networkId.startsWith('SUI')) return kind === 'SUI';
    if (networkId.startsWith('ETHEREUM')) return kind === 'ETHEREUM' && !label.includes('AEG');
    if (networkId.startsWith('AEGIS')) return kind === 'ETHEREUM' && label.includes('AEG');
    return false;
  };

  useEffect(() => {
    if (!selectedWallet) return;
    const kind = inferWalletNetwork(selectedWallet.address);
    const label = `${selectedWallet.name || ''} ${(selectedWallet as { networkType?: string }).networkType || ''}`.toUpperCase();
    setSelectedNetwork((current) => {
      if (current === ALL_NETWORKS_ID) return current;
      if (kind === 'SOLANA') return current.startsWith('SOLANA') ? current : 'SOLANA';
      if (kind === 'BITCOIN') return current.startsWith('BITCOIN') ? current : 'BITCOIN';
      if (kind === 'SUI') return current.startsWith('SUI') ? current : 'SUI';
      if (kind === 'ETHEREUM' && label.includes('AEG')) {
        return current === 'AEGIS' || current === 'AEGIS_MAINNET' ? current : 'AEGIS_MAINNET';
      }
      if (kind === 'ETHEREUM') {
        const compatible = networksCompatibleWithWallet(selectedWallet.address) || [];
        return compatible.includes(current) ? current : 'ETHEREUM';
      }
      return current;
    });
  }, [selectedWallet?.address, selectedWallet?.name]);

  useEffect(() => {
    if (selectedWallet || wallets.length === 0) return;
    const saved = loadCurrentWallet(store.getState().user.username || '');
    const preferred =
      (saved && wallets.find((wallet) => sameWalletAddress(wallet.address, saved.address))) ||
      wallets[0];
    dispatch(setSelectedWallet(preferred));
  }, [selectedWallet, wallets, dispatch]);

  // 请求竞态保护：每次 userAssets 变化递增，只有最新请求的结果才被采纳
  const requestIdRef = useRef(0);
  // isLoading 的 ref 版本（用于 setTimeout 闭包中）
  const isLoadingRef = useRef(false);
  // 市场数据缓存
  const marketDataCacheRef = useRef<{ data: any[]; timestamp: number } | null>(null);
  const MARKET_DATA_CACHE_TTL = 30000; // 30秒缓存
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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const net = selectedNetwork === ALL_NETWORKS_ID
      ? null
      : networks.visible.find((n) => n.id === selectedNetwork);
    if (!net?.chainId || ['SOLANA', 'SUI', 'BITCOIN'].includes(net.id)) return;
    const chainId = '0x' + Number(net.chainId).toString(16);
    const payload = { type: 'WALLET51_SET_CHAIN_ID', chainId };
    const chromeRuntime = window.chrome?.runtime as { id?: string; sendMessage?: (msg: unknown, cb?: () => void) => void; lastError?: unknown } | undefined;
    if (chromeRuntime?.id && chromeRuntime.sendMessage) {
      chromeRuntime.sendMessage(payload, () => {
        void chromeRuntime.lastError;
      });
    }
    if (window.parent !== window) {
      window.parent.postMessage(payload, '*');
    }
  }, [selectedNetwork, networks]);

  // 处理网络切换（由 useEffect 负责实际的余额加载）
  const handleNetworkChange = useCallback((networkId: string) => {
    const normalizedNetworkId = networkId.toUpperCase();
    setSelectedNetwork(normalizedNetworkId);
    if (normalizedNetworkId === ALL_NETWORKS_ID) return;
    const matched = wallets.find((wallet) => walletMatchesNetwork(wallet, normalizedNetworkId));
    if (matched && !sameWalletAddress(matched.address, selectedWallet?.address)) {
      dispatch(setSelectedWallet(matched));
    }
  }, [dispatch, selectedWallet?.address, wallets]);

  const loadMarketData = useCallback(async (): Promise<any[]> => {
    const now = Date.now();
    if (marketDataCacheRef.current && now - marketDataCacheRef.current.timestamp < MARKET_DATA_CACHE_TTL) {
      return marketDataCacheRef.current.data;
    }
    try {
      const data = await getCryptoListFast();
      marketDataCacheRef.current = { data, timestamp: now };
      return data;
    } catch (error) {
      console.error('加载市场数据失败:', error);
      return marketDataCacheRef.current?.data || [];
    }
  }, []);

  // 主效果：余额一到立刻上屏，行情在后台补价格
  useEffect(() => {
    if (!selectedNetwork || !selectedWallet) {
      setAssets([]);
      setIsLoading(false);
      isLoadingRef.current = false;
      return;
    }

    const paint = (marketData: any[]) => {
      const uniqueAssets = buildAssetsFromData(
        store.getState().user.assets,
        marketData,
        selectedNetwork,
        ALL_NETWORKS_ID,
        networks.visible,
        selectedWallet?.address
      );
      setAssets(uniqueAssets);
      if (uniqueAssets.length > 0 && isLoadingRef.current) {
        isLoadingRef.current = false;
        setIsLoading(false);
      }
    };

    paint(marketDataCacheRef.current?.data || []);

    const myRequestId = ++requestIdRef.current;
    loadMarketData().then(marketData => {
      if (myRequestId !== requestIdRef.current) return;
      paint(marketData);
    });
  }, [userAssets, selectedNetwork, selectedWallet, loadMarketData, networks]);

  // 初始化钱包余额加载（fire-and-forget，各网络独立 dispatch）
  useEffect(() => {
    let isMounted = true;
    let intervalId: NodeJS.Timeout;
    
    if (!selectedWallet || !selectedNetwork) {
      setAssets([]);
      setIsLoading(false);
      isLoadingRef.current = false;
      return;
    }

    const cachedForWallet = buildAssetsFromData(
      store.getState().user.assets,
      marketDataCacheRef.current?.data || [],
      selectedNetwork,
      ALL_NETWORKS_ID,
      networks.visible,
      selectedWallet.address
    );
    setAssets(cachedForWallet);
    const waitingForFirstPaint = cachedForWallet.length === 0;
    setIsLoading(waitingForFirstPaint);
    isLoadingRef.current = waitingForFirstPaint;
    setRpcUnavailable(false);

    const applyBalanceResult = (result: BalanceFetchResult) => {
      if (!isMounted) return;
      setRpcUnavailable(result.rpcUnavailable);
      if (isLoadingRef.current) {
        isLoadingRef.current = false;
        setIsLoading(false);
      }
    };

    const loadBalances = () => (
      selectedNetwork === ALL_NETWORKS_ID
        ? fetchAllNetworkAssets()
        : fetchWalletBalances(selectedNetwork)
    );

    loadBalances().then(applyBalanceResult).catch(() => {
      applyBalanceResult({ rpcUnavailable: true, failedNetworks: [selectedNetwork] });
    });
    
    intervalId = startBalanceUpdates({
      intervalMs: 3000000,
      networkId: selectedNetwork,
      allNetworks: selectedNetwork === ALL_NETWORKS_ID,
      immediate: false,
      onResult: applyBalanceResult
    });
    
    const timeoutId = setTimeout(() => {
      if (isMounted && isLoadingRef.current) {
        isLoadingRef.current = false;
        setIsLoading(false);
      }
    }, 25000);

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [selectedWallet?.address, selectedNetwork, networks]);

  // WebSocket订阅价格更新
  // useEffect(() => {
  //   addPriceUpdateCallback(updatePrices);
  //   return () => removePriceUpdateCallback(updatePrices);
  // }, [updatePrices]);

  const totalValue = useMemo(() => {
    const total = assets.reduce((sum, asset) => {
      const value = parseFloat(asset.value || '0');
      return sum + value;
    }, 0);
    return total;
  }, [assets]);

  const selectedNetworkInfo = selectedNetwork === ALL_NETWORKS_ID 
    ? null 
    : networks.visible.find(n => n.id === selectedNetwork);
  const [accountAnchor, setAccountAnchor] = useState<HTMLElement | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const accountHideTimer = useRef<number | null>(null);
  const showAccounts = () => {
    if (accountHideTimer.current) {
      window.clearTimeout(accountHideTimer.current);
      accountHideTimer.current = null;
    }
    setAccountOpen(true);
  };
  const hideAccounts = () => {
    if (accountHideTimer.current) window.clearTimeout(accountHideTimer.current);
    accountHideTimer.current = window.setTimeout(() => setAccountOpen(false), 220);
  };

  useEffect(() => {
    setAccountAnchor(document.getElementById('aegis-account-anchor'));
    return () => {
      if (accountHideTimer.current) window.clearTimeout(accountHideTimer.current);
    };
  }, []);

  const accountLabel = selectedNetworkInfo
    ? (selectedNetworkInfo.environment === 'testnet'
      ? `${selectedNetworkInfo.name} · ${t('common.testnet')}`
      : selectedNetworkInfo.name)
    : t('common.allNetworks');

  return (
    <div className="space-y-4">
      {accountAnchor && createPortal(
        <div className="aegis-account-switch" onMouseEnter={showAccounts} onMouseLeave={hideAccounts}>
          <button
            type="button"
            className="aegis-account-trigger"
            aria-expanded={accountOpen}
            onMouseEnter={showAccounts}
            onClick={() => setAccountOpen((open) => !open)}
          >
            <span className="aegis-account-trigger-name">{accountLabel}</span>
          </button>
          {accountOpen && (
            <div className="aegis-account-panel" onMouseEnter={showAccounts} onMouseLeave={hideAccounts}>
              <div className="aegis-account-accounts">
                <WalletList />
              </div>
              <div className="aegis-account-networks">
                <NetworkSelector
                  selectedNetwork={selectedNetwork}
                  onNetworkChange={handleNetworkChange}
                  manageable
                />
              </div>
            </div>
          )}
        </div>,
        accountAnchor
      )}
      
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
              <div className="phantom-total">
                <h2 className="phantom-total-value">
                  ${totalValue.toFixed(2)}
                </h2>
                <div className="phantom-total-actions">
                  <button
                    type="button"
                    className="import-token-open"
                    onClick={() => setImportOpen((open) => !open)}
                  >
                    {t('assets.importToken')}
                  </button>
                  <button
                    type="button"
                    className="phantom-exchange-btn"
                    onClick={() => setExchangeOpen(true)}
                  >
                    {t('assets.exchange')}
                  </button>
                </div>
              </div>
              {importOpen && (
                <ImportToken
                  selectedNetwork={selectedNetwork}
                  onClose={() => setImportOpen(false)}
                  onImported={() => setImportOpen(false)}
                />
              )}
              {rpcUnavailable && assets.length === 0 && (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex items-center justify-between gap-4">
                  <span>{t('assets.rpcUnavailable')}</span>
                  <button
                    type="button"
                    disabled={retrying}
                    onClick={() => {
                      if (retrying) return;
                      setRetrying(true);
                      if (assets.length === 0) {
                        isLoadingRef.current = true;
                        setIsLoading(true);
                      }
                      resetWeb3Connections();
                      const retry = selectedNetwork === ALL_NETWORKS_ID
                        ? fetchAllNetworkAssets()
                        : fetchWalletBalances(selectedNetwork);
                      retry.then((result) => {
                        setRpcUnavailable(result.rpcUnavailable);
                      }).catch(() => {
                        setRpcUnavailable(true);
                      }).finally(() => {
                        if (isLoadingRef.current) {
                          isLoadingRef.current = false;
                          setIsLoading(false);
                        }
                        setRetrying(false);
                      });
                    }}
                    className="shrink-0 rounded-md bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60 disabled:cursor-wait"
                  >
                    {retrying ? t('common.loading') : t('common.retry')}
                  </button>
                </div>
              )}
              <AssetsList 
                assets={assets as any}
                showNetworkColumn
                isLoading={isLoading}
                hideEmptyState={rpcUnavailable}
                exchangeOpen={exchangeOpen}
                onExchangeOpenChange={setExchangeOpen}
                selectedNetwork={selectedNetwork}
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