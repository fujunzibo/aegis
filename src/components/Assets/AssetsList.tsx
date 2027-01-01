import { useState, useEffect, useMemo, useCallback, memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent } from '../ui/Dialog';
import ExchangeForm from '../Exchange/ExchangeForm';
import { Asset } from '../../types/auth';
// import { getBatchTokenPrices } from '../../services/price';
// import { setupWebSocket, WebSocketTickerData } from '../../api/market';
// import { updateAsset } from '../../store/slices/userSlice';
import {  useDispatch } from 'react-redux';
import { findNetwork } from '../../services/customNetworks';
import { networkDisplayName } from '../NetworkSelector/networkConstants';
import { assetUrl } from '../../utils/assetUrl';
//import { RootState } from '../../store';

//import WalletOverview from '../Wallet/WalletOverview';
//import { TokenPriceRequest } from '../../types/price';

// 定义更新间隔和最后更新时间
// const RENDER_INTERVAL = 1 * 60 * 1000; // 1分钟的间隔时间（毫秒）
// let lastGlobalUpdate = Date.now();
interface CryptoAsset extends Omit<Asset, 'network' | 'contractAddress' | 'decimals'> {
  [x: string]: string | number | undefined;
  price: string;
  value: string;
  network?: string;
  contractAddress?: string;
  decimals?: number;
}

interface AssetListProps {
  assets: CryptoAsset[];
  showNetworkColumn?: boolean;
  isLoading?: boolean;
  hideEmptyState?: boolean;
  exchangeOpen?: boolean;
  onExchangeOpenChange?: (open: boolean) => void;
  selectedNetwork?: string;
}

interface AssetRowProps {
  asset: CryptoAsset;
  price?: string;
  showNetwork: boolean;
}

// 提取格式化函数到组件外部
const trimZeros = (value: string) => value.replace(/\.?0+$/, '');

const formatBalance = (balance: string) => {
  const value = parseFloat(balance || '0');
  if (!Number.isFinite(value) || value === 0) return '0';
  if (value >= 1000) return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (value >= 1) return trimZeros(value.toFixed(4));
  if (value >= 0.0001) return trimZeros(value.toFixed(6));
  return trimZeros(value.toFixed(8));
};

const formatUsd = (value: string) => {
  const numValue = parseFloat(value || '0');
  if (!Number.isFinite(numValue) || numValue === 0) return '$0.00';
  if (Math.abs(numValue) < 0.01) return numValue < 0 ? '-<$0.01' : '<$0.01';
  return `$${numValue.toFixed(2)}`;
};

const formatHoldingChange = (value: string, change24h?: string) => {
  const holding = parseFloat(value || '0');
  const percent = parseFloat(String(change24h || '0').replace('%', ''));
  if (!Number.isFinite(holding) || !Number.isFinite(percent) || percent === 0 || holding === 0) {
    return { text: '$0.00', tone: 'flat' as const };
  }
  const delta = holding * (percent / 100);
  const tone = delta > 0 ? 'up' as const : 'down' as const;
  const sign = delta > 0 ? '+' : '-';
  const abs = Math.abs(delta);
  return { text: abs < 0.01 ? `${sign}<$0.01` : `${sign}$${abs.toFixed(2)}`, tone };
};

// 添加严格的比较函数
const areAssetsEqual = (prevAssets: CryptoAsset[], nextAssets: CryptoAsset[]): boolean => {
  if (prevAssets.length !== nextAssets.length) return false;
  
  return prevAssets.every((prevAsset, index) => {
    const nextAsset = nextAssets[index];
    return prevAsset.symbol === nextAsset.symbol &&
           prevAsset.balance === nextAsset.balance &&
           prevAsset.price === nextAsset.price &&
           prevAsset.value === nextAsset.value &&
           prevAsset.change24h === nextAsset.change24h &&
           prevAsset.network === nextAsset.network;
  });
};

