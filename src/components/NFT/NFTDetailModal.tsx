import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { Dialog, DialogContent } from '../ui/Dialog';
import type { NFT } from '../../types/nft';
import { SUPPORTED_NETWORKS } from '../NetworkSelector/networkConstants';
import { readNftApproval, setNftApproval, transferNFT } from '../../services/nftService';
import { listNftForSale } from '../../services/nftMarketService';
import { RootState } from '../../store';

interface NFTDetailModalProps {
  nft: NFT;
  isOpen: boolean;
  onClose: () => void;
  onHide?: () => void;
  onSent?: () => void;
}

const NFTDetailModal: React.FC<NFTDetailModalProps> = ({ nft, isOpen, onClose, onHide, onSent }) => {
  const { t } = useTranslation();
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const [recipient, setRecipient] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [txHash, setTxHash] = useState('');
  const [spender, setSpender] = useState('');
  const [approvalText, setApprovalText] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const evmNft = Boolean(nft.contractAddress?.startsWith('0x') && nft.standard !== 'SPL' && nft.standard !== 'SUI' && nft.standard !== 'ORDINAL');
  const network = SUPPORTED_NETWORKS.find(n => n.id === nft.network);

  const send = async () => {
    if (!selectedWallet?.privateKey) {
      setSendError(t('nft.missingKey') || '当前钱包没有可用的私钥');
      return;
    }
    setSending(true);
    setSendError('');
    try {
      const hash = await transferNFT(nft, recipient.trim(), selectedWallet.privateKey);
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
                  className="w-24 h-24 text-white opacity-50"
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
                    <span className="text-sm text-gray-900">{network?.name || nft.network}</span>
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

            {evmNft && (
              <div className="border-t border-gray-200 pt-4 space-y-3">
                <h3 className="text-sm font-semibold text-gray-700">{t('nft.approval') || '授权'}</h3>
                <input value={spender} onChange={(event) => setSpender(event.target.value)} placeholder={t('nft.spender') || '被授权地址'} className="w-full border rounded-lg px-3 py-2" />
                {approvalText && <p className="text-sm text-gray-600 break-all">{approvalText}</p>}
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      if (!selectedWallet) return;
                      void readNftApproval(nft, selectedWallet.address, spender.trim()).then((result) => {
                        setApprovalText(result.approved || result.operatorApproved ? `${t('nft.approved') || '已授权'} ${result.approved || spender}` : (t('nft.notApproved') || '尚未授权'));
                      }).catch((error) => setApprovalText(error instanceof Error ? error.message : '读取授权失败'));
                    }}
                    className="flex-1 px-3 py-2 bg-gray-100 rounded-lg"
                  >
                    {t('nft.checkApproval') || '查看授权'}
                  </button>
                  <button
                    onClick={() => {
                      if (!selectedWallet?.privateKey) return;
                      void setNftApproval(nft, selectedWallet.privateKey, spender.trim(), true).then((hash) => setApprovalText(`${t('nft.approved') || '已授权'} ${hash}`)).catch((error) => setApprovalText(error instanceof Error ? error.message : '授权失败'));
                    }}
                    className="flex-1 px-3 py-2 bg-blue-500 text-white rounded-lg"
                  >
                    {t('nft.approve') || '授权'}
                  </button>
                  <button
                    onClick={() => {
                      if (!selectedWallet?.privateKey) return;
                      void setNftApproval(nft, selectedWallet.privateKey, spender.trim(), false).then((hash) => setApprovalText(`${t('nft.revoked') || '已取消授权'} ${hash}`)).catch((error) => setApprovalText(error instanceof Error ? error.message : '取消授权失败'));
                    }}
                    className="flex-1 px-3 py-2 bg-gray-100 rounded-lg"
                  >
                    {t('nft.revoke') || '取消授权'}
                  </button>
                </div>
              </div>
            )}

            {evmNft && (
              <div className="border-t border-gray-200 pt-4 space-y-3">
                <h3 className="text-sm font-semibold text-gray-700">{t('nft.listForSale') || '挂单出售'}</h3>
                <input value={salePrice} onChange={(event) => setSalePrice(event.target.value)} placeholder={t('nft.salePrice') || '价格，单位为该网络主币'} className="w-full border rounded-lg px-3 py-2" />
                <button
                  onClick={() => {
                    if (!selectedWallet?.privateKey) return;
                    void listNftForSale(nft, salePrice.trim(), selectedWallet.privateKey).then((hash) => {
                      setTxHash(hash);
                      onSent?.();
                    }).catch((error) => setSendError(error instanceof Error ? error.message : '挂单失败'));
                  }}
                  disabled={!salePrice}
                  className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
                >
                  {t('nft.listForSale') || '挂单出售'}
                </button>
              </div>
            )}

            {/* 操作按钮 */}
            <div className="border-t border-gray-200 pt-4 space-y-3">
              <h3 className="text-sm font-semibold text-gray-700">{t('nft.send') || '转出 NFT'}</h3>
              <input
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
                placeholder={t('nft.recipient') || '收款地址'}
                className="w-full border rounded-lg px-3 py-2"
              />
              {sendError && <p className="text-sm text-red-600">{sendError}</p>}
              {txHash && <p className="text-sm text-green-700 break-all">{t('nft.sent') || '已发送'} {txHash}</p>}
              <button
                onClick={() => void send()}
                disabled={sending || !recipient}
                className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {sending ? (t('nft.sending') || '发送中...') : (t('nft.send') || '转出 NFT')}
              </button>
            </div>

            <div className="flex space-x-3 pt-4 border-t border-gray-200">
              {network?.explorerUrl && (
                <button
                  onClick={handleViewOnExplorer}
                  className="flex-1 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                >
                  {t('nft.viewOnExplorer') || '在浏览器中查看'}
                </button>
              )}
              {onHide && (
                <button
                  onClick={onHide}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  {t('nft.hide') || '隐藏'}
                </button>
              )}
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

