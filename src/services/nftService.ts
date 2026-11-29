import Web3 from 'web3';
import { PublicKey } from '@solana/web3.js';
import { getWeb3Instance } from './walletService';
import { createWorkingSolanaConnection } from './solanaRpc';
import { NETWORKS } from '../utils/constants';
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
    if (tokenURI.startsWith('data:application/json')) {
      const payload = tokenURI.slice(tokenURI.indexOf(',') + 1);
      const json = tokenURI.includes(';base64') ? atob(payload) : decodeURIComponent(payload);
      return JSON.parse(json);
    }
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

const BLOCKSCOUT_HOSTS: Record<string, string> = {
  ETHEREUM: 'https://eth.blockscout.com',
  POLYGON: 'https://polygon.blockscout.com',
  OPTIMISM: 'https://optimism.blockscout.com',
  ARBITRUM: 'https://arbitrum.blockscout.com',
  BASE: 'https://base.blockscout.com',
  BSC: 'https://bsc.blockscout.com'
};

const readText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const mapBlockscoutNft = (item: any, networkId: string, owner: string): NFT | null => {
  const token = item?.token || {};
  const contractAddress = readText(token.address || item?.token_contract_address_hash);
  const tokenId = readText(item?.id || item?.token_id);
  if (!contractAddress || !tokenId) return null;
  const metadata = item?.metadata && typeof item.metadata === 'object' ? item.metadata : {};
  const image = getIPFSUrl(readText(metadata.image || metadata.image_url || item?.image_url));
  const tokenType = readText(item?.token_type || token.type).toUpperCase();
  const standard = tokenType.includes('1155') ? 'ERC1155' : 'ERC721';
  return {
    tokenId,
    contractAddress,
    name: readText(metadata.name) || `${readText(token.name) || 'NFT'} #${tokenId}`,
    description: readText(metadata.description),
    image,
    imageUrl: image,
    animationUrl: getIPFSUrl(readText(metadata.animation_url || item?.animation_url)),
    attributes: Array.isArray(metadata.attributes) ? metadata.attributes : [],
    collection: {
      name: readText(token.name) || 'Unknown Collection',
      symbol: readText(token.symbol),
      contractAddress
    },
    network: networkId.toUpperCase(),
    standard,
    owner,
    quantity: readText(item?.value || item?.amount) || '1',
    metadata
  };
};

const fetchBlockscoutType = async (host: string, address: string, type: string): Promise<any[]> => {
  const items: any[] = [];
  let next: Record<string, string> | null = null;
  for (let page = 0; page < 2; page += 1) {
    const params = new URLSearchParams({ type });
    if (next) {
      Object.entries(next).forEach(([key, value]) => {
        if (value !== undefined && value !== null) params.set(key, String(value));
      });
    }
    const response = await fetch(`${host}/api/v2/addresses/${address}/nft?${params.toString()}`);
    if (!response.ok) break;
    const data = await response.json();
    if (Array.isArray(data?.items)) items.push(...data.items);
    next = data?.next_page_params || null;
    if (!next) break;
  }
  return items;
};

