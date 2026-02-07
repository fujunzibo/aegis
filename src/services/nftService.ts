import Web3 from 'web3';
import { ethers } from 'ethers';
import { Connection, PublicKey } from '@solana/web3.js';
import { getWeb3Instance } from './walletService';
import { getSolanaConnection } from './solanaWalletService';
import { SUPPORTED_NETWORKS } from '../components/NetworkSelector/networkConstants';
import type { NFT, NFTCollection } from '../types/nft';

// ERC721 ABI
const ERC721_ABI = [
  {
    constant: true,
    inputs: [{ name: '_owner', type: 'address' }],
    name: 'balanceOf',
    outputs: [{ name: '', type: 'uint256' }],
    type: 'function'
  },
  {
    constant: true,
    inputs: [{ name: '_owner', type: 'address' }, { name: '_index', type: 'uint256' }],
    name: 'tokenOfOwnerByIndex',
    outputs: [{ name: '', type: 'uint256' }],
    type: 'function'
  },
  {
    constant: true,
    inputs: [{ name: '_tokenId', type: 'uint256' }],
    name: 'tokenURI',
    outputs: [{ name: '', type: 'string' }],
    type: 'function'
  },
  {
    constant: true,
    inputs: [],
    name: 'name',
    outputs: [{ name: '', type: 'string' }],
    type: 'function'
  },
  {
    constant: true,
    inputs: [],
    name: 'symbol',
    outputs: [{ name: '', type: 'string' }],
    type: 'function'
  },
  {
    constant: true,
    inputs: [{ name: '_tokenId', type: 'uint256' }],
    name: 'ownerOf',
    outputs: [{ name: '', type: 'address' }],
    type: 'function'
  }
];

// ERC1155 ABI
const ERC1155_ABI = [
  {
    constant: true,
    inputs: [{ name: '_owner', type: 'address' }],
    name: 'balanceOfBatch',
    outputs: [{ name: '', type: 'uint256[]' }],
    type: 'function'
  }
];

// 获取IPFS URL
const getIPFSUrl = (url: string): string => {
  if (!url) return '';
  if (url.startsWith('ipfs://')) {
    return `https://ipfs.io/ipfs/${url.replace('ipfs://', '')}`;
  }
  if (url.startsWith('https://') || url.startsWith('http://')) {
    return url;
  }
  return url;
};

// 获取NFT元数据
const fetchNFTMetadata = async (tokenURI: string): Promise<any> => {
  try {
    const url = getIPFSUrl(tokenURI);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error('获取NFT元数据失败:', error);
    return null;
  }
};

// 获取EVM链上的NFT（ERC721）
export const getEVMNFTs = async (
  address: string,
  networkId: string
): Promise<NFT[]> => {
  try {
    const web3 = await getWeb3Instance(networkId);
    const network = SUPPORTED_NETWORKS.find(n => n.id === networkId.toUpperCase());
    
    if (!network) {
      throw new Error(`不支持的网络: ${networkId}`);
    }

    // 使用Alchemy或OpenSea API获取NFT（这里使用简单的合约扫描方式）
    // 注意：实际应用中应该使用专业的NFT API服务如Alchemy、Moralis等
    
    // 这里提供一个基础实现，通过已知的NFT合约地址获取
    // 实际应用中应该使用NFT索引服务
    const nfts: NFT[] = [];
    
    // 示例：可以添加一些已知的NFT合约地址
    // 实际应用中应该从API获取用户拥有的所有NFT合约
    
    return nfts;
  } catch (error) {
    console.error(`获取${networkId}网络NFT失败:`, error);
    return [];
  }
};