const AssetInfo = memo(({ asset }: { asset: CryptoAsset }) => {
  const networkIcon = findNetwork(asset.network || '')?.icon;
  return (
  <div className="phantom-asset-icon-wrap">
    <img
      src={assetUrl(asset.icon)}
      alt={asset.symbol}
      className="phantom-asset-icon"
      onError={(e) => {
        const img = e.currentTarget as HTMLImageElement;
        if (img.dataset.fallbackApplied === 'true') return;
        img.dataset.fallbackApplied = 'true';
        // 二级兜底：尝试根据网络图标
        const network = (asset.network || '').toUpperCase();
        const networkFallback: Record<string, string> = {
          ALIENX: '/icons/alienx.svg',
          ETHEREUM: '/icons/eth.svg',
          OPTIMISM: '/icons/optimism.svg',
          POLYGON: '/icons/polygon.svg',
          ARBITRUM: '/icons/arbitrum.svg',
          BSC: '/icons/bsc.svg',
          AVALANCHE: '/icons/avalanche.svg',
          SOLANA: '/icons/solana.svg',
          SUI: '/icons/sui.svg',
          BLAST: '/icons/blast.svg'
        };
        img.src = assetUrl(networkFallback[network] || '/icons/eth.svg');
      }}
    />
    {networkIcon && (
      <img
        src={assetUrl(networkIcon)}
        alt=""
        className="phantom-asset-badge"
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
      />
    )}
  </div>
  );
});

