const AssetsList = memo(({
  assets, 
  showNetworkColumn = false, 
  isLoading = false 
}: AssetListProps) => {
  const [showExchangeDialog, setShowExchangeDialog] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);

  const handleExchangeClick = useCallback((asset: CryptoAsset) => {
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

  // 使用useMemo缓存表格内容，添加严格的依赖检查
  const tableContent = useMemo(() => {
    if (isLoading) {
      return <LoadingSpinner />;
    }
    return (
      <Table
        assets={assets}
        showNetworkColumn={showNetworkColumn}
        onExchange={handleExchangeClick}
      />
    );
  }, [isLoading, showNetworkColumn, handleExchangeClick]);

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
  // 添加严格的props比较
  return prevProps.isLoading === nextProps.isLoading &&
         prevProps.showNetworkColumn === nextProps.showNetworkColumn &&
         areAssetsEqual(prevProps.assets, nextProps.assets);
});

export default AssetsList;