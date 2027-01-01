import { ethers } from 'ethers';
import { findNetwork } from './customNetworks';
import { getWeb3Instance } from './walletService';
import { importSolanaWalletFromPrivateKey } from './solanaWalletService';
import { createWorkingSolanaConnection } from './solanaRpc';
import type { NFT } from '../types/nft';
import { parseNftDataJson } from '../utils/nftImage';

const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const TRANSFER_SINGLE = '0xc3d58168c5ae7397731d063d5bbf3d657854427343f4c083240f7aacaa2d0f62';
const LOG_SPAN = 1000;
const LOG_BATCH = 8;

const BLOCKSCOUT_HOSTS: Record<string, string> = {
  ETHEREUM: 'https://eth.blockscout.com',
  POLYGON: 'https://polygon.blockscout.com',
  OPTIMISM: 'https://optimism.blockscout.com',
  ARBITRUM: 'https://arbitrum.blockscout.com',
  BASE: 'https://base.blockscout.com',
  BSC: 'https://bsc.blockscout.com',
  ETHEREUM_SEPOLIA: 'https://eth-sepolia.blockscout.com'
};

const ROUTESCAN: Record<string, { network: 'mainnet' | 'testnet'; chainId: number }> = {
  ETHEREUM: { network: 'mainnet', chainId: 1 },
  OPTIMISM: { network: 'mainnet', chainId: 10 },
  POLYGON: { network: 'mainnet', chainId: 137 },
  ARBITRUM: { network: 'mainnet', chainId: 42161 },
  BSC: { network: 'mainnet', chainId: 56 },
  AVALANCHE: { network: 'mainnet', chainId: 43114 },
  BASE: { network: 'mainnet', chainId: 8453 },
  ETHEREUM_SEPOLIA: { network: 'testnet', chainId: 11155111 },
  OPTIMISM_SEPOLIA: { network: 'testnet', chainId: 11155420 },
  POLYGON_AMOY: { network: 'testnet', chainId: 80002 },
  ARBITRUM_SEPOLIA: { network: 'testnet', chainId: 421614 },
  BSC_TESTNET: { network: 'testnet', chainId: 97 },
  AVALANCHE_FUJI: { network: 'testnet', chainId: 43113 }
};

const ERC721_META_ABI = [
  'function ownerOf(uint256) view returns (address)',
  'function tokenURI(uint256) view returns (string)',
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function nextId() view returns (uint256)'
];

const KNOWN_NFT_CONTRACTS: Record<string, string> = {
  AEGIS: '0x38e70Da77f240494668e94bD901b5746c27A393b'
};
const ERC1155_META_ABI = [
  'function balanceOf(address,uint256) view returns (uint256)',
  'function uri(uint256) view returns (string)'
];

export interface NftWallet {
  address: string;
  privateKey: string;
}

const readText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export const ipfsUrl = (url: string): string => {
  if (!url) return '';
  if (url.startsWith('ipfs://')) return `https://ipfs.io/ipfs/${url.replace('ipfs://', '')}`;
  return url;
};

