export interface NFT {
  tokenId: string;
  contractAddress: string;
  name: string;
  description?: string;
  image?: string;
  imageUrl?: string;
  animationUrl?: string;
  attributes?: NFTAttribute[];
  collection?: NFTCollection;
  network: string;
  standard?: 'ERC721' | 'ERC1155' | 'SPL' | 'SUI' | 'ORDINAL';
  owner?: string;
  quantity?: string;
  metadata?: any;
}

export interface NFTAttribute {
  trait_type: string;
  value: string | number;
  display_type?: string;
}

export interface NFTCollection {
  name: string;
  symbol?: string;
  contractAddress: string;
  description?: string;
  image?: string;
  totalSupply?: number;
  verified?: boolean;
}

export interface NFTBalance {
  contractAddress: string;
  tokenIds: string[];
  network: string;
  standard: 'ERC721' | 'ERC1155' | 'SPL' | 'SUI';
}

