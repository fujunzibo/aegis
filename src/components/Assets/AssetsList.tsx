import { useState, useEffect, useMemo, useCallback, memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent } from '../ui/Dialog';
import ExchangeForm from '../Exchange/ExchangeForm';
import { Asset } from '../../types/auth';
// import { getBatchTokenPrices } from '../../services/price';
// import { setupWebSocket, WebSocketTickerData } from '../../api/market';
// import { updateAsset } from '../../store/slices/userSlice';
import {  useDispatch } from 'react-redux';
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
}

interface AssetRowProps {
  asset: CryptoAsset;
  price?: string;
  showNetwork: boolean;
  onExchange: (asset: CryptoAsset) => void;
}

// 提取格式化函数到组件外部
const formatBalance = (balance: string) => {
  const value = parseFloat(balance || '0');
  return value < 0.00000001 ? '0' : value.toFixed(8);
  // if (value > 0.0001 ) {
  //   return value.toFixed(4);
  // }
};

const formatPrice = (price: string) => {
  const value = parseFloat(price || '0');
  return value.toFixed(5);
};

const formatValue = (value: string) => {
  const numValue = parseFloat(value || '0');
  return numValue < 0.0001 ? '0' : numValue.toFixed(2);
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
           prevAsset.network === nextAsset.network;
  });
};

// 提取资产信息组件以优化重渲染
const AssetInfo = memo(({ asset }: { asset: CryptoAsset }) => (
  <div className="flex items-center">
    <img
      src={asset.icon}
      alt={asset.symbol}
      className="w-6 h-6 mr-2"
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
        img.src = networkFallback[network] || '/icons/eth.svg';
      }}
    />
    <span>{asset.name}</span>
    <span className="ml-2 text-gray-500">({asset.symbol})</span>
  </div>
));

// 提取AssetRow为独立组件以优化重渲染
const AssetRow = memo(({ asset, showNetwork, onExchange }: AssetRowProps) => {
  const { t } = useTranslation();
  
  // 使用useMemo缓存格式化后的值，并添加防抖动处理
  const formattedBalance = useMemo(() => formatBalance(asset.balance), [asset.balance]);
  const formattedPrice = useMemo(() => formatPrice(asset.price), [asset.price]);
  const formattedValue = useMemo(() => formatValue((parseFloat(asset.balance) * parseFloat(asset.price)).toString()), [asset.balance, asset.price]);
  
  // 使用useCallback缓存点击处理函数，并确保稳定的引用
  const handleAssetExchangeClick = useCallback(() => {
    onExchange(asset);
  }, [asset, onExchange]);
  
  return (
    <tr className="hover:bg-gray-50">
      <td className="whitespace-nowrap text-sm font-medium text-gray-900">
        <AssetInfo asset={asset} />
      </td>
      {showNetwork && (
        <td className="whitespace-nowrap text-sm text-gray-500">
          {asset.network}
        </td>
      )}
      <td className="whitespace-nowrap text-sm text-gray-500 text-right">
        {formattedBalance}
      </td>
      <td className="whitespace-nowrap text-sm text-gray-500 text-right">
        ${formattedPrice}
      </td>
      <td className="whitespace-nowrap text-sm text-gray-500 text-right">
        ${formattedValue}
      </td>
      <td className="col-actions whitespace-nowrap text-center">
        <button
          onClick={handleAssetExchangeClick}
          className="inline-flex items-center justify-center w-28 px-4 py-2 border border-transparent text-sm font-medium rounded-md text-green-500 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 shadow-md hover:shadow-lg transition-all duration-200 ease-in-out hover:scale-105"
        >
          {t('assets.exchange')}
        </button>
      </td>
    </tr>
  );
}, (prevProps, nextProps) => {
  // 深度比较props，只有在真正需要更新时才重新渲染
  return prevProps.asset.symbol === nextProps.asset.symbol &&
         prevProps.asset.balance === nextProps.asset.balance &&
         prevProps.asset.price === nextProps.asset.price &&
         prevProps.asset.value === nextProps.asset.value &&
         prevProps.showNetwork === nextProps.showNetwork //&&
        // prevProps.onExchange === nextProps.onExchange;
});

