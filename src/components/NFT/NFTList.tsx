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

const NFTList: React.FC<NFTListProps> = ({ selectedNetwork = ALL_NETWORKS_ID }) => {
  const { t } = useTranslation();
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const [nfts, setNfts] = useState<NFT[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedNFT, setSelectedNFT] = useState<NFT | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 获取要查询的网络列表
  const networksToQuery = useMemo(() => {
    if (selectedNetwork === ALL_NETWORKS_ID) {
      return SUPPORTED_NETWORKS.filter(n => 
        n.id !== 'BITCOIN' && n.id !== 'SUI' // 暂时不支持这些网络的NFT
      ).map(n => n.id);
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
        
        if (fetchedNFTs.length === 0) {
          setError(t('nft.noNFTsFound') || '未找到NFT');
        }
      } catch (err) {
        console.error('获取NFT失败:', err);
        setError(t('nft.fetchError') || '获取NFT失败，请稍后重试');
        setNfts([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchNFTs();
  }, [selectedWallet, networksToQuery, t]);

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

  if (error && nfts.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="text-gray-500 mb-4">{error}</div>
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
        >
          {t('common.retry') || '重试'}
        </button>
      </div>
    );
  }

  if (nfts.length === 0) {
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
          {t('nft.noNFTsDescription') || '您的钱包中还没有NFT资产'}
        </p>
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
              {t('nft.totalNFTs') || 'NFT总数'}: {nfts.length}
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              {Object.keys(nftsByNetwork).length} {t('nft.networks') || '个网络'}
            </p>
          </div>
        </div>
      </div>

      {/* NFT网格 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {nfts.map((nft) => (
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
        />
      )}
    </div>
  );
};

export default NFTList;

