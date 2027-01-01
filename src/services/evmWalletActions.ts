import { JsonRpcProvider, Wallet } from 'ethers';
import { payEthersServiceFee } from './aegisServiceFee';
import { NETWORKS } from '../utils/constants';
import { WalletInfo } from '../types/auth';

export function isEthereumAddress(address?: string | null): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(address || '');
}

export function listEthereumWallets(wallets: WalletInfo[]): WalletInfo[] {
  return wallets.filter((wallet) => isEthereumAddress(wallet.address) && Boolean(wallet.privateKey));
}

export function evmChainIds(): number[] {
  const ids = new Set<number>();
  for (const network of Object.values(NETWORKS) as Array<{ chainId?: number }>) {
    const chainId = Number(network.chainId);
    if (Number.isFinite(chainId) && chainId > 0 && chainId !== 101) ids.add(chainId);
  }
  return [...ids];
}

export function parseChainId(value?: string | number | null): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value !== 'string' || !value) return NaN;
  if (value.startsWith('eip155:')) return parseChainId(value.slice('eip155:'.length));
  return value.startsWith('0x') || value.startsWith('0X')
    ? parseInt(value, 16)
    : parseInt(value, 10);
}

export function toHexChainId(chainId: number): string {
  return '0x' + chainId.toString(16);
}

export function rpcForChainId(chainIdValue?: string | number | null) {
  const parsed = parseChainId(chainIdValue);
  const networks = Object.values(NETWORKS) as Array<{ chainId: number; rpcUrl: string }>;
  const match = Number.isFinite(parsed)
    ? networks.find((item) => item.chainId === parsed && Boolean(item.rpcUrl))
    : undefined;
  if (match && match.chainId > 0 && match.chainId !== 101) {
    return { rpcUrl: match.rpcUrl, chainId: match.chainId };
  }
  return { rpcUrl: NETWORKS.ETHEREUM.rpcUrl, chainId: NETWORKS.ETHEREUM.chainId };
}

export function findEthereumWallet(wallets: WalletInfo[], address?: string | null): WalletInfo | null {
  const requested = address?.toLowerCase();
  if (requested) {
    return wallets.find((item) => item.address?.toLowerCase() === requested && isEthereumAddress(item.address)) || null;
  }
  return listEthereumWallets(wallets)[0] || null;
}

function hexToBytes(messageHex: string): Uint8Array {
  const hex = messageHex.startsWith('0x') ? messageHex.slice(2) : messageHex;
  if (!/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2 !== 0) {
    throw new Error('无效的签名内容');
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

export async function signPersonalMessage(privateKey: string, messageHex: string): Promise<string> {
  const bytes = hexToBytes(messageHex);
  return new Wallet(privateKey).signMessage(bytes);
}

export async function signTypedData(
  privateKey: string,
  typedData: {
    domain?: Record<string, unknown>;
    types?: Record<string, Array<{ name: string; type: string }>>;
    message?: Record<string, unknown>;
  }
): Promise<string> {
  if (!typedData?.domain || !typedData.types || !typedData.message) {
    throw new Error('无效的 TypedData 签名请求');
  }
  const { EIP712Domain: _ignored, ...types } = typedData.types;
  return new Wallet(privateKey).signTypedData(
    typedData.domain as Parameters<Wallet['signTypedData']>[0],
    types,
    typedData.message
  );
}

export async function sendEthTransaction(
  privateKey: string,
  tx: Record<string, unknown>,
  chainId?: string | number | null
): Promise<string> {
  const network = rpcForChainId(chainId ?? (typeof tx.chainId === 'string' || typeof tx.chainId === 'number' ? tx.chainId : undefined));
  const provider = new JsonRpcProvider(network.rpcUrl, network.chainId);
  const signer = new Wallet(privateKey, provider);
  const request = {
    to: typeof tx.to === 'string' ? tx.to : undefined,
    data: typeof tx.data === 'string' ? tx.data : undefined,
    value: tx.value,
    gasLimit: tx.gasLimit || tx.gas,
    gasPrice: tx.gasPrice,
    maxFeePerGas: tx.maxFeePerGas,
    maxPriorityFeePerGas: tx.maxPriorityFeePerGas,
    nonce: tx.nonce,
    chainId: network.chainId
  };
  const sent = await signer.sendTransaction(request as Parameters<Wallet['sendTransaction']>[0]);
  const receipt = await sent.wait();
  if (receipt) await payEthersServiceFee(network.chainId, signer, receipt);
  return sent.hash;
}

export function hexToUtf8Preview(value: string): string {
  if (typeof value !== 'string') return '';
  if (!value.startsWith('0x')) return value;
  try {
    const hex = value.slice(2);
    if (!hex || hex.length % 2 !== 0) return value;
    const bytes = hexToBytes(value);
    return new TextDecoder().decode(bytes);
  } catch {
    return value;
  }
}