// 获取 EVM 地址持有的 NFT。使用各链公开索引，不需要单独的 API 密钥。
export const getEVMNFTs = async (
  address: string,
  networkId: string
): Promise<NFT[]> => {
  const networkKey = networkId.toUpperCase();
  const host = BLOCKSCOUT_HOSTS[networkKey];
  if (!host || !address?.startsWith('0x')) return [];
  try {
    const [erc721, erc1155] = await Promise.all([
      fetchBlockscoutType(host, address, 'ERC-721'),
      fetchBlockscoutType(host, address, 'ERC-1155')
    ]);
    const seen = new Set<string>();
    return [...erc721, ...erc1155].flatMap((item) => {
      const nft = mapBlockscoutNft(item, networkKey, address);
      if (!nft) return [];
      const key = `${nft.contractAddress.toLowerCase()}:${nft.tokenId}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [nft];
    });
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
    const metadata = await fetchNFTMetadata(tokenURI) || {};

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

export const getNFTsFromAlchemy = async (
  address: string,
  networkId: string
): Promise<NFT[]> => getEVMNFTs(address, networkId);

const SOLANA_TOKEN_PROGRAMS = [
  new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
  new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')
];
const SOLANA_METADATA_PROGRAM = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');

const readBorshString = (data: Uint8Array, offset: number): { text: string; next: number } => {
  if (offset + 4 > data.length) return { text: '', next: offset };
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const length = view.getUint32(offset, true);
  const start = offset + 4;
  const end = Math.min(start + length, data.length);
  const text = new TextDecoder().decode(data.subarray(start, end)).replace(/\0/g, '').trim();
  return { text, next: start + length };
};

const readSolanaChainMetadata = async (connection: Awaited<ReturnType<typeof createWorkingSolanaConnection>>, mint: PublicKey) => {
  const [pda] = PublicKey.findProgramAddressSync(
    [new TextEncoder().encode('metadata'), SOLANA_METADATA_PROGRAM.toBytes(), mint.toBytes()],
    SOLANA_METADATA_PROGRAM
  );
  const info = await connection.getAccountInfo(pda);
  if (!info?.data) return null;
  const data = info.data instanceof Uint8Array ? info.data : new Uint8Array(info.data);
  let cursor = 1 + 32 + 32;
  const name = readBorshString(data, cursor);
  const symbol = readBorshString(data, name.next);
  const uri = readBorshString(data, symbol.next);
  return { name: name.text, symbol: symbol.text, uri: uri.text };
};

export const getSolanaNFTs = async (address: string): Promise<NFT[]> => {
  let owner: PublicKey;
  try {
    owner = new PublicKey(address);
  } catch {
    return [];
  }
  try {
    const connection = await createWorkingSolanaConnection('confirmed');
    const accounts = (await Promise.all(SOLANA_TOKEN_PROGRAMS.map((programId) => (
      connection.getParsedTokenAccountsByOwner(owner, { programId }).catch(() => ({ value: [] }))
    )))).flatMap((result) => result.value);
    const mints = accounts.flatMap((account) => {
      const info = account.account.data?.parsed?.info;
      const amount = info?.tokenAmount;
      if (!info?.mint || amount?.decimals !== 0 || Number(amount?.uiAmount) !== 1) return [];
      return [new PublicKey(info.mint)];
    }).slice(0, 24);

    const nfts: NFT[] = [];
    for (const mint of mints) {
      try {
        const chain = await readSolanaChainMetadata(connection, mint);
        const metadata = chain?.uri ? await fetchNFTMetadata(chain.uri) : null;
        const image = getIPFSUrl(metadata?.image || metadata?.image_url || '');
        nfts.push({
          tokenId: mint.toBase58(),
          contractAddress: mint.toBase58(),
          name: metadata?.name || chain?.name || mint.toBase58().slice(0, 8),
          description: metadata?.description || '',
          image,
          imageUrl: image,
          animationUrl: getIPFSUrl(metadata?.animation_url || ''),
          attributes: Array.isArray(metadata?.attributes) ? metadata.attributes : [],
          collection: {
            name: chain?.symbol || metadata?.symbol || 'Solana NFT',
            symbol: chain?.symbol,
            contractAddress: mint.toBase58()
          },
          network: 'SOLANA',
          standard: 'SPL',
          owner: address,
          quantity: '1',
          metadata
        });
      } catch (error) {
        console.warn('读取 Solana NFT 失败:', mint.toBase58(), error);
      }
    }
    return nfts;
  } catch (error) {
    console.error('获取Solana NFT失败:', error);
    return [];
  }
};

const isSuiAddress = (address: string) => /^0x[a-fA-F0-9]{64}$/.test(address);

export const getSuiNFTs = async (address: string): Promise<NFT[]> => {
  if (!isSuiAddress(address)) return [];
  const rpcUrl = NETWORKS.SUI?.rpcUrl || 'https://fullnode.mainnet.sui.io:443';
  const nfts: NFT[] = [];
  let cursor: string | null = null;
  try {
    for (let page = 0; page < 3 && nfts.length < 60; page += 1) {
      const response = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'suix_getOwnedObjects',
          params: [address, { options: { showType: true, showDisplay: true, showContent: true } }, cursor, 50]
        })
      });
      const payload = await response.json();
      if (payload.error) throw new Error(payload.error.message || 'Sui RPC 错误');
      const result = payload.result || {};
      for (const item of result.data || []) {
        const object = item?.data;
        const type = String(object?.type || '');
        if (!object?.objectId || type.includes('::coin::Coin')) continue;
        const display = object.display?.data || {};
        const fields = object.content?.fields || {};
        const image = getIPFSUrl(String(display.image_url || display.url || fields.image_url || fields.url || ''));
        const name = String(display.name || fields.name || '').trim();
        if (!name && !image) continue;
        const collectionName = type.split('::').pop() || 'Sui NFT';
        nfts.push({
          tokenId: object.objectId,
          contractAddress: type || object.objectId,
          name: name || collectionName,
          description: String(display.description || fields.description || ''),
          image,
          imageUrl: image,
          attributes: [],
          collection: { name: collectionName, contractAddress: type || object.objectId },
          network: 'SUI',
          standard: 'SUI',
          owner: address,
          quantity: '1'
        });
      }
      if (!result.hasNextPage) break;
      cursor = result.nextCursor || null;
    }
    return nfts;
  } catch (error) {
    console.error('获取 Sui NFT 失败:', error);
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
      
      const networkKey = networkId.toUpperCase();
      if (networkKey === 'SOLANA') {
        nfts = await getSolanaNFTs(address);
      } else if (networkKey === 'SUI') {
        nfts = await getSuiNFTs(address);
      } else {
        nfts = await getNFTsFromAlchemy(address, networkId);
      }
      
      allNFTs.push(...nfts);
    } catch (error) {
      console.error(`获取${networkId}网络NFT失败:`, error);
    }
  }
  
  return allNFTs;
};

const TRANSFER_ABI = [
  {
    name: 'safeTransferFrom',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'from', type: 'address' },
      { name: 'to', type: 'address' },
      { name: 'tokenId', type: 'uint256' }
    ],
    outputs: []
  },
  {
    name: 'safeTransferFrom',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'from', type: 'address' },
      { name: 'to', type: 'address' },
      { name: 'id', type: 'uint256' },
      { name: 'amount', type: 'uint256' },
      { name: 'data', type: 'bytes' }
    ],
    outputs: []
  }
];

export const transferNFT = async (nft: NFT, toAddress: string, privateKey: string): Promise<string> => {
  if (!toAddress || !/^0x[a-fA-F0-9]{40}$/.test(toAddress)) {
    throw new Error('请填写有效的收款地址');
  }
  if (nft.standard === 'SPL' || nft.standard === 'SUI' || !nft.contractAddress.startsWith('0x')) {
    throw new Error('当前只支持转出以太坊及兼容网络上的 NFT');
  }
  const formattedKey = privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
  const web3 = await getWeb3Instance(nft.network);
  const account = web3.eth.accounts.privateKeyToAccount(formattedKey);
  web3.eth.accounts.wallet.add(account);
  const abi = nft.standard === 'ERC1155' ? [TRANSFER_ABI[1]] : [TRANSFER_ABI[0]];
  const contract = new web3.eth.Contract(abi as any, nft.contractAddress);
  const method = nft.standard === 'ERC1155'
    ? contract.methods.safeTransferFrom(account.address, toAddress, nft.tokenId, nft.quantity || '1', '0x')
    : contract.methods.safeTransferFrom(account.address, toAddress, nft.tokenId);
  const gas = await method.estimateGas({ from: account.address });
  const receipt = await method.send({
    from: account.address,
    gas: Math.ceil(Number(gas) * 1.2).toString()
  });
  return receipt.transactionHash;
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

