import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import { getAllNFTs, getERC721NFT } from '../../services/nftService';
import type { NFT } from '../../types/nft';
import NFTDetailModal from './NFTDetailModal';
import { SUPPORTED_NETWORKS, ALL_NETWORKS_ID } from '../NetworkSelector/networkConstants';

interface NFTListProps {
  selectedNetwork?: string;
}

const nftKey = (nft: NFT) => `${nft.network}:${nft.contractAddress.toLowerCase()}:${nft.tokenId}`;
const hiddenStorageKey = (address: string) => `aegis.hiddenNfts.${address.toLowerCase()}`;

const NFTList: React.FC<NFTListProps> = ({ selectedNetwork = ALL_NETWORKS_ID }) => {
  const { t } = useTranslation();
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const [nfts, setNfts] = useState<NFT[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedNFT, setSelectedNFT] = useState<NFT | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showHidden, setShowHidden] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const [showImport, setShowImport] = useState(false);
  const [importNetwork, setImportNetwork] = useState('ETHEREUM');
  const [importContract, setImportContract] = useState('');
  const [importTokenId, setImportTokenId] = useState('');
  const [importError, setImportError] = useState('');

  // 获取要查询的网络列表
  const networksToQuery = useMemo(() => {
    if (selectedNetwork === ALL_NETWORKS_ID) {
      return SUPPORTED_NETWORKS.filter(n => n.id !== 'BITCOIN' && n.environment !== 'testnet').map(n => n.id);
    }
    return [selectedNetwork];
  }, [selectedNetwork]);

  // 获取NFT列表
  useEffect(() => {
    const fetchNFTs = async () => {
      if (!selectedWallet) {
        setNfts([]);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        // 使用公开的NFT API获取数据
        // 这里使用一个示例实现，实际应该使用专业的NFT API
        const fetchedNFTs = await getAllNFTs(selectedWallet.address, networksToQuery);
        setNfts(fetchedNFTs);
        
      } catch (err) {
        console.error('获取NFT失败:', err);
        setError(t('nft.fetchError') || '获取NFT失败，请稍后重试');
        setNfts([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchNFTs();
  }, [selectedWallet, networksToQuery, reloadKey, t]);

  useEffect(() => {
    if (!selectedWallet?.address) {
      setHidden([]);
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(hiddenStorageKey(selectedWallet.address)) || '[]');
      setHidden(Array.isArray(saved) ? saved : []);
    } catch {
      setHidden([]);
    }
  }, [selectedWallet?.address]);

  const visibleNfts = useMemo(
    () => nfts.filter((nft) => showHidden || !hidden.includes(nftKey(nft))),
    [nfts, hidden, showHidden]
  );

  const hideNft = (nft: NFT) => {
    if (!selectedWallet?.address) return;
    const next = Array.from(new Set([...hidden, nftKey(nft)]));
    setHidden(next);
    localStorage.setItem(hiddenStorageKey(selectedWallet.address), JSON.stringify(next));
    setSelectedNFT(null);
  };

  const importNft = async () => {
    if (!selectedWallet?.address) return;
    setImportError('');
    setIsLoading(true);
    try {
      const nft = await getERC721NFT(importContract.trim(), importTokenId.trim(), importNetwork, selectedWallet.address);
      if (!nft) {
        setImportError(t('nft.importNotOwner') || '这个地址不是该 NFT 的持有人，或合约里没有这个 Token ID');
        return;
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

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
        <div className="mt-4 text-gray-600">{t('common.loading')}</div>
      </div>
    );
  }

  if (error && nfts.length === 0 && !isLoading) {
    return (
      <div className="text-center py-12">
        <div className="text-gray-500 mb-4">{error}</div>
        <button
          onClick={() => setReloadKey((value) => value + 1)}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
        >
          {t('common.retry') || '重试'}
        </button>
      </div>
    );
  }

  if (visibleNfts.length === 0 && !showImport) {
    return (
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
          {t('nft.noNFTsDescription') || '这个地址还没有发现 NFT。也可以用合约地址和 Token ID 手动导入。'}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <button onClick={() => setShowImport(true)} className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600">
            {t('nft.import') || '导入 NFT'}
          </button>
          <button onClick={() => setReloadKey((value) => value + 1)} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200">
            {t('nft.refresh') || '刷新'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 统计信息 */}
      <div className="bg-white rounded-lg shadow-sm p-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              {t('nft.totalNFTs') || 'NFT总数'}: {visibleNfts.length}
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              {Object.keys(nftsByNetwork).length} {t('nft.networks') || '个网络'}
            </p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setShowImport((value) => !value)} className="px-3 py-1.5 text-sm bg-blue-500 text-white rounded-lg">
              {t('nft.import') || '导入 NFT'}
            </button>
            <button onClick={() => setReloadKey((value) => value + 1)} className="px-3 py-1.5 text-sm bg-gray-100 rounded-lg">
              {t('nft.refresh') || '刷新'}
            </button>
            {hidden.length > 0 && (
              <button onClick={() => setShowHidden((value) => !value)} className="px-3 py-1.5 text-sm bg-gray-100 rounded-lg">
                {showHidden ? (t('nft.hideHidden') || '收起已隐藏') : `${t('nft.showHidden') || '显示已隐藏'} (${hidden.length})`}
              </button>
            )}
          </div>
        </div>
      </div>

      {showImport && (
        <div className="bg-white rounded-lg shadow-sm p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={importNetwork} onChange={(event) => setImportNetwork(event.target.value)} className="border rounded-lg px-3 py-2">
              {networksToQuery.filter((id) => id !== 'SOLANA' && id !== 'SUI').map((id) => (
                <option key={id} value={id}>{id}</option>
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
              {nft.imageUrl ? (
                <img
                  src={nft.imageUrl}
                  alt={nft.name}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    img.src = '/icons/nft-placeholder.svg';
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-400 to-purple-500">
                  <svg
                    className="w-16 h-16 text-white opacity-50"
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
                </div>
              )}
              
              {/* 网络标签 */}
              <div className="absolute top-2 right-2">
                <span className="px-2 py-1 text-xs font-medium bg-black bg-opacity-60 text-white rounded">
                  {nft.network}
                </span>
              </div>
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
          onHide={() => hideNft(selectedNFT)}
          onSent={() => {
            setNfts((current) => current.filter((item) => nftKey(item) !== nftKey(selectedNFT)));
          }}
        />
      )}
    </div>
  );
};

export default NFTList;

