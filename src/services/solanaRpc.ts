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

let preferredUrl = '';

function proxyRpcUrls(): string[] {
  const urls: string[] = [];
  if (typeof window !== 'undefined' && window.location.protocol !== 'chrome-extension:') {
    urls.push(`${window.location.origin}/api/rpc/solana`);
  }
  const apiBase = SERVER_CONFIG.getApiBaseUrl();
  if (apiBase) {
    urls.push(`${apiBase.replace(/\/$/, '')}/api/rpc/solana`);
  }
  urls.push('https://localhost:3003/api/rpc/solana');
  return urls.filter((url, index, list) => list.indexOf(url) === index);
}

export function solanaRpcUrls(): string[] {
  return [...proxyRpcUrls(), ...PUBLIC_SOLANA_RPC_URLS].filter(
    (url, index, list) => list.indexOf(url) === index
  );
}

export function getSolanaRpcUrl(): string {
  return preferredUrl || solanaRpcUrls()[0];
}

export function createSolanaConnection(commitment: Commitment = 'confirmed'): Connection {
  return new Connection(getSolanaRpcUrl(), {
    commitment,
    confirmTransactionInitialTimeout: 60000
  });
}

export function isSolanaRpcForbidden(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /403|Access forbidden|429|Too many requests|401|fetch failed|Failed to fetch|aborted|timeout/i.test(message);
}

async function probeRpc(url: string, timeoutMs = 4000): Promise<void> {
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

export async function createWorkingSolanaConnection(
  commitment: Commitment = 'confirmed'
): Promise<Connection> {
  let lastError: unknown;
  const urls = solanaRpcUrls();
  const ordered = preferredUrl
    ? [preferredUrl, ...urls.filter((url) => url !== preferredUrl)]
    : urls;

  for (const url of ordered) {
    try {
      await probeRpc(url);
      preferredUrl = url;
      console.log('✅ Solana RPC:', url);
      return new Connection(url, {
        commitment,
        confirmTransactionInitialTimeout: 60000
      });
    } catch (error) {
      lastError = error;
      console.warn(`Solana RPC 不可用: ${url}`, error);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Solana RPC 全部不可用');
}
