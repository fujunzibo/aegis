import type { NFT } from '../types/nft';

export const nftHiddenKey = (nft: Pick<NFT, 'network' | 'contractAddress' | 'tokenId'>) =>
  `${String(nft.network || '').toUpperCase()}:${String(nft.contractAddress || '').toLowerCase()}:${String(nft.tokenId)}`;

export const hiddenStorageKey = (address: string) => `aegis.hiddenNfts.${address.toLowerCase()}`;

export const normalizeHiddenKey = (key: string) => {
  const parts = String(key).split(':');
  if (parts.length < 3) return String(key);
  const tokenId = parts.pop() as string;
  const contractAddress = parts.pop() as string;
  const network = parts.join(':');
  return `${network.toUpperCase()}:${contractAddress.toLowerCase()}:${tokenId}`;
};

export const readHiddenNftKeys = (address: string): string[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(hiddenStorageKey(address)) || '[]');
    if (!Array.isArray(saved)) return [];
    return Array.from(new Set(saved.map((item) => normalizeHiddenKey(String(item)))));
  } catch {
    return [];
  }
};

export const writeHiddenNftKeys = (address: string, keys: string[]) => {
  localStorage.setItem(hiddenStorageKey(address), JSON.stringify(keys.map(normalizeHiddenKey)));
};

export const isNftHidden = (nft: Pick<NFT, 'network' | 'contractAddress' | 'tokenId'>, keys: string[]) => {
  const key = nftHiddenKey(nft);
  return keys.some((item) => normalizeHiddenKey(item) === key);
};
