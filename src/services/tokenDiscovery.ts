export interface DiscoveredToken {
  symbol: string;
  name: string;
  address: string;
  decimals: number;
  balance: string;
  price: string;
  icon?: string;
}

const RABBY_CHAIN_BY_NETWORK: Record<string, string> = {
  ETHEREUM: 'eth',
  BSC: 'bsc',
  POLYGON: 'matic',
  ARBITRUM: 'arb',
  OPTIMISM: 'op',
  BASE: 'base',
  AVALANCHE: 'avax',
  CELO: 'celo',
  ZKSYNC: 'era',
  BLAST: 'blast',
  MANTA: 'manta',
  ZORA: 'zora'
};

const CACHE_MS = 60_000;
const MAX_TOKENS = 80;
const cache = new Map<string, { at: number; tokens: DiscoveredToken[] }>();

let queue: Promise<unknown> = Promise.resolve();

const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
  const run = queue.then(task, task);
  queue = run.then(() => undefined, () => undefined);
  return run;
};

const formatAmount = (amount: number): string => {
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  const digits = amount >= 1 ? 6 : 8;
  return amount.toFixed(digits).replace(/\.?0+$/, '');
};

const isAddress = (value: string): boolean => /^0x[a-fA-F0-9]{40}$/.test(value);

interface RabbyToken {
  id?: string;
  chain?: string;
  name?: string;
  symbol?: string;
  decimals?: number;
  amount?: number;
  price?: number;
  logo_url?: string | null;
  is_suspicious?: boolean | null;
}

const readTokenList = async (chain: string, walletAddress: string): Promise<RabbyToken[]> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const url = `https://api.rabby.io/v1/user/token_list?id=${walletAddress}&chain_id=${chain}`;
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? data as RabbyToken[] : [];
  } catch (error) {
    console.warn(`读取 ${chain} 链上代币失败`, error);
    return [];
  } finally {
    clearTimeout(timer);
  }
};

const toDiscovered = (tokens: RabbyToken[]): DiscoveredToken[] => {
  const picked = tokens
    .filter(token => {
      const amount = Number(token.amount || 0);
      return isAddress(token.id || '') && amount > 0 && token.is_suspicious !== true && token.symbol;
    })
    .sort((left, right) => {
      const leftValue = Number(left.price || 0) > 0 ? Number(left.price) * Number(left.amount) : Number(left.amount);
      const rightValue = Number(right.price || 0) > 0 ? Number(right.price) * Number(right.amount) : Number(right.amount);
      return rightValue - leftValue;
    })
    .slice(0, MAX_TOKENS);

  const symbolCount = new Map<string, number>();
  for (const token of picked) {
    const symbol = token.symbol || '';
    symbolCount.set(symbol, (symbolCount.get(symbol) || 0) + 1);
  }

  return picked.map(token => {
    const address = token.id as string;
    const symbol = token.symbol as string;
    const baseName = token.name || symbol;
    const name = (symbolCount.get(symbol) || 0) > 1
      ? `${baseName} ${address.slice(0, 6)}…${address.slice(-4)}`
      : baseName;
    const price = Number(token.price || 0);
    const icon = token.logo_url
      || (symbol === '扶不扶' ? '/icons/fbf.png' : undefined);
    return {
      symbol,
      name,
      address,
      decimals: Number.isFinite(token.decimals) ? Number(token.decimals) : 18,
      balance: formatAmount(Number(token.amount)),
      price: price > 0 ? String(price) : '0',
      icon
    };
  });
};

export const discoverWalletTokens = (networkId: string, walletAddress: string): Promise<DiscoveredToken[]> => {
  const chain = RABBY_CHAIN_BY_NETWORK[networkId.toUpperCase()];
  if (!chain || !walletAddress) return Promise.resolve([]);

  const cacheKey = `${chain}:${walletAddress.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return Promise.resolve(cached.tokens);
  }

  return enqueue(async () => {
    const fresh = cache.get(cacheKey);
    if (fresh && Date.now() - fresh.at < CACHE_MS) return fresh.tokens;
    const tokens = toDiscovered(await readTokenList(chain, walletAddress));
    cache.set(cacheKey, { at: Date.now(), tokens });
    return tokens;
  });
};