export async function fetchNftMetadata(tokenURI: string): Promise<any> {
  try {
    if (!tokenURI) return null;
    if (tokenURI.startsWith('data:application/json')) {
      return parseNftDataJson(tokenURI);
    }
    const response = await fetch(ipfsUrl(tokenURI), { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function resolveNftAddress(wallet: NftWallet, networkId: string): Promise<string> {
  const network = networkId.toUpperCase();
  if (network.startsWith('SOLANA')) {
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet.address)) return wallet.address;
    try {
      return importSolanaWalletFromPrivateKey(wallet.privateKey).publicKey;
    } catch {
      return '';
    }
  }
  if (network.startsWith('BITCOIN')) {
    if (/^(bc1|tb1|[13mn2])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(wallet.address)) return wallet.address;
    try {
      const bitcoin = await import('bitcoinjs-lib');
      const key = wallet.privateKey.startsWith('0x') ? wallet.privateKey : `0x${wallet.privateKey}`;
      const compressed = ethers.SigningKey.computePublicKey(key, true);
      const payment = bitcoin.payments.p2wpkh({
        pubkey: Buffer.from(compressed.slice(2), 'hex'),
        network: network === 'BITCOIN_TESTNET' ? bitcoin.networks.testnet : bitcoin.networks.bitcoin
      });
      return payment.address || '';
    } catch {
      return '';
    }
  }
  return wallet.address;
}

function providerFor(networkId: string): ethers.JsonRpcProvider {
  const network = findNetwork(networkId);
  const rpc = network?.rpcUrl?.trim();
  if (!rpc) throw new Error('当前网络没有可用的节点');
  return new ethers.JsonRpcProvider(rpc, network?.chainId || undefined, { staticNetwork: true });
}

async function enrichEvmNft(networkId: string, owner: string, contractAddress: string, tokenId: string, standard: 'ERC721' | 'ERC1155', quantity = '1', collectionName = '', collectionSymbol = ''): Promise<NFT | null> {
  const provider = providerFor(networkId);
  let name = collectionName;
  let symbol = collectionSymbol;
  let tokenURI = '';
  try {
    if (standard === 'ERC1155') {
      const contract = new ethers.Contract(contractAddress, ERC1155_META_ABI, provider);
      const balance: bigint = await contract.balanceOf(owner, tokenId);
      if (balance === 0n) return null;
      quantity = balance.toString();
      tokenURI = String(await contract.uri(tokenId)).replace('{id}', BigInt(tokenId).toString(16).padStart(64, '0'));
    } else {
      const contract = new ethers.Contract(contractAddress, ERC721_META_ABI, provider);
      const current: string = await contract.ownerOf(tokenId);
      if (current.toLowerCase() !== owner.toLowerCase()) return null;
      try { name = name || await contract.name(); } catch { /* optional */ }
      try { symbol = symbol || await contract.symbol(); } catch { /* optional */ }
      tokenURI = await contract.tokenURI(tokenId);
    }
  } catch {
    return null;
  }
  const metadata = await fetchNftMetadata(tokenURI) || {};
  const image = ipfsUrl(readText(metadata.image || metadata.image_url));
  return {
    tokenId,
    contractAddress,
    name: readText(metadata.name) || `${symbol || name || 'NFT'} #${tokenId}`,
    description: readText(metadata.description),
    image,
    imageUrl: image,
    animationUrl: ipfsUrl(readText(metadata.animation_url)),
    attributes: Array.isArray(metadata.attributes) ? metadata.attributes : [],
    collection: { name: name || 'Unknown Collection', symbol, contractAddress },
    network: networkId.toUpperCase(),
    standard,
    owner,
    quantity,
    metadata
  };
}

async function fetchBlockscout(host: string, address: string, networkId: string): Promise<NFT[]> {
  const items: any[] = [];
  for (const type of ['ERC-721', 'ERC-1155']) {
    let next: Record<string, string> | null = null;
    for (let page = 0; page < 4; page += 1) {
      const params = new URLSearchParams({ type });
      if (next) Object.entries(next).forEach(([key, value]) => params.set(key, String(value)));
      const response = await fetch(`${host}/api/v2/addresses/${address}/nft?${params.toString()}`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) break;
      const data = await response.json();
      if (Array.isArray(data?.items)) items.push(...data.items);
      next = data?.next_page_params || null;
      if (!next) break;
    }
  }
  const seen = new Set<string>();
  return items.flatMap((item) => {
    const token = item?.token || {};
    const contractAddress = readText(token.address || item?.token_contract_address_hash);
    const tokenId = readText(item?.id || item?.token_id);
    if (!contractAddress || !tokenId) return [];
    const key = `${contractAddress.toLowerCase()}:${tokenId}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const metadata = item?.metadata && typeof item.metadata === 'object' ? item.metadata : {};
    const image = ipfsUrl(readText(metadata.image || metadata.image_url || item?.image_url));
    const tokenType = readText(item?.token_type || token.type).toUpperCase();
    return [{
      tokenId,
      contractAddress,
      name: readText(metadata.name) || `${readText(token.name) || 'NFT'} #${tokenId}`,
      description: readText(metadata.description),
      image,
      imageUrl: image,
      animationUrl: ipfsUrl(readText(metadata.animation_url || item?.animation_url)),
      attributes: Array.isArray(metadata.attributes) ? metadata.attributes : [],
      collection: { name: readText(token.name) || 'Unknown Collection', symbol: readText(token.symbol), contractAddress },
      network: networkId,
      standard: tokenType.includes('1155') ? 'ERC1155' as const : 'ERC721' as const,
      owner: address,
      quantity: readText(item?.value || item?.amount) || '1',
      metadata
    }];
  });
}

