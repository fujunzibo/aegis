import { getWeb3Instance } from './walletService';
import { findNetwork } from './customNetworks';
import { SERVER_CONFIG } from '../config/server';
import { NFT_MARKET_ABI, NFT_MARKET_BYTECODE } from './nftMarketArtifact';
import { getListedNft, setNftApproval } from './nftService';
import { payWeb3ServiceFee } from './aegisServiceFee';
import type { NFT } from '../types/nft';

export interface MarketListing {
  id: string;
  seller: string;
  nft: string;
  tokenId: string;
  amount: string;
  priceWei: string;
  price: string;
  erc1155: boolean;
  active: boolean;
  name?: string;
  image?: string;
  imageUrl?: string;
  collection?: string;
  network?: string;
}

const localKey = (chainId: number) => `aegis.nftMarket.${chainId}`;

const OFFICIAL_NFT_MARKETS: Record<number, string> = {
  2000251: '0x07598dD524E116d5018aF655D0fD0E0f07A751ed',
  200025: '0x4A7e4e1Bec71E8D85625E362c4d05F5b43119b90'
};

function chainIdOf(networkId: string): number {
  const chainId = findNetwork(networkId)?.chainId;
  if (!chainId) throw new Error('当前网络不能使用 NFT 市场');
  return chainId;
}

async function accountFor(networkId: string, privateKey: string) {
  const web3 = await getWeb3Instance(networkId);
  const formatted = privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
  const account = web3.eth.accounts.privateKeyToAccount(formatted);
  web3.eth.accounts.wallet.add(account);
  return { web3, account };
}

export async function loadMarketAddress(networkId: string): Promise<string> {
  const chainId = chainIdOf(networkId);
  const official = OFFICIAL_NFT_MARKETS[chainId];
  if (official) {
    localStorage.setItem(localKey(chainId), official);
    return official;
  }
  const local = localStorage.getItem(localKey(chainId)) || '';
  try {
    const response = await fetch(`${SERVER_CONFIG.getApiBaseUrl()}/api/nft-market/${chainId}`);
    if (response.ok) {
      const data = await response.json();
      if (typeof data?.address === 'string' && /^0x[a-fA-F0-9]{40}$/.test(data.address)) {
        localStorage.setItem(localKey(chainId), data.address);
        return data.address;
      }
    }
  } catch {
    // The local copy is enough when the API is offline.
  }
  return /^0x[a-fA-F0-9]{40}$/.test(local) ? local : '';
}

