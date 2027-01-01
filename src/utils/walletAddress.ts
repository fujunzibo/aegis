import { getCustomNetworks, getHiddenNetworkIds } from '../services/customNetworks';

export function sameWalletAddress(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  if (a.startsWith('0x') && b.startsWith('0x')) {
    return a.toLowerCase() === b.toLowerCase();
  }
  return a === b;
}

export type InferredWalletNetwork = 'ETHEREUM' | 'SOLANA' | 'BITCOIN' | 'SUI' | 'UNKNOWN';

export function inferWalletNetwork(address?: string | null): InferredWalletNetwork {
  const value = (address || '').trim();
  if (/^0x[a-fA-F0-9]{40}$/.test(value)) return 'ETHEREUM';
  if (/^0x[a-fA-F0-9]{64}$/.test(value)) return 'SUI';
  if (/^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(value)) return 'BITCOIN';
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return 'SOLANA';
  return 'UNKNOWN';
}

export function networksCompatibleWithWallet(address?: string | null): string[] | null {
  const kind = inferWalletNetwork(address);
  if (kind === 'SOLANA') return ['SOLANA', 'SOLANA_DEVNET'];
  if (kind === 'BITCOIN') return ['BITCOIN', 'BITCOIN_TESTNET'];
  if (kind === 'SUI') return ['SUI', 'SUI_TESTNET'];
  if (kind === 'ETHEREUM') {
    const hidden = new Set(getHiddenNetworkIds());
    const builtin = [
      'ETHEREUM', 'OPTIMISM', 'ARBITRUM', 'POLYGON', 'BASE', 'BSC',
      'AVALANCHE', 'AEGIS', 'AEGIS_MAINNET', 'ETHEREUM_SEPOLIA',
      'OPTIMISM_SEPOLIA', 'POLYGON_AMOY', 'ARBITRUM_SEPOLIA', 'BSC_TESTNET', 'AVALANCHE_FUJI'
    ].filter((id) => !hidden.has(id));
    return builtin.concat(getCustomNetworks().map((network) => network.id));
  }
  return null;
}