// 提取AssetRow为独立组件以优化重渲染
const AssetRow = memo(({ asset, showNetwork }: AssetRowProps) => {
  const { t } = useTranslation();
  const formattedBalance = useMemo(() => formatBalance(asset.balance), [asset.balance]);
  const networkLabel = networkDisplayName(findNetwork(asset.network || ''), asset.network || '', t('common.testnet'));
  const holdingValue = useMemo(
    () => (parseFloat(asset.balance || '0') * parseFloat(asset.price || '0')).toString(),
    [asset.balance, asset.price]
  );
  const formattedValue = useMemo(() => formatUsd(holdingValue), [holdingValue]);
  const unitPrice = parseFloat(asset.price || '0');
  const unitLabel = unitPrice > 0
    ? `$${unitPrice >= 0.01 ? unitPrice.toFixed(2) : unitPrice.toPrecision(4)}`
    : '';
  const change = useMemo(
    () => formatHoldingChange(holdingValue, asset.change24h as string | undefined),
    [holdingValue, asset.change24h]
  );

  return (
    <div className="phantom-asset">
      <AssetInfo asset={asset} />
      <div className="phantom-asset-main">
        <div className="phantom-asset-symbol">{asset.symbol}</div>
        <div className="phantom-asset-balance">
          {formattedBalance} {asset.symbol}
          {showNetwork && asset.network ? ` · ${networkLabel}` : ''}
        </div>
      </div>
      <div className="phantom-asset-value">
        <div className="phantom-asset-usd">{formattedValue}</div>
        <div className={`phantom-asset-change ${unitLabel && (asset.symbol === 'AEG' || asset.symbol === 'WAEG' || asset.symbol === 'USDAE') ? '' : (parseFloat(holdingValue) === 0 && unitLabel ? '' : change.tone)}`}>
          {unitLabel && (asset.symbol === 'AEG' || asset.symbol === 'WAEG' || asset.symbol === 'USDAE')
            ? unitLabel
            : (parseFloat(holdingValue) === 0 && unitLabel ? unitLabel : change.text)}
        </div>
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  // 深度比较props，只有在真正需要更新时才重新渲染
  return prevProps.asset.symbol === nextProps.asset.symbol &&
         prevProps.asset.balance === nextProps.asset.balance &&
         prevProps.asset.price === nextProps.asset.price &&
         prevProps.asset.value === nextProps.asset.value &&
         prevProps.asset.change24h === nextProps.asset.change24h &&
         prevProps.asset.network === nextProps.asset.network &&
         prevProps.showNetwork === nextProps.showNetwork;
});

const TableBody = memo(({ assets, showNetworkColumn }: { 
  assets: CryptoAsset[]; 
  showNetworkColumn: boolean; 
}) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [priceData, setPriceData] = useState(new Map());

  useEffect(() => {
    let isMounted = true;
    
    const stableAssets = assets.map(asset => ({
      ...asset,
      id: asset.id || `${asset.network}-${asset.symbol}`,
      network: asset.network || 'defaultNetwork'
    }));

    const assetsNeedingPrice = stableAssets.filter(asset => {
      const existingPrice = parseFloat(asset.price || '0');
      return isNaN(existingPrice) || existingPrice <= 0;
    });

    if (assetsNeedingPrice.length === 0) {
      return () => { isMounted = false; };
    }

    const fetchPrices = async () => {
      try {
        const { getTokenPrice } = await import('../../services/price');
        
        const pricePromises = assetsNeedingPrice.map(async (asset) => {
          try {
            const network = asset.network?.toUpperCase() || 'ETHEREUM';
            const price = await getTokenPrice(asset.symbol, network as any);
            return {
              key: `${asset.network}-${asset.symbol}`,
              price: price > 0 ? price.toFixed(2) : '0'
            };
          } catch (error) {
            return {
              key: `${asset.network}-${asset.symbol}`,
              price: '0'
            };
          }
        });
        
        const prices = await Promise.all(pricePromises);
        
        if (isMounted) {
          setPriceData(prevPriceData => {
            const newPriceData = new Map(prevPriceData);
            let hasChanges = false;
            
            prices.forEach(({ key, price }) => {
              const prev = newPriceData.get(key);
              if (price !== '0' && price !== prev) {
                newPriceData.set(key, price);
                hasChanges = true;
              }
            });
            
            return hasChanges ? newPriceData : prevPriceData;
          });
        }
      } catch (error) {
        console.error('Error fetching prices:', error);
      }
    };
    
    fetchPrices();

    return () => {
      isMounted = false;
    };
  }, [assets]);

  const assetRows = useMemo(() => {
    try {
      return assets.map((asset) => {
        try {
          const safeAsset = {
            ...asset,
            network: asset.network || 'defaultNetwork',
            contractAddress: asset.contractAddress || '',
            decimals: asset.decimals || 18,
            balance: asset.balance || '0',
            symbol: asset.symbol || 'UNKNOWN',
            name: asset.name || asset.symbol || 'Unknown Asset',
            icon: asset.icon || '/icons/default.png'
          };
          
          const priceKey = `${safeAsset.network}-${safeAsset.symbol}`;
          const fetchedPrice = priceData.get(priceKey);
          
          const existingPrice = parseFloat(safeAsset.price || '0');
          let price: string;
          
          if (fetchedPrice && parseFloat(fetchedPrice) > 0) {
            price = fetchedPrice;
          } else if (existingPrice > 0 && !isNaN(existingPrice)) {
            price = existingPrice.toString();
          } else {
            price = '0';
          }
          
          let value = '0';
          try {
            const balanceNum = parseFloat(safeAsset.balance);
            const priceNum = parseFloat(price);
            if (!isNaN(balanceNum) && !isNaN(priceNum)) {
              value = (balanceNum * priceNum).toString();
            }
          } catch (e) {
            console.error('Error calculating asset value:', e);
          }
          
          const updatedAsset = { 
            ...safeAsset, 
            price, 
            value
          };
          
          return (
            <AssetRow
              key={`${safeAsset.contractAddress || safeAsset.symbol}-${safeAsset.network}`}
              asset={updatedAsset}
              showNetwork={showNetworkColumn}
            />
          );
        } catch (rowError) {
          console.error('Error rendering asset row:', rowError);
          return null;
        }
      }).filter(Boolean);
    } catch (error) {
      console.error('Error rendering asset list:', error);
      return [];
    }
  }, [assets, priceData, showNetworkColumn, dispatch]);

  if (assets.length === 0) {
    return (
      <div className="px-2 py-6 text-center text-sm text-gray-500">
        {t('assets.noAssets')}
      </div>
    );
  }

  return (
    <div className="phantom-assets">
      {assetRows}
    </div>
  );
});