async function saveMarketAddress(networkId: string, address: string): Promise<void> {
  const chainId = chainIdOf(networkId);
  localStorage.setItem(localKey(chainId), address);
  try {
    await fetch(`${SERVER_CONFIG.getApiBaseUrl()}/api/nft-market/${chainId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address })
    });
  } catch {
    // Listing still works on this device.
  }
}

export async function deployMarket(networkId: string, privateKey: string): Promise<string> {
  const existing = await loadMarketAddress(networkId);
  if (existing) return existing;
  const { web3, account } = await accountFor(networkId, privateKey);
  const contract = new web3.eth.Contract(NFT_MARKET_ABI as any);
  let deployReceipt: { gasUsed?: unknown; effectiveGasPrice?: unknown; gasPrice?: unknown } | undefined;
  const deployed = await contract.deploy({ data: NFT_MARKET_BYTECODE }).send({ from: account.address, gas: '3500000' })
    .once('receipt', (receipt: { gasUsed?: unknown; effectiveGasPrice?: unknown; gasPrice?: unknown }) => {
      deployReceipt = receipt;
    });
  await payWeb3ServiceFee(networkId, web3, account.address, deployReceipt);
  const address = deployed.options.address;
  if (!address) throw new Error('市场合约部署失败');
  await saveMarketAddress(networkId, address);
  return address;
}

export async function listMarket(networkId: string): Promise<MarketListing[]> {
  const address = await loadMarketAddress(networkId);
  if (!address) return [];
  const web3 = await getWeb3Instance(networkId);
  const contract = new web3.eth.Contract(NFT_MARKET_ABI as any, address);
  const nextId = Number(await contract.methods.nextId().call());
  const listings: MarketListing[] = [];
  const ids = Array.from({ length: Math.max(0, nextId - 1) }, (_, index) => index + 1);
  for (let offset = 0; offset < ids.length; offset += 20) {
    const batch = ids.slice(offset, offset + 20);
    const rows = await Promise.all(batch.map(async (id) => {
      const row = await contract.methods.listings(id).call() as any;
      return { id, row };
    }));
    for (const { id, row } of rows) {
      if (!row.active) continue;
      listings.push({
        id: String(id),
        seller: row.seller,
        nft: row.nft,
        tokenId: String(row.tokenId),
        amount: String(row.amount),
        priceWei: String(row.price),
        price: web3.utils.fromWei(String(row.price), 'ether'),
        erc1155: Boolean(row.erc1155),
        active: true,
        network: networkId
      });
    }
  }

  const detailed = await Promise.all(listings.map(async (listing) => {
    const nft = await getListedNft(listing.nft, listing.tokenId, networkId, listing.erc1155);
    return {
      ...listing,
      name: nft.name,
      image: nft.image,
      imageUrl: nft.imageUrl,
      collection: nft.collection?.name
    };
  }));
  return detailed.reverse();
}

async function marketForListing(networkId: string, privateKey: string): Promise<string> {
  const existing = await loadMarketAddress(networkId);
  if (existing) return existing;
  if (networkId === 'AEGIS' || networkId === 'AEGIS_MAINNET') {
    throw new Error('这条网络还没有市场合约');
  }
  return deployMarket(networkId, privateKey);
}

export async function listNftForSale(nft: NFT, priceEth: string, privateKey: string): Promise<string> {
  if (!nft.contractAddress.startsWith('0x')) throw new Error('这个 NFT 不能挂到当前市场');
  const price = Number(priceEth);
  if (!Number.isFinite(price) || price <= 0) throw new Error('请填写大于 0 的价格');
  const market = await marketForListing(nft.network, privateKey);
  await setNftApproval(nft, privateKey, market, true);
  const { web3, account } = await accountFor(nft.network, privateKey);
  const contract = new web3.eth.Contract(NFT_MARKET_ABI as any, market);
  const priceWei = web3.utils.toWei(priceEth, 'ether');
  const method = nft.standard === 'ERC1155'
    ? contract.methods.listErc1155(nft.contractAddress, nft.tokenId, nft.quantity || '1', priceWei)
    : contract.methods.listErc721(nft.contractAddress, nft.tokenId, priceWei);
  const gas = await method.estimateGas({ from: account.address });
  const receipt = await method.send({ from: account.address, gas: Math.ceil(Number(gas) * 1.2).toString() });
  await payWeb3ServiceFee(nft.network, web3, account.address, receipt);
  return receipt.transactionHash;
}

export async function buyListing(networkId: string, listing: MarketListing, privateKey: string): Promise<string> {
  const market = await loadMarketAddress(networkId);
  if (!market) throw new Error('这条网络还没有市场合约');
  const { web3, account } = await accountFor(networkId, privateKey);
  const contract = new web3.eth.Contract(NFT_MARKET_ABI as any, market);
  const method = contract.methods.buy(listing.id);
  const gas = await method.estimateGas({ from: account.address, value: listing.priceWei });
  const receipt = await method.send({
    from: account.address,
    value: listing.priceWei,
    gas: Math.ceil(Number(gas) * 1.2).toString()
  });
  await payWeb3ServiceFee(networkId, web3, account.address, receipt);
  return receipt.transactionHash;
}

export async function cancelListing(networkId: string, listingId: string, privateKey: string): Promise<string> {
  const market = await loadMarketAddress(networkId);
  if (!market) throw new Error('这条网络还没有市场合约');
  const { web3, account } = await accountFor(networkId, privateKey);
  const contract = new web3.eth.Contract(NFT_MARKET_ABI as any, market);
  const method = contract.methods.cancel(listingId);
  const gas = await method.estimateGas({ from: account.address });
  const receipt = await method.send({ from: account.address, gas: Math.ceil(Number(gas) * 1.2).toString() });
  await payWeb3ServiceFee(networkId, web3, account.address, receipt);
  return receipt.transactionHash;
}
