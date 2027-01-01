import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { getAllNFTs, getOwnedNft, mintNft, KNOWN_NFT_CONTRACTS } from '../../services/nftService';
import { resolveNftAddress } from '../../services/nftDiscovery';
import { buyListing, cancelListing, listMarket, loadMarketAddress, type MarketListing } from '../../services/nftMarketService';
import { inferWalletNetwork } from '../../utils/walletAddress';
import type { NFT } from '../../types/nft';
import NFTDetailModal from './NFTDetailModal';
import { SUPPORTED_NETWORKS, ALL_NETWORKS_ID, networkDisplayName } from '../NetworkSelector/networkConstants';
import { imageFileToDataUri, nftImageSrc } from '../../utils/nftImage';
import { isNftHidden, nftHiddenKey, readHiddenNftKeys, writeHiddenNftKeys } from '../../utils/nftHidden';

interface NFTListProps {
  selectedNetwork?: string;
}

const nftKey = nftHiddenKey;
const importedStorageKey = (address: string) => `aegis.importedNfts.${address.toLowerCase()}`;

const readImported = (address: string): NFT[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(importedStorageKey(address)) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};

const NFTList: React.FC<NFTListProps> = ({ selectedNetwork = ALL_NETWORKS_ID }) => {
  const { t } = useTranslation();
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const [nfts, setNfts] = useState<NFT[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedNFT, setSelectedNFT] = useState<NFT | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showHidden, setShowHidden] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const [showImport, setShowImport] = useState(false);
  const [importNetwork, setImportNetwork] = useState('AEGIS');
  const [importContract, setImportContract] = useState('');
  const [importTokenId, setImportTokenId] = useState('');
  const [importError, setImportError] = useState('');
  const [showMint, setShowMint] = useState(false);
  const [mintContract, setMintContract] = useState('');
  const [mintNetwork, setMintNetwork] = useState('AEGIS');
  const [mintImage, setMintImage] = useState<File | null>(null);
  const [mintPreview, setMintPreview] = useState('');
  const [mintTitle, setMintTitle] = useState('');
  const [mintDescription, setMintDescription] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [nftView, setNftView] = useState<'owned' | 'market'>('owned');
  const [listings, setListings] = useState<MarketListing[]>([]);
  const [marketNetwork, setMarketNetwork] = useState('AEGIS_MAINNET');
  const [marketAddress, setMarketAddress] = useState('');
  const [marketLoading, setMarketLoading] = useState(false);

  // 获取要查询的网络列表
  const networksToQuery = useMemo(() => {
    const kind = inferWalletNetwork(selectedWallet?.address);
    const allowed = SUPPORTED_NETWORKS.filter((network) => {
      if (kind === 'SOLANA') return network.id.startsWith('SOLANA');
      if (kind === 'BITCOIN') return network.id.startsWith('BITCOIN');
      if (kind === 'SUI') return network.id.startsWith('SUI');
      if (kind === 'ETHEREUM') return !network.id.startsWith('SOLANA') && !network.id.startsWith('BITCOIN') && !network.id.startsWith('SUI');
      return true;
    });
    if (selectedNetwork === ALL_NETWORKS_ID) {
      return allowed.filter((network) => network.environment !== 'testnet').map((network) => network.id);
    }
    return [selectedNetwork];
  }, [selectedNetwork, selectedWallet?.address]);

  const mintNetworks = useMemo(() => {
    const kind = inferWalletNetwork(selectedWallet?.address);
    if (kind === 'SOLANA' || kind === 'BITCOIN' || kind === 'SUI') return [];
    return ['AEGIS_MAINNET', 'AEGIS'];
  }, [selectedWallet?.address]);

  const marketNetworks = ['AEGIS_MAINNET', 'AEGIS'];

  const mintNetworkLabel = (networkId: string) => {
    const network = SUPPORTED_NETWORKS.find((item) => item.id === networkId);
    return networkDisplayName(network, networkId, t('common.testnet') || '测试网');
  };

  const changeMintNetwork = (nextNetwork: string) => {
    const previousKnown = (KNOWN_NFT_CONTRACTS[mintNetwork] || '').toLowerCase();
    const nextKnown = KNOWN_NFT_CONTRACTS[nextNetwork] || '';
    setMintNetwork(nextNetwork);
    setMintContract((current) => {
      const value = current.trim();
      if (!value || value.toLowerCase() === previousKnown) return nextKnown;
      return current;
    });
  };

  useEffect(() => {
    if (mintNetworks.length === 0) return;
    setMintNetwork((current) => {
      if (selectedNetwork === 'AEGIS' || selectedNetwork === 'AEGIS_MAINNET') return selectedNetwork;
      return mintNetworks.includes(current) ? current : mintNetworks[0];
    });
    setImportNetwork((current) => (networksToQuery.includes(current) ? current : (networksToQuery[0] || current)));
    setMarketNetwork((current) => {
      if (selectedNetwork === 'AEGIS' || selectedNetwork === 'AEGIS_MAINNET') return selectedNetwork;
      return marketNetworks.includes(current) ? current : (marketNetworks[0] || current);
    });
  }, [mintNetworks, marketNetworks, networksToQuery, selectedNetwork]);

  useEffect(() => {
    const known = KNOWN_NFT_CONTRACTS[mintNetwork] || '';
    const knownValues = Object.values(KNOWN_NFT_CONTRACTS).map((value) => value.toLowerCase());
    setMintContract((current) => {
      const value = current.trim();
      if (!value || knownValues.includes(value.toLowerCase())) return known;
      return current;
    });
  }, [mintNetwork]);

  // 获取NFT列表。后台刷新时保持当前画面，避免反复闪烁。
  useEffect(() => {
    let cancelled = false;
    const fetchNFTs = async () => {
      if (!selectedWallet) {
        setNfts([]);
        setIsLoading(false);
        return;
      }

      setIsLoading((current) => current || reloadKey === 0);
      setError(null);

      try {
        const fetchedNFTs = await getAllNFTs(selectedWallet, networksToQuery);
        if (cancelled) return;
        const imported = readImported(selectedWallet.address).filter((nft) => networksToQuery.includes(nft.network));
        setNfts((current) => {
          const merged = [...fetchedNFTs];
          for (const nft of [...imported, ...current]) {
            if (!networksToQuery.includes(nft.network)) continue;
            if (!merged.some((item) => nftKey(item) === nftKey(nft))) merged.unshift(nft);
          }
          return merged;
        });
      } catch (err) {
        if (cancelled) return;
        console.error('获取NFT失败:', err);
        setError(t('nft.fetchError') || '获取NFT失败，请稍后重试');
        setNfts([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchNFTs();
    return () => {
      cancelled = true;
    };
  }, [selectedWallet?.address, selectedWallet?.privateKey, networksToQuery, reloadKey, t]);

  useEffect(() => {
    if (!selectedWallet?.address) {
      setHidden([]);
      return;
    }
    const saved = readHiddenNftKeys(selectedWallet.address);
    setHidden(saved);
    writeHiddenNftKeys(selectedWallet.address, saved);
  }, [selectedWallet?.address]);

  const visibleNfts = useMemo(
    () => nfts.filter((nft) => showHidden || !isNftHidden(nft, hidden)),
    [nfts, hidden, showHidden]
  );

  const hideNft = (nft: NFT) => {
    if (!selectedWallet?.address) return;
    const next = Array.from(new Set([...hidden, nftKey(nft)]));
    setHidden(next);
    writeHiddenNftKeys(selectedWallet.address, next);
    setSelectedNFT(null);
  };

  const unhideNft = (nft: NFT) => {
    if (!selectedWallet?.address) return;
    const next = readHiddenNftKeys(selectedWallet.address).filter((key) => key !== nftKey(nft));
    setHidden(next);
    writeHiddenNftKeys(selectedWallet.address, next);
    if (next.length === 0) setShowHidden(false);
    setSelectedNFT(null);
  };

  const importNft = async () => {
    if (!selectedWallet?.address) return;
    setImportError('');
    setIsLoading(true);
    try {
      const owner = await resolveNftAddress(selectedWallet, importNetwork) || selectedWallet.address;
      const nft = await getOwnedNft(importContract.trim(), importTokenId.trim(), importNetwork, owner);
      if (!nft) {
        setImportError(t('nft.importNotOwner') || '这个地址不是该 NFT 的持有人，或合约里没有这个 Token ID');
        return;
      }
      const saved = readImported(selectedWallet.address);
      if (!saved.some((item) => nftKey(item) === nftKey(nft))) {
        localStorage.setItem(importedStorageKey(selectedWallet.address), JSON.stringify([nft, ...saved]));
      }
      setNfts((current) => current.some((item) => nftKey(item) === nftKey(nft)) ? current : [nft, ...current]);
      setShowImport(false);
      setImportContract('');
      setImportTokenId('');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : (t('nft.importFailed') || '导入失败'));
    } finally {
      setIsLoading(false);
    }
  };

  const mint = async () => {
    if (!selectedWallet?.privateKey) {
      setActionMessage(t('nft.missingKey') || '当前钱包没有可用的私钥');
      return;
    }
    setActionMessage('');
    setIsLoading(true);
    try {
      const imageDataUri = mintImage ? await imageFileToDataUri(mintImage) : '';
      const minted = await mintNft(
        mintNetwork,
        mintContract.trim(),
        selectedWallet.privateKey,
        imageDataUri,
        mintTitle.trim(),
        mintDescription.trim()
      );
      setActionMessage(`${t('nft.minted') || '已铸造'} ${minted.hash}`);
      setMintImage(null);
      setMintPreview('');
      setMintTitle('');
      setMintDescription('');
      if (minted.tokenId) {
        const nft = await getOwnedNft(mintContract.trim(), minted.tokenId, mintNetwork, selectedWallet.address);
        if (nft) {
          setNfts((current) => current.some((item) => nftKey(item) === nftKey(nft)) ? current : [nft, ...current]);
        }
      }
      setReloadKey((value) => value + 1);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : (t('nft.mintFailed') || '铸造失败'));
    } finally {
      setIsLoading(false);
    }
  };

  const refreshMarket = async () => {
    setActionMessage('');
    setMarketLoading(true);
    try {
      const [address, rows] = await Promise.all([
        loadMarketAddress(marketNetwork),
        listMarket(marketNetwork)
      ]);
      setMarketAddress(address);
      setListings(rows);
    } catch (err) {
      setListings([]);
      setActionMessage(err instanceof Error ? err.message : (t('nft.marketFailed') || '读不到市场挂单'));
    } finally {
      setMarketLoading(false);
    }
  };

  useEffect(() => {
    if (nftView !== 'market') return;
    void refreshMarket();
  }, [nftView, marketNetwork]);

  const buy = async (listing: MarketListing) => {
    if (!selectedWallet?.privateKey) return;
    setIsLoading(true);
    try {
      const hash = await buyListing(marketNetwork, listing, selectedWallet.privateKey);
      setActionMessage(`${t('nft.bought') || '已买入'} ${hash}`);
      await refreshMarket();
      setReloadKey((value) => value + 1);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : (t('nft.buyFailed') || '买入失败'));
    } finally {
      setIsLoading(false);
    }
  };

  const cancel = async (listing: MarketListing) => {
    if (!selectedWallet?.privateKey) return;
    setIsLoading(true);
    try {
      const hash = await cancelListing(marketNetwork, listing.id, selectedWallet.privateKey);
      setActionMessage(`${t('nft.cancelled') || '已撤单'} ${hash}`);
      await refreshMarket();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : (t('nft.cancelFailed') || '撤单失败'));
    } finally {
      setIsLoading(false);
    }
  };

  // 按网络分组NFT
  const nftsByNetwork = useMemo(() => {
    const grouped: Record<string, NFT[]> = {};
    nfts.forEach(nft => {
      if (!grouped[nft.network]) {
        grouped[nft.network] = [];
      }
      grouped[nft.network].push(nft);
    });
    return grouped;
  }, [nfts]);

  const viewTabs = (
    <div className="flex flex-wrap gap-2">
      <button
        onClick={() => setNftView('owned')}
        className={`px-3 py-1.5 text-sm rounded-lg whitespace-nowrap ${nftView === 'owned' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-700'}`}
      >
        {t('nft.myNfts') || '我的 NFT'}
      </button>
      <button
        onClick={() => setNftView('market')}
        className={`px-3 py-1.5 text-sm rounded-lg whitespace-nowrap ${nftView === 'market' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-700'}`}
      >
        {t('nft.marketBrowse') || '市场浏览'}
      </button>
    </div>
  );

  const marketBrowse = (
    <div className="space-y-4">
      <div className="bg-white rounded-lg shadow-sm p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">{t('nft.marketBrowse') || '市场浏览'}</h3>
            <p className="text-sm text-gray-500 mt-1">{t('nft.marketHint') || '这里显示当前正在挂单出售的 NFT。'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select value={marketNetworks.includes(marketNetwork) ? marketNetwork : (marketNetworks[0] || marketNetwork)} onChange={(event) => setMarketNetwork(event.target.value)} className="border rounded-lg px-3 py-2">
              {marketNetworks.map((id) => (
                <option key={id} value={id}>{mintNetworkLabel(id)}</option>
              ))}
            </select>
            <button onClick={() => void refreshMarket()} className="px-3 py-2 bg-gray-100 rounded-lg">{t('nft.refresh') || '刷新'}</button>
          </div>
        </div>
        <p className="text-sm text-gray-600">{t('nft.listedCount') || '挂单数量'}: {listings.length}</p>
        {marketAddress && (
          <p className="text-xs text-gray-500 break-all">
            {t('nft.marketContract') || '市场合约'} {marketAddress}
          </p>
        )}
      </div>
      {actionMessage && <p className="text-sm text-gray-700 break-all">{actionMessage}</p>}
      {marketLoading && (
        <div className="text-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
          <div className="mt-3 text-sm text-gray-600">{t('nft.marketLoading') || '正在读取挂单'}</div>
        </div>
      )}
      {!marketLoading && listings.length === 0 && (
        <p className="text-sm text-gray-500">{t('nft.noListings') || '当前没有挂单。打开自己的 NFT，填写价格后可以挂出。'}</p>
      )}
      {!marketLoading && listings.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {listings.map((listing) => (
            <div key={`${listing.network}-${listing.id}`} className="bg-white rounded-lg shadow-sm overflow-hidden">
              <div className="aspect-square bg-gray-100 relative overflow-hidden">
                <img
                  src={nftImageSrc(listing.imageUrl, listing.image)}
                  alt={listing.name || `#${listing.tokenId}`}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    img.src = nftImageSrc();
                  }}
                />
                <div className="absolute top-2 right-2">
                  <span className="px-2 py-1 text-xs font-medium bg-black bg-opacity-60 text-white rounded">
                    {mintNetworkLabel(marketNetwork)}
                  </span>
                </div>
              </div>
              <div className="p-4 space-y-2">
                <h4 className="font-semibold text-gray-900 truncate">{listing.name || `#${listing.tokenId}`}</h4>
                {listing.collection && <p className="text-sm text-gray-500 truncate">{listing.collection}</p>}
                <p className="text-sm text-gray-700">{listing.price} {marketNetwork === 'AEGIS' || marketNetwork === 'AEGIS_MAINNET' ? 'AEG' : ''}</p>
                <p className="text-xs text-gray-500 break-all">{t('nft.seller') || '卖家'} {listing.seller}</p>
                <p className="text-xs text-gray-400">#{listing.tokenId}{listing.amount !== '1' ? ` ×${listing.amount}` : ''}</p>
                <div className="flex gap-2">
                  <button onClick={() => void buy(listing)} disabled={isLoading} className="px-3 py-1.5 text-sm bg-blue-500 text-white rounded-lg disabled:opacity-50">
                    {t('nft.buy') || '买入'}
                  </button>
                  {selectedWallet?.address?.toLowerCase() === listing.seller.toLowerCase() && (
                    <button onClick={() => void cancel(listing)} disabled={isLoading} className="px-3 py-1.5 text-sm bg-gray-100 rounded-lg disabled:opacity-50">
                      {t('nft.cancel') || '撤单'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (nftView === 'market') {
    return (
      <div className="space-y-6">
        {viewTabs}
        {marketBrowse}
      </div>
    );
  }

  if (isLoading && nfts.length === 0 && !showMint && !showImport && !actionMessage) {
    return (
      <div className="space-y-6">
        {viewTabs}
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
          <div className="mt-4 text-gray-600">{t('common.loading')}</div>
        </div>
      </div>
    );
  }

  if (error && nfts.length === 0 && !isLoading) {
    return (
      <div className="space-y-6">
        {viewTabs}
        <div className="text-center py-12">
          <div className="text-gray-500 mb-4">{error}</div>
          <button
            onClick={() => setReloadKey((value) => value + 1)}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
          >
            {t('common.retry') || '重试'}
          </button>
        </div>
      </div>
    );
  }

  if (visibleNfts.length === 0 && !showImport && !showMint) {
    return (
      <div className="space-y-6">
        {viewTabs}
      <div className="text-center py-12">
        <svg
          className="mx-auto h-12 w-12 text-gray-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
        <h3 className="mt-2 text-sm font-medium text-gray-900">
          {t('nft.noNFTs') || '暂无NFT'}
        </h3>
        <p className="mt-1 text-sm text-gray-500">
          {selectedNetwork === ALL_NETWORKS_ID
            ? (t('nft.noNFTsDescription') || '这个地址还没有发现 NFT。也可以用合约地址和 Token ID 手动导入。')
            : `${mintNetworkLabel(selectedNetwork)} · ${t('nft.noNFTsDescription') || '这个地址还没有发现 NFT。也可以用合约地址和 Token ID 手动导入。'}`}
        </p>
        {actionMessage && <p className="mt-3 text-sm text-gray-700 break-all">{actionMessage}</p>}
        {hidden.length > 0 && (
          <p className="mt-3 text-sm text-gray-600">
            {t('nft.hiddenHint') || '有 NFT 已隐藏。点“显示已隐藏”后，再点“显示”即可回到正常列表。'}
          </p>
        )}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button onClick={() => setShowImport(true)} className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 whitespace-nowrap">
            {t('nft.import') || '导入 NFT'}
          </button>
          <button onClick={() => setReloadKey((value) => value + 1)} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 whitespace-nowrap">
            {t('nft.refresh') || '刷新'}
          </button>
          <button onClick={() => setNftView('market')} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg whitespace-nowrap">
            {t('nft.marketBrowse') || '市场浏览'}
          </button>
          <button onClick={() => setShowMint(true)} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg whitespace-nowrap">
            {t('nft.mint') || '铸造'}
          </button>
          {hidden.length > 0 && (
            <button onClick={() => setShowHidden(true)} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg whitespace-nowrap">
              {`${t('nft.showHidden') || '显示已隐藏'} (${hidden.length})`}
            </button>
          )}
        </div>
      </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {viewTabs}
      {/* 统计信息 */}
      <div className="bg-white rounded-lg shadow-sm p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              {t('nft.totalNFTs') || 'NFT总数'}: {visibleNfts.length}
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              {Object.keys(nftsByNetwork).length} {t('nft.networks') || '个网络'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setShowImport((value) => !value)} className="px-3 py-1.5 text-sm bg-blue-500 text-white rounded-lg whitespace-nowrap">
              {t('nft.import') || '导入 NFT'}
            </button>
            <button onClick={() => setReloadKey((value) => value + 1)} className="px-3 py-1.5 text-sm bg-gray-100 rounded-lg whitespace-nowrap">
              {t('nft.refresh') || '刷新'}
            </button>
            <button onClick={() => setShowMint((value) => !value)} className="px-3 py-1.5 text-sm bg-gray-100 rounded-lg whitespace-nowrap">
              {t('nft.mint') || '铸造'}
            </button>
            <button onClick={() => setNftView('market')} className="px-3 py-1.5 text-sm bg-gray-100 rounded-lg whitespace-nowrap">
              {t('nft.marketBrowse') || '市场浏览'}
            </button>
            {hidden.length > 0 && (
              <button onClick={() => setShowHidden((value) => !value)} className="px-3 py-1.5 text-sm bg-gray-100 rounded-lg">
                {showHidden ? (t('nft.hideHidden') || '收起已隐藏') : `${t('nft.showHidden') || '显示已隐藏'} (${hidden.length})`}
              </button>
            )}
          </div>
        </div>
      </div>

      {actionMessage && <p className="text-sm text-gray-700 break-all">{actionMessage}</p>}

      {showMint && (
        <div className="bg-white rounded-lg shadow-sm p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select value={mintNetworks.includes(mintNetwork) ? mintNetwork : (mintNetworks[0] || mintNetwork)} onChange={(event) => changeMintNetwork(event.target.value)} className="border rounded-lg px-3 py-2">
              {mintNetworks.map((id) => (
                <option key={id} value={id}>{mintNetworkLabel(id)}</option>
              ))}
            </select>
            <input value={mintContract} onChange={(event) => setMintContract(event.target.value)} placeholder={t('nft.contractAddress') || '合约地址'} className="border rounded-lg px-3 py-2" />
          </div>
          <p className="text-xs text-gray-500">{t('nft.mintHint') || '合约需要提供 mint(address)、safeMint(address) 或 mint()。'}</p>
          <label className="block text-sm text-gray-700">
            {t('nft.mintTitle') || '标题（可选）'}
            <input
              value={mintTitle}
              onChange={(event) => setMintTitle(event.target.value)}
              maxLength={64}
              placeholder={t('nft.mintTitleHint') || '不填时使用默认标题'}
              className="mt-1 w-full border rounded-lg px-3 py-2"
            />
          </label>
          <label className="block text-sm text-gray-700">
            {t('nft.mintDescription') || '说明（可选）'}
            <textarea
              value={mintDescription}
              onChange={(event) => setMintDescription(event.target.value)}
              maxLength={500}
              rows={3}
              placeholder={t('nft.mintDescriptionHint') || '不填时使用默认说明'}
              className="mt-1 w-full border rounded-lg px-3 py-2"
            />
          </label>
          <label className="block text-sm text-gray-700">
            {t('nft.mintImage') || '图片（可选）'}
            <input
              type="file"
              accept="image/*"
              className="mt-1 block w-full text-sm"
              onChange={(event) => {
                const file = event.target.files?.[0] || null;
                setMintImage(file);
                setMintPreview(file ? URL.createObjectURL(file) : '');
              }}
            />
          </label>
          <p className="text-xs text-gray-500">{t('nft.mintImageHint') || '可以不上传图片。不上传时会使用默认图片。'}</p>
          {mintPreview && <img src={mintPreview} alt="" className="h-24 w-24 rounded-lg object-cover border" />}
          <button onClick={() => void mint()} disabled={isLoading || !mintContract} className="px-4 py-2 bg-blue-500 text-white rounded-lg disabled:opacity-50">
            {isLoading ? (t('common.loading') || '加载中...') : (t('nft.mint') || '铸造')}
          </button>
        </div>
      )}

      {showImport && (
        <div className="bg-white rounded-lg shadow-sm p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={importNetwork} onChange={(event) => setImportNetwork(event.target.value)} className="border rounded-lg px-3 py-2">
              {networksToQuery.filter((id) => id !== 'SOLANA' && id !== 'SUI').map((id) => (
                <option key={id} value={id}>{mintNetworkLabel(id)}</option>
              ))}
            </select>
            <input value={importContract} onChange={(event) => setImportContract(event.target.value)} placeholder={t('nft.contractAddress') || '合约地址'} className="border rounded-lg px-3 py-2" />
            <input value={importTokenId} onChange={(event) => setImportTokenId(event.target.value)} placeholder={t('nft.tokenId') || 'Token ID'} className="border rounded-lg px-3 py-2" />
          </div>
          {importError && <p className="text-sm text-red-600">{importError}</p>}
          <button onClick={() => void importNft()} disabled={isLoading || !importContract || !importTokenId} className="px-4 py-2 bg-blue-500 text-white rounded-lg disabled:opacity-50">
            {t('nft.confirmImport') || '确认导入'}
          </button>
        </div>
      )}

      {/* NFT网格 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {visibleNfts.map((nft) => (
          <div
            key={`${nft.contractAddress}-${nft.tokenId}-${nft.network}`}
            onClick={() => setSelectedNFT(nft)}
            className="bg-white rounded-lg shadow-sm overflow-hidden cursor-pointer hover:shadow-md transition-shadow"
          >
            {/* NFT图片 */}
            <div className="aspect-square bg-gray-100 relative overflow-hidden">
              <img
                src={nftImageSrc(nft.imageUrl, nft.image)}
                alt={nft.name}
                className="w-full h-full object-cover"
                onError={(e) => {
                  const img = e.currentTarget as HTMLImageElement;
                  img.src = nftImageSrc();
                }}
              />
              
              {/* 网络标签 */}
              <div className="absolute top-2 right-2">
                <span className="px-2 py-1 text-xs font-medium bg-black bg-opacity-60 text-white rounded">
                  {mintNetworkLabel(nft.network)}
                </span>
              </div>
              {isNftHidden(nft, hidden) && (
                <div className="absolute top-2 left-2">
                  <span className="px-2 py-1 text-xs font-medium bg-gray-800 bg-opacity-70 text-white rounded">
                    {t('nft.hidden') || '已隐藏'}
                  </span>
                </div>
              )}
            </div>

            {/* NFT信息 */}
            <div className="p-4">
              <h4 className="font-semibold text-gray-900 truncate mb-1">
                {nft.name || `#${nft.tokenId}`}
              </h4>
              {nft.collection && (
                <p className="text-sm text-gray-500 truncate">
                  {nft.collection.name}
                </p>
              )}
              {nft.quantity && nft.quantity !== '1' && (
                <p className="text-xs text-gray-400 mt-1">×{nft.quantity}</p>
              )}
              {isNftHidden(nft, hidden) ? (
                <button
                  onClick={(event) => {
                    event.stopPropagation();
                    unhideNft(nft);
                  }}
                  className="mt-3 w-full px-3 py-1.5 text-sm bg-blue-500 text-white rounded-lg"
                >
                  {t('nft.unhide') || '显示'}
                </button>
              ) : (
                <button
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedNFT(nft);
                  }}
                  className="mt-3 w-full px-3 py-1.5 text-sm bg-green-600 text-white rounded-lg"
                >
                  {t('nft.send') || '发送 NFT'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* NFT详情模态框 */}
      {selectedNFT && (
        <NFTDetailModal
          nft={selectedNFT}
          isOpen={!!selectedNFT}
          onClose={() => setSelectedNFT(null)}
          isHidden={isNftHidden(selectedNFT, hidden)}
          onHide={() => hideNft(selectedNFT)}
          onUnhide={() => unhideNft(selectedNFT)}
          onSent={() => {
            setNfts((current) => current.filter((item) => nftKey(item) !== nftKey(selectedNFT)));
          }}
        />
      )}
    </div>
  );
};

export default NFTList;

