import { SUPPORTED_NETWORKS, type Network } from '../components/NetworkSelector/networkConstants';

const CUSTOM_KEY = 'wallet51_custom_networks';
const HIDDEN_KEY = 'wallet51_hidden_networks';

export interface CustomNetwork {
  id: string;
  name: string;
  chainId: number;
  rpcUrl: string;
  symbol: string;
  explorerUrl: string;
  icon: string;
}

export interface NetworkStoreSnapshot {
  visible: Network[];
  hiddenIds: string[];
}

type Listener = () => void;

const listeners = new Set<Listener>();

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as T : fallback;
  } catch {
    return fallback;
  }
}

export function getCustomNetworks(): CustomNetwork[] {
  return readJson<CustomNetwork[]>(CUSTOM_KEY, []).filter((network) =>
    network && typeof network.id === 'string' && Number.isFinite(network.chainId) && network.rpcUrl
  );
}

export function getHiddenNetworkIds(): string[] {
  return readJson<string[]>(HIDDEN_KEY, []).map((id) => String(id).toUpperCase());
}

function toNetwork(network: CustomNetwork): Network {
  return {
    id: network.id,
    name: network.name,
    icon: network.icon || '/icons/eth.svg',
    chainId: network.chainId,
    rpcUrl: network.rpcUrl,
    symbol: network.symbol,
    explorerUrl: network.explorerUrl || network.rpcUrl
  };
}

function computeSnapshot(): NetworkStoreSnapshot {
  const hidden = new Set(getHiddenNetworkIds());
  const visible = [
    ...SUPPORTED_NETWORKS.filter((network) => !hidden.has(network.id)),
    ...getCustomNetworks().map(toNetwork)
  ];
  return { visible, hiddenIds: [...hidden] };
}

let snapshot = computeSnapshot();

function commit() {
  snapshot = computeSnapshot();
  listeners.forEach((listener) => listener());
}

export function subscribeNetworks(listener: Listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getNetworkSnapshot(): NetworkStoreSnapshot {
  return snapshot;
}

export function findNetwork(networkId: string): Network | undefined {
  const id = networkId.toUpperCase();
  return getNetworkSnapshot().visible.find((network) => network.id === id)
    || getCustomNetworks().map(toNetwork).find((network) => network.id === id)
    || SUPPORTED_NETWORKS.find((network) => network.id === id);
}

export function resolveNetworkConfig(networkId: string) {
  const network = findNetwork(networkId);
  if (!network) return undefined;
  return {
    name: network.name,
    chainId: network.chainId,
    rpcUrl: network.rpcUrl,
    explorer: network.explorerUrl,
    symbol: network.symbol
  };
}

export function listActiveNetworkIds(): string[] {
  return getNetworkSnapshot().visible
    .filter((network) => network.environment !== 'testnet')
    .map((network) => network.id);
}

export function addCustomNetwork(input: {
  name: string;
  chainId: number;
  rpcUrl: string;
  symbol: string;
  explorerUrl?: string;
}): { ok: true } | { ok: false; error: 'invalid' | 'duplicate' } {
  const name = input.name.trim();
  const rpcUrl = input.rpcUrl.trim();
  const symbol = input.symbol.trim().toUpperCase();
  const explorerUrl = (input.explorerUrl || rpcUrl).trim();
  const chainId = Number(input.chainId);
  if (!name || !symbol || !Number.isInteger(chainId) || chainId < 0 || !/^https?:\/\//i.test(rpcUrl)) {
    return { ok: false, error: 'invalid' };
  }
  const visible = getNetworkSnapshot().visible;
  if (visible.some((network) => network.chainId === chainId)) {
    return { ok: false, error: 'duplicate' };
  }
  const id = `CUSTOM_${chainId}`;
  const next = getCustomNetworks().filter((network) => network.id !== id && network.chainId !== chainId);
  next.push({
    id,
    name,
    chainId,
    rpcUrl,
    symbol,
    explorerUrl,
    icon: '/icons/eth.svg'
  });
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
  commit();
  return { ok: true };
}

export function deleteNetwork(networkId: string) {
  const id = networkId.toUpperCase();
  const custom = getCustomNetworks();
  if (custom.some((network) => network.id === id)) {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(custom.filter((network) => network.id !== id)));
  } else if (SUPPORTED_NETWORKS.some((network) => network.id === id)) {
    const hidden = new Set(getHiddenNetworkIds());
    hidden.add(id);
    localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden]));
  }
  commit();
}

export function restoreBuiltinNetworks() {
  localStorage.removeItem(HIDDEN_KEY);
  commit();
}