// 提取加载组件以优化重渲染
const LoadingSpinner = memo(() => (
  <div className="flex justify-center items-center h-64">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
  </div>
));

// 提取表格组件以优化重渲染
const Table = memo(({ assets, showNetworkColumn }: {
  assets: CryptoAsset[];
  showNetworkColumn: boolean;
}) => (
  <TableBody 
    assets={assets} 
    showNetworkColumn={showNetworkColumn} 
  />
));

// 提取ExchangeDialog为独立组件
const ExchangeDialog = memo(({ 
  open, 
  onOpenChange, 
  selectedAsset,
  selectedNetwork
}: { 
  open: boolean; 
  onOpenChange: (open: boolean) => void; 
  selectedAsset: Asset | null;
  selectedNetwork?: string;
}) => {
  const { t } = useTranslation();
  const handleComplete = useCallback(() => {
    onOpenChange(false);
  }, [onOpenChange]);

  return (
    <Dialog open={open}  onOpenChange={onOpenChange} >
      <DialogContent className="w-full sm:w-auto max-w-full sm:max-w-2xl lg:max-w-3xl overflow-hidden flex flex-col pointer-events-auto relative">
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-4 sm:pt-6">
          <div className="text-lg font-semibold mb-4">
            {selectedAsset?.symbol ? `${t('exchange.title')} - ${selectedAsset.symbol}` : t('exchange.title')}
          </div>
          <ExchangeForm 
            initialAsset={selectedAsset || undefined}
            onComplete={handleComplete}
            walletNetwork={selectedNetwork}
          />
        </div>
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-gray-200 mt-auto flex-shrink-0">
          <button
            onClick={() => onOpenChange(false)}
            className="w-full px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
          >
            {t('common.cancel')}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
});

const AssetsList = memo(({
  assets, 
  showNetworkColumn = false, 
  isLoading = false,
  hideEmptyState = false,
  exchangeOpen = false,
  onExchangeOpenChange,
  selectedNetwork
}: AssetListProps) => {
  const [showExchangeDialog, setShowExchangeDialog] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  
  useEffect(() => {
    setSelectedAsset(null);
    if (!exchangeOpen) setShowExchangeDialog(false);
  }, [assets, exchangeOpen]);

  useEffect(() => {
    setShowExchangeDialog(exchangeOpen);
    if (exchangeOpen) setSelectedAsset(null);
  }, [exchangeOpen]);

  const tableContent = useMemo(() => {
    if (isLoading) {
      return <LoadingSpinner />;
    }
    return (
      <Table
        assets={assets}
        showNetworkColumn={showNetworkColumn}
      />
    );
  }, [assets, showNetworkColumn, isLoading]);

  if (!isLoading && hideEmptyState && assets.length === 0) {
    return null;
  }

  return (
    <>
      {tableContent}
      <ExchangeDialog
        open={showExchangeDialog}
        onOpenChange={(open) => {
          setShowExchangeDialog(open);
          onExchangeOpenChange?.(open);
        }}
        selectedAsset={selectedAsset}
        selectedNetwork={selectedNetwork}
      />
    </>
  );
}, (prevProps, nextProps) => {
  // 只在需要更新时进行完整的比较
  // if (!shouldUpdate()) {
  //   return true;
  // }
  return prevProps.isLoading === nextProps.isLoading &&
         prevProps.showNetworkColumn === nextProps.showNetworkColumn &&
         prevProps.hideEmptyState === nextProps.hideEmptyState &&
         prevProps.exchangeOpen === nextProps.exchangeOpen &&
         prevProps.selectedNetwork === nextProps.selectedNetwork &&
         areAssetsEqual(prevProps.assets, nextProps.assets);
});

export default AssetsList;