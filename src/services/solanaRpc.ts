import { Connection, type Commitment } from '@solana/web3.js';
import { NETWORKS } from '../utils/constants';
import { SERVER_CONFIG } from '../config/server';

const PUBLIC_SOLANA_RPC_URLS = [
  NETWORKS.SOLANA.rpcUrl,
  'https://solana.publicnode.com',
  'https://solana-rpc.publicnode.com',
  'https://rpc.ankr.com/solana',
  'https://solana.drpc.org',
  'https://endpoints.omniatech.io/v1/solana/mainnet/public'
].filter((url, index, list) => Boolean(url) && list.indexOf(url) === index);

const PREFERRED_TTL_MS = 2 * 60 * 1000;

let preferredUrl = '';
let preferredAt = 0;

function isExtension(): boolean {
  return typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:';
}

function isLocalRpc(url: string): boolean {
  return /localhost|127\.0\.0\.1/i.test(url);
}

function proxyRpcUrls(): string[] {
  const urls: string[] = [];
  if (typeof window !== 'undefined' && !isExtension()) {
    urls.push(`${window.location.origin}/api/rpc/solana`);
  }
  const apiBase = SERVER_CONFIG.getApiBaseUrl();
  if (apiBase) {
    urls.push(`${apiBase.replace(/\/$/, '')}/api/rpc/solana`);
  }
  if (!isExtension()) {
    urls.push('https://localhost:3003/api/rpc/solana');
  }
  return urls.filter((url, index, list) => list.indexOf(url) === index);
}

export function solanaRpcUrls(): string[] {
  const urls = [...proxyRpcUrls(), ...PUBLIC_SOLANA_RPC_URLS].filter(
    (url, index, list) => Boolean(url) && list.indexOf(url) === index
  );
  if (isExtension()) {
    return urls.filter((url) => !isLocalRpc(url));
  }
  return urls;
}

export function getSolanaRpcUrl(): string {
  return preferredUrl || solanaRpcUrls()[0];
}

export function createSolanaConnection(commitment: Commitment = 'processed'): Connection {
  return new Connection(getSolanaRpcUrl(), {
    commitment,
    confirmTransactionInitialTimeout: 60000
  });
}

export function isSolanaRpcForbidden(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /403|Access forbidden|429|Too many requests|401|fetch failed|Failed to fetch|aborted|timeout/i.test(message);
}

async function probeRpc(url: string, timeoutMs = 1500): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getSlot', params: [] }),
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (data?.error) {
      throw new Error(data.error.message || 'rpc error');
    }
    if (typeof data?.result !== 'number') {
      throw new Error('invalid rpc result');
    }
  } finally {
    clearTimeout(timer);
  }
}

function connectionFor(url: string, commitment: Commitment): Connection {
  return new Connection(url, {
    commitment,
    confirmTransactionInitialTimeout: 60000
  });
}

export async function createWorkingSolanaConnection(
  commitment: Commitment = 'processed',
  onlyUrl?: string
): Promise<Connection> {
  if (onlyUrl) {
    await probeRpc(onlyUrl, 4000);
    return connectionFor(onlyUrl, commitment);
  }
  if (preferredUrl && Date.now() - preferredAt < PREFERRED_TTL_MS) {
    return connectionFor(preferredUrl, commitment);
  }

  const urls = solanaRpcUrls();
  const ordered = preferredUrl
    ? [preferredUrl, ...urls.filter((url) => url !== preferredUrl)]
    : urls;

  const winner = await Promise.any(
    ordered.map(async (url) => {
      await probeRpc(url);
      return url;
    })
  ).catch(() => '');

  if (!winner) {
    throw new Error('Solana RPC 全部不可用');
  }

  preferredUrl = winner;
  preferredAt = Date.now();
  return connectionFor(winner, commitment);
}
