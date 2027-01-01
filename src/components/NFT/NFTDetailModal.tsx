import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Dialog, DialogContent } from '../ui/Dialog';
import type { NFT } from '../../types/nft';
import { SUPPORTED_NETWORKS, networkDisplayName } from '../NetworkSelector/networkConstants';
import { transferNFT } from '../../services/nftService';
import { listNftForSale } from '../../services/nftMarketService';
import { RootState } from '../../store';
import { nftImageSrc } from '../../utils/nftImage';
import { isNftHidden, nftHiddenKey, readHiddenNftKeys, writeHiddenNftKeys } from '../../utils/nftHidden';

interface NFTDetailModalProps {
  nft: NFT;
  isOpen: boolean;
  onClose: () => void;
  onHide?: () => void;
  onUnhide?: () => void;
  isHidden?: boolean;
  onSent?: () => void;
}

const NFTDetailModal: React.FC<NFTDetailModalProps> = ({ nft, isOpen, onClose, onHide, onUnhide, isHidden, onSent }) => {
  const { t } = useTranslation();
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const storedHidden = selectedWallet?.address ? isNftHidden(nft, readHiddenNftKeys(selectedWallet.address)) : false;
  const nftIsHidden = Boolean(isHidden) || storedHidden;
  const [recipient, setRecipient] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [txHash, setTxHash] = useState('');
  const [listHash, setListHash] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [listError, setListError] = useState('');
  const evmNft = Boolean(nft.contractAddress?.startsWith('0x') && nft.standard !== 'SPL' && nft.standard !== 'SUI' && nft.standard !== 'ORDINAL');
  const network = SUPPORTED_NETWORKS.find(n => n.id === nft.network);

  const send = async () => {
    if (!selectedWallet?.privateKey) {
      setSendError(t('nft.missingKey') || '当前钱包没有可用的私钥');
      return;
    }
    const toAddress = recipient.trim();
    if (nft.contractAddress.startsWith('0x') && !/^0x[a-fA-F0-9]{40}$/.test(toAddress)) {
      setSendError(t('nft.invalidRecipient') || '请填写有效的对方地址');
      return;
    }
    setSending(true);
    setSendError('');
    try {
      const hash = await transferNFT(nft, toAddress, selectedWallet.privateKey);
      setTxHash(hash);
      onSent?.();
    } catch (error) {
      setSendError(error instanceof Error ? error.message : (t('nft.sendFailed') || '转出失败'));
    } finally {
      setSending(false);
    }
  };

  const handleCopyAddress = (address: string) => {
    navigator.clipboard.writeText(address);
    // 可以添加一个toast通知
  };

  const handleViewOnExplorer = () => {
    if (network?.explorerUrl) {
      const url = `${network.explorerUrl}/token/${nft.contractAddress}?a=${nft.tokenId}`;
      window.open(url, '_blank');
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="space-y-6">
          {/* NFT图片 */}
          <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
            <img
              src={nftImageSrc(nft.imageUrl, nft.image)}
              alt={nft.name}
              className="w-full h-full object-cover"
              onError={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                img.src = nftImageSrc();
              }}
            />
          </div>

          {/* NFT信息 */}
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                {nft.name || `#${nft.tokenId}`}
              </h2>
              {nft.collection && (
                <p className="text-lg text-gray-600">
                  {nft.collection.name}
                </p>
              )}
            </div>

            {/* 描述 */}
            {nft.description && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">
                  {t('nft.description') || '描述'}
                </h3>
                <p className="text-gray-600">{nft.description}</p>
              </div>
            )}

            {/* 属性 */}
            {nft.attributes && nft.attributes.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-3">
                  {t('nft.attributes') || '属性'}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {nft.attributes.map((attr, index) => (
                    <div
                      key={index}
                      className="bg-gray-50 rounded-lg p-3 border border-gray-200"
                    >
                      <div className="text-xs text-gray-500 mb-1">
                        {attr.trait_type}
                      </div>
                      <div className="text-sm font-medium text-gray-900">
                        {attr.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 详细信息 */}
            <div className="border-t border-gray-200 pt-4 space-y-3">
              <h3 className="text-sm font-semibold text-gray-700 mb-3">
                {t('nft.details') || '详细信息'}
              </h3>
              
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">
                    {t('nft.tokenId') || 'Token ID'}
                  </span>
                  <span className="text-sm font-mono text-gray-900">
                    {nft.tokenId}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">
                    {t('nft.contractAddress') || '合约地址'}
                  </span>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-mono text-gray-900 truncate max-w-[200px]">
                      {nft.contractAddress}
                    </span>
                    <button
                      onClick={() => handleCopyAddress(nft.contractAddress)}
                      className="text-blue-500 hover:text-blue-600"
                      title={t('common.copy') || '复制'}
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">
                    {t('nft.network') || '网络'}
                  </span>
                  <div className="flex items-center space-x-2">
                    {network?.icon && (
                      <img src={network.icon} alt={network.name} className="w-4 h-4" />
                    )}
                    <span className="text-sm text-gray-900">{networkDisplayName(network, nft.network, t('common.testnet') || '测试网')}</span>
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">
                    {t('nft.standard') || '标准'}
                  </span>
                  <span className="text-sm text-gray-900">{nft.standard || 'ERC721'}</span>
                </div>
              </div>
            </div>

            <div className="border-t border-gray-200 pt-4 space-y-3">
              <h3 className="text-sm font-semibold text-gray-700">{t('nft.send') || '发送 NFT'}</h3>
              <p className="text-xs text-gray-500">{t('nft.sendHint') || '可以把这枚 NFT 免费转给对方。对方不用付款，你只需支付网络费。'}</p>
              <input
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
                placeholder={t('nft.recipient') || '对方地址'}
                className="w-full border rounded-lg px-3 py-2"
              />
              {sendError && <p className="text-sm text-red-600">{sendError}</p>}
              {txHash && <p className="text-sm text-green-700 break-all">{t('nft.sent') || '已发送'} {txHash}</p>}
              <button
                onClick={() => void send()}
                disabled={sending || !recipient}
                className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {sending ? (t('nft.sending') || '发送中...') : (t('nft.send') || '发送 NFT')}
              </button>
            </div>

            {evmNft && (
              <div className="border-t border-gray-200 pt-4 space-y-3">
                <h3 className="text-sm font-semibold text-gray-700">{t('nft.listForSale') || '挂单出售'}</h3>
                <input value={salePrice} onChange={(event) => setSalePrice(event.target.value)} placeholder={t('nft.salePrice') || '价格，单位为该网络主币'} className="w-full border rounded-lg px-3 py-2" />
                {listError && <p className="text-sm text-red-600">{listError}</p>}
                {listHash && <p className="text-sm text-green-700 break-all">{t('nft.listForSale') || '挂单出售'} {listHash}</p>}
                <button
                  onClick={() => {
                    if (!selectedWallet?.privateKey) return;
                    setListError('');
                    void listNftForSale(nft, salePrice.trim(), selectedWallet.privateKey).then((hash) => {
                      setListHash(hash);
                      onSent?.();
                    }).catch((error) => setListError(error instanceof Error ? error.message : '挂单失败'));
                  }}
                  disabled={!salePrice}
                  className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
                >
                  {t('nft.listForSale') || '挂单出售'}
                </button>
              </div>
            )}

            <div className="flex space-x-3 pt-4 border-t border-gray-200">
              {network?.explorerUrl && (
                <button
                  onClick={handleViewOnExplorer}
                  className="flex-1 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                >
                  {t('nft.viewOnExplorer') || '在浏览器中查看'}
                </button>
              )}
              {nftIsHidden ? (
                <button
                  onClick={() => {
                    if (onUnhide) {
                      onUnhide();
                      return;
                    }
                    if (selectedWallet?.address) {
                      const next = readHiddenNftKeys(selectedWallet.address).filter((key) => key !== nftHiddenKey(nft));
                      writeHiddenNftKeys(selectedWallet.address, next);
                    }
                    onClose();
                  }}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  {t('nft.unhide') || '显示'}
                </button>
              ) : onHide ? (
                <button
                  onClick={onHide}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  {t('nft.hide') || '隐藏'}
                </button>
              ) : null}
              <button
                onClick={onClose}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              >
                {t('common.close') || '关闭'}
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default NFTDetailModal;