// 提取表头组件以优化重渲染
const TableHeader = memo(({ showNetworkColumn }: { showNetworkColumn: boolean }) => {
  const { t } = useTranslation();
  return (
    <thead className="bg-gray-50">
      <tr>
        <th scope="col" className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
          {t('assets.cryptocurrency')}
        </th>
        {showNetworkColumn && (
          <th scope="col" className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
            {t('assets.network')}
          </th>
        )}
        <th scope="col" className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
          {t('assets.amount')}
        </th>
        <th scope="col" className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
          {t('assets.price')} (USD)
        </th>
        <th scope="col" className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
          {t('assets.marketValue')}
        </th>
        <th scope="col" className="col-actions text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
          {t('assets.actions')}
        </th>
      </tr>
    </thead>
  );
});

// 提取表格主体组件以优化重渲染
const TableBody = memo(({ assets, showNetworkColumn, onExchange }: { 
  assets: CryptoAsset[]; 
  showNetworkColumn: boolean; 
  onExchange: (asset: CryptoAsset) => void;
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
              key={`${safeAsset.symbol}-${safeAsset.network}`}
              asset={updatedAsset}
              showNetwork={showNetworkColumn}
              onExchange={onExchange}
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
  }, [assets, priceData, showNetworkColumn, onExchange, dispatch]);

  if (assets.length === 0) {
    return (
      <tbody className="bg-white divide-y divide-gray-200">
        <tr>
          <td colSpan={showNetworkColumn ? 6 : 5} className="px-6 py-4 text-center text-sm text-gray-500">
            {t('assets.noAssets')}
          </td>
        </tr>
      </tbody>
    );
  }

  return (
    <tbody className="bg-white divide-y divide-gray-200">
      {assetRows}
    </tbody>
  );
});

// 提取加载组件以优化重渲染
const LoadingSpinner = memo(() => (
  <div className="flex justify-center items-center h-64">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
  </div>
));

// 提取表格组件以优化重渲染
const Table = memo(({ assets, showNetworkColumn, onExchange }: {
  assets: CryptoAsset[];
  showNetworkColumn: boolean;
  onExchange: (asset: CryptoAsset) => void;
}) => (
  <div className="overflow-x-auto">
    <table className="assets-table-layout min-w-full divide-y divide-gray-200">
      <TableHeader showNetworkColumn={showNetworkColumn} />
      <TableBody 
        assets={assets} 
        showNetworkColumn={showNetworkColumn} 
        onExchange={onExchange}
      />
    </table>
  </div>
));

// 提取ExchangeDialog为独立组件
const ExchangeDialog = memo(({ 
  open, 
  onOpenChange, 
  selectedAsset 
}: { 
  open: boolean; 
  onOpenChange: (open: boolean) => void; 
  selectedAsset: Asset | null;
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
            {t('exchange.title')} - {selectedAsset?.symbol}
          </div>
          {selectedAsset && (
            <ExchangeForm 
              initialAsset={selectedAsset}
              onComplete={handleComplete}
            />
          )}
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
  hideEmptyState = false
}: AssetListProps) => {
  const [showExchangeDialog, setShowExchangeDialog] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  
  // Reset selected asset when assets change (e.g., on wallet/network switch)
  useEffect(() => {
    setSelectedAsset(null);
    setShowExchangeDialog(false);
  }, [assets]);

  // 使用useCallback缓存点击处理函数，并确保稳定的引用
  const handleExchangeButtonClick = useCallback((asset: CryptoAsset) => {
    try {
      const assetForExchange: Asset = {
        symbol: asset.symbol,
        name: asset.name,
        balance: asset.balance || '0',
        network: asset.network || 'ETH',
        contractAddress: asset.contractAddress || '',
        decimals: asset.decimals || 18,
        icon: asset.icon || ''
      };
      setSelectedAsset(assetForExchange);
      setShowExchangeDialog(true);
    } catch (error) {
      console.error('Error converting asset for exchange:', error);
    }
  }, []);

  // 使用useMemo缓存表格内容，确保稳定的依赖项
  const tableContent = useMemo(() => {
    if (isLoading) {
      return <LoadingSpinner />;
    }
    return (
      <Table
        assets={assets}
        showNetworkColumn={showNetworkColumn}
        onExchange={handleExchangeButtonClick}
      />
    );
  }, [assets, showNetworkColumn, isLoading, handleExchangeButtonClick]);

  if (!isLoading && hideEmptyState && assets.length === 0) {
    return null;
  }

  return (
    <>
      {tableContent}
      <ExchangeDialog
        open={showExchangeDialog}
        onOpenChange={setShowExchangeDialog}
        selectedAsset={selectedAsset}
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
         areAssetsEqual(prevProps.assets, nextProps.assets);
});

export default AssetsList;