async function fetchRoutescan(networkId: string, address: string): Promise<NFT[]> {
  const route = ROUTESCAN[networkId];
  if (!route) return [];
  const found: NFT[] = [];
  for (const kind of ['erc721', 'erc1155'] as const) {
    let url = `https://api.routescan.io/v2/network/${route.network}/evm/${route.chainId}/address/${address}/${kind}-holdings`;
    for (let page = 0; page < 3 && url; page += 1) {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) break;
      const data = await response.json();
      for (const item of data.items || []) {
        const nft = await enrichEvmNft(
          networkId,
          address,
          item.tokenAddress,
          String(item.tokenId),
          kind === 'erc1155' ? 'ERC1155' : 'ERC721',
          String(item.balance || '1'),
          item.collectionName || '',
          item.collectionSymbol || ''
        );
        if (nft) found.push(nft);
      }
      url = data.link?.next || '';
    }
  }
  return found;
}

function scanCacheKey(networkId: string, address: string): string {
  return `aegis.nftScan.${networkId}.${address.toLowerCase()}`;
}

async function scanTransferLogs(networkId: string, address: string): Promise<NFT[]> {
  const web3 = await getWeb3Instance(networkId);
  const latest = Number(await web3.eth.getBlockNumber());
  let scannedTo = -1;
  let earliest = latest + 1;
  let cached: NFT[] = [];
  try {
    const saved = JSON.parse(localStorage.getItem(scanCacheKey(networkId, address)) || 'null');
    if (saved && Number.isFinite(saved.block)) {
      scannedTo = Number(saved.block);
      earliest = Number.isFinite(saved.earliest) ? Number(saved.earliest) : 0;
      cached = Array.isArray(saved.nfts) ? saved.nfts : [];
    }
  } catch {
    cached = [];
  }

  const ownerTopic = `0x${address.toLowerCase().replace(/^0x/, '').padStart(64, '0')}`;
  const hits = new Map<string, { contractAddress: string; tokenId: string; standard: 'ERC721' | 'ERC1155' }>();
  for (const nft of cached) {
    hits.set(`${nft.contractAddress.toLowerCase()}:${nft.tokenId}`, {
      contractAddress: nft.contractAddress,
      tokenId: nft.tokenId,
      standard: nft.standard === 'ERC1155' ? 'ERC1155' : 'ERC721'
    });
  }

  const windows: Array<{ from: number; to: number }> = [];
  const forwardFrom = scannedTo >= 0 ? Math.max(0, scannedTo - 2) : Math.max(0, latest - LOG_SPAN * 40);
  for (let start = forwardFrom; start <= latest; start += LOG_SPAN) {
    windows.push({ from: start, to: Math.min(latest, start + LOG_SPAN - 1) });
  }
  let backTo = Math.min(earliest, forwardFrom) - 1;
  for (let step = 0; step < 40 && backTo >= 0; step += 1) {
    const from = Math.max(0, backTo - LOG_SPAN + 1);
    windows.push({ from, to: backTo });
    backTo = from - 1;
  }
  const nextEarliest = Math.max(0, backTo + 1);

  for (let index = 0; index < windows.length; index += LOG_BATCH) {
    const batch = windows.slice(index, index + LOG_BATCH);
    const results = await Promise.all(batch.map(async (window) => {
      const [erc721, erc1155] = await Promise.all([
        web3.eth.getPastLogs({
          fromBlock: window.from,
          toBlock: window.to,
          topics: [TRANSFER, null, ownerTopic]
        }).catch(() => []),
        web3.eth.getPastLogs({
          fromBlock: window.from,
          toBlock: window.to,
          topics: [TRANSFER_SINGLE, null, null, ownerTopic]
        }).catch(() => [])
      ]);
      return { erc721, erc1155 };
    }));
    for (const result of results) {
      for (const log of result.erc721) {
        if (!log.topics || log.topics.length < 4 || !log.address) continue;
        const tokenId = BigInt(log.topics[3]).toString();
        hits.set(`${log.address.toLowerCase()}:${tokenId}`, { contractAddress: log.address, tokenId, standard: 'ERC721' });
      }
      for (const log of result.erc1155) {
        if (!log.address || !log.data) continue;
        const tokenId = BigInt(log.data.slice(0, 66)).toString();
        hits.set(`${log.address.toLowerCase()}:${tokenId}`, { contractAddress: log.address, tokenId, standard: 'ERC1155' });
      }
    }
  }

  const nfts: NFT[] = [];
  for (const hit of hits.values()) {
    const nft = await enrichEvmNft(networkId, address, hit.contractAddress, hit.tokenId, hit.standard);
    if (nft) nfts.push(nft);
    if (nfts.length >= 80) break;
  }
  localStorage.setItem(scanCacheKey(networkId, address), JSON.stringify({ block: latest, earliest: nextEarliest, nfts }));
  return nfts;
}