// 获取单个ERC721 NFT详情
export const getERC721NFT = async (
  contractAddress: string,
  tokenId: string,
  networkId: string,
  ownerAddress: string
): Promise<NFT | null> => {
  try {
    const web3 = await getWeb3Instance(networkId);
    const contract = new web3.eth.Contract(ERC721_ABI as any, contractAddress);
    
    // 验证所有者
    try {
      const owner = await contract.methods.ownerOf(tokenId).call() as string;
      if (owner && typeof owner === 'string' && owner.toLowerCase() !== ownerAddress.toLowerCase()) {
        return null;
      }
    } catch (error) {
      console.error('验证NFT所有者失败:', error);
      return null;
    }

    // 获取合约信息
    let name = '';
    let symbol = '';
    try {
      name = (await contract.methods.name().call() as string) || '';
      symbol = (await contract.methods.symbol().call() as string) || '';
    } catch (error) {
      console.warn('获取合约名称失败:', error);
    }

    // 获取tokenURI
    let tokenURI = '';
    try {
      tokenURI = await contract.methods.tokenURI(tokenId).call();
    } catch (error) {
      console.error('获取tokenURI失败:', error);
      return null;
    }

    // 获取元数据
    const metadata = await fetchNFTMetadata(tokenURI);
    if (!metadata) {
      return null;
    }

    const nft: NFT = {
      tokenId,
      contractAddress,
      name: metadata.name || `${symbol} #${tokenId}`,
      description: metadata.description,
      image: metadata.image ? getIPFSUrl(metadata.image) : undefined,
      imageUrl: metadata.image ? getIPFSUrl(metadata.image) : undefined,
      animationUrl: metadata.animation_url ? getIPFSUrl(metadata.animation_url) : undefined,
      attributes: metadata.attributes || [],
      collection: {
        name: name || 'Unknown Collection',
        symbol: symbol,
        contractAddress,
      },
      network: networkId.toUpperCase(),
      standard: 'ERC721',
      owner: ownerAddress,
      metadata
    };

    return nft;
  } catch (error) {
    console.error('获取ERC721 NFT详情失败:', error);
    return null;
  }
};

// 使用Alchemy API获取NFT（推荐方式）
export const getNFTsFromAlchemy = async (
  address: string,
  networkId: string
): Promise<NFT[]> => {
  try {
    // Alchemy API端点映射
    const alchemyEndpoints: Record<string, string> = {
      'ETHEREUM': 'eth-mainnet',
      'POLYGON': 'polygon-mainnet',
      'ARBITRUM': 'arb-mainnet',
      'OPTIMISM': 'opt-mainnet',
    };

    const alchemyNetwork = alchemyEndpoints[networkId.toUpperCase()];
    if (!alchemyNetwork) {
      // 如果不支持Alchemy，使用基础方法
      return await getEVMNFTs(address, networkId);
    }

    // 注意：这里需要配置Alchemy API Key
    // const apiKey = import.meta.env.VITE_ALCHEMY_API_KEY;
    // if (!apiKey) {
    //   console.warn('未配置Alchemy API Key，使用基础方法');
    //   return await getEVMNFTs(address, networkId);
    // }

    // const url = `https://${alchemyNetwork}.g.alchemy.com/nft/v2/${apiKey}/getNFTs?owner=${address}`;
    // const response = await fetch(url);
    // const data = await response.json();
    
    // 实际实现应该解析Alchemy返回的数据
    return [];
  } catch (error) {
    console.error('从Alchemy获取NFT失败:', error);
    return await getEVMNFTs(address, networkId);
  }
};

// 获取Solana NFT
export const getSolanaNFTs = async (address: string): Promise<NFT[]> => {
  try {
    const connection = getSolanaConnection('SOLANA');
    const publicKey = new PublicKey(address);
    
    // 使用Metaplex或Helius API获取Solana NFT
    // 这里提供一个基础实现框架
    
    // 实际实现应该使用Metaplex SDK或Helius API
    // const nfts = await metaplex.nfts().findAllByOwner({ owner: publicKey });
    
    return [];
  } catch (error) {
    console.error('获取Solana NFT失败:', error);
    return [];
  }
};

// 获取所有网络的NFT
export const getAllNFTs = async (
  address: string,
  networkIds: string[]
): Promise<NFT[]> => {
  const allNFTs: NFT[] = [];
  
  for (const networkId of networkIds) {
    try {
      let nfts: NFT[] = [];
      
      if (networkId.toUpperCase() === 'SOLANA') {
        nfts = await getSolanaNFTs(address);
      } else {
        // 优先使用Alchemy API
        nfts = await getNFTsFromAlchemy(address, networkId);
      }
      
      allNFTs.push(...nfts);
    } catch (error) {
      console.error(`获取${networkId}网络NFT失败:`, error);
    }
  }
  
  return allNFTs;
};

// 获取NFT集合信息
export const getNFTCollection = async (
  contractAddress: string,
  networkId: string
): Promise<NFTCollection | null> => {
  try {
    const web3 = await getWeb3Instance(networkId);
    const contract = new web3.eth.Contract(ERC721_ABI as any, contractAddress);
    
    const name = (await contract.methods.name().call() as string) || '';
    const symbol = (await contract.methods.symbol().call() as string) || '';
    
    return {
      name,
      symbol,
      contractAddress,
      network: networkId.toUpperCase()
    } as NFTCollection;
  } catch (error) {
    console.error('获取NFT集合信息失败:', error);
    return null;
  }
};

