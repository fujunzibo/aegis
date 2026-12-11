export interface ImportedToken {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  network: string;
  walletAddress: string;
}

const STORAGE_KEY = 'wallet51_imported_tokens';

function readAll(): ImportedToken[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(tokens: ImportedToken[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
}

function sameAddress(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase();
}

export function getImportedTokens(walletAddress: string, networkId?: string): ImportedToken[] {
  return readAll().filter((token) =>
    sameAddress(token.walletAddress, walletAddress)
    && (!networkId || token.network.toUpperCase() === networkId.toUpperCase())
  );
}

export function isImportedToken(walletAddress: string, networkId: string, contractAddress?: string) {
  const contract = (contractAddress || '').toLowerCase();
  if (!contract || contract === 'native') return false;
  return getImportedTokens(walletAddress, networkId).some((token) => token.address.toLowerCase() === contract);
}

export function saveImportedToken(token: ImportedToken): { ok: true } | { ok: false; error: 'duplicate' } {
  const all = readAll();
  const exists = all.some((item) =>
    sameAddress(item.walletAddress, token.walletAddress)
    && item.network.toUpperCase() === token.network.toUpperCase()
    && item.address.toLowerCase() === token.address.toLowerCase()
  );
  if (exists) return { ok: false, error: 'duplicate' };
  all.push({
    ...token,
    address: token.address,
    symbol: token.symbol.toUpperCase(),
    network: token.network.toUpperCase(),
    decimals: Number(token.decimals)
  });
  writeAll(all);
  return { ok: true };
}