async function discoverKnownContractNfts(networkId: string, address: string): Promise<NFT[]> {
  const contractAddress = KNOWN_NFT_CONTRACTS[networkId];
  if (!contractAddress) return [];
  try {
    const provider = providerFor(networkId);
    const contract = new ethers.Contract(contractAddress, ERC721_META_ABI, provider);
    const nextId = Number(await contract.nextId());
    if (!Number.isFinite(nextId) || nextId <= 1) return [];
    const nfts: NFT[] = [];
    const lastId = Math.min(nextId - 1, 200);
    for (let tokenId = 1; tokenId <= lastId; tokenId += 1) {
      try {
        const owner = String(await contract.ownerOf(tokenId));
        if (owner.toLowerCase() !== address.toLowerCase()) continue;
        const nft = await enrichEvmNft(networkId, address, contractAddress, String(tokenId), 'ERC721');
        if (nft) nfts.push(nft);
      } catch {
        // Skip burned or unreadable token ids.
      }
    }
    return nfts;
  } catch (error) {
    console.error(`读取${networkId}已知NFT合约失败:`, error);
    return [];
  }
}

export async function discoverEvmNfts(networkId: string, address: string): Promise<NFT[]> {
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) return [];
  if (networkId === 'AEGIS' || networkId === 'AEGIS_MAINNET') {
    return discoverKnownContractNfts(networkId, address);
  }
  const host = BLOCKSCOUT_HOSTS[networkId];
  if (host) {
    try {
      const listed = await fetchBlockscout(host, address, networkId);
      if (listed.length > 0) return listed;
    } catch {
      // Fall through to the other indexes.
    }
  }
  try {
    const routed = await fetchRoutescan(networkId, address);
    if (routed.length > 0) return routed;
  } catch {
    // Fall through to the chain scan.
  }
  try {
    return await scanTransferLogs(networkId, address);
  } catch (error) {
    console.error(`扫描${networkId} NFT失败:`, error);
    return [];
  }
}

export async function discoverBitcoinNfts(address: string, networkId: string): Promise<NFT[]> {
  if (!address || networkId !== 'BITCOIN') return [];
  try {
    const response = await fetch(`https://turbo.ordinalswallet.com/wallet/${address}/inscriptions`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return [];
    const items = await response.json();
    if (!Array.isArray(items)) return [];
    return items.slice(0, 80).map((item: any) => {
      const id = readText(item.id);
      const image = `https://turbo.ordinalswallet.com/inscription/preview/${id}`;
      return {
        tokenId: id,
        contractAddress: id,
        name: readText(item.meta?.name) || `Ordinal #${item.num ?? id.slice(0, 8)}`,
        description: readText(item.collection?.name),
        image,
        imageUrl: image,
        attributes: Array.isArray(item.meta?.attributes) ? item.meta.attributes : [],
        collection: { name: readText(item.collection?.name) || 'Ordinals', contractAddress: id },
        network: 'BITCOIN',
        standard: 'ORDINAL' as const,
        owner: address,
        quantity: '1',
        metadata: item
      };
    });
  } catch (error) {
    console.error('获取 Bitcoin Ordinals 失败:', error);
    return [];
  }
}

export async function solanaConnectionFor(networkId: string) {
  if (networkId === 'SOLANA_DEVNET') {
    return createWorkingSolanaConnection('confirmed', 'https://api.devnet.solana.com');
  }
  return createWorkingSolanaConnection('confirmed');
}
