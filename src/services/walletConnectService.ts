import { Core } from '@walletconnect/core';
import { formatJsonRpcError, formatJsonRpcResult } from '@walletconnect/jsonrpc-utils';
import { buildApprovedNamespaces, getSdkError } from '@walletconnect/utils';
import { WalletKit, type IWalletKit, type WalletKitTypes } from '@reown/walletkit';
import { WalletInfo } from '../types/auth';
import {
  evmChainIds,
  findEthereumWallet,
  hexToUtf8Preview,
  isEthereumAddress,
  listEthereumWallets,
  parseChainId,
  sendEthTransaction,
  signPersonalMessage,
  signTypedData,
  toHexChainId
} from './evmWalletActions';

export type WcProposal = WalletKitTypes.SessionProposal;
export type WcRequest = WalletKitTypes.SessionRequest;

type Listener = () => void;

const WC_METHODS = [
  'eth_accounts',
  'eth_requestAccounts',
  'eth_sendRawTransaction',
  'eth_sign',
  'eth_signTransaction',
  'eth_signTypedData',
  'eth_signTypedData_v3',
  'eth_signTypedData_v4',
  'eth_sendTransaction',
  'personal_sign',
  'eth_chainId',
  'net_version',
  'wallet_switchEthereumChain',
  'wallet_addEthereumChain',
  'wallet_getPermissions',
  'wallet_requestPermissions',
  'wallet_watchAsset',
  'wallet_getCapabilities'
];

const WC_EVENTS = ['chainChanged', 'accountsChanged', 'message', 'disconnect', 'connect'];

let walletKit: IWalletKit | null = null;
let initPromise: Promise<IWalletKit> | null = null;
const listeners = new Set<Listener>();
let proposal: WcProposal | null = null;
let request: WcRequest | null = null;
let lastError = '';
let wallets: WalletInfo[] = [];
let selectedAddress = '';
let activeChainId = 1;
let panelOpen = false;

function notify() {
  listeners.forEach((fn) => {
    try { fn(); } catch { /* ignore */ }
  });
}

export function getWalletConnectProjectId(): string {
  return (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || '').trim();
}

export function subscribeWalletConnect(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getWalletConnectState() {
  const sessions = walletKit ? Object.values(walletKit.getActiveSessions() || {}) : [];
  return {
    ready: Boolean(walletKit),
    projectId: getWalletConnectProjectId(),
    proposal,
    request,
    sessions,
    error: lastError,
    activeChainId,
    panelOpen
  };
}

export function openWalletConnectPanel() {
  panelOpen = true;
  notify();
}

export function closeWalletConnectPanel() {
  panelOpen = false;
  notify();
}

export function setWalletConnectAccounts(nextWallets: WalletInfo[], selected?: WalletInfo | null) {
  wallets = nextWallets;
  const eth = findEthereumWallet(nextWallets, selected?.address) || listEthereumWallets(nextWallets)[0];
  selectedAddress = eth?.address || '';
}

function caipAccounts(address: string): string[] {
  return evmChainIds().map((chainId) => `eip155:${chainId}:${address}`);
}

function supportedNamespaces(address: string) {
  const chains = evmChainIds().map((id) => `eip155:${id}`);
  return {
    eip155: {
      chains,
      methods: WC_METHODS,
      events: WC_EVENTS,
      accounts: caipAccounts(address)
    }
  };
}

async function respondResult(topic: string, id: number, result: unknown) {
  if (!walletKit) return;
  await walletKit.respondSessionRequest({ topic, response: formatJsonRpcResult(id, result) });
}

async function respondError(topic: string, id: number, message: string, code = 5000) {
  if (!walletKit) return;
  await walletKit.respondSessionRequest({ topic, response: formatJsonRpcError(id, { code, message }) });
}

function parseTypedData(params: unknown[]): {
  address?: string;
  typedData: {
    domain?: Record<string, unknown>;
    types?: Record<string, Array<{ name: string; type: string }>>;
    message?: Record<string, unknown>;
  };
} | null {
  const list = Array.isArray(params) ? params : [];
  let address = list[0];
  let data = list[1];
  if (typeof address !== 'string' || !isEthereumAddress(address)) {
    address = list[1];
    data = list[0];
  }
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch { return null; }
  }
  if (!data || typeof data !== 'object') return null;
  return {
    address: typeof address === 'string' ? address : undefined,
    typedData: data as {
      domain?: Record<string, unknown>;
      types?: Record<string, Array<{ name: string; type: string }>>;
      message?: Record<string, unknown>;
    }
  };
}

function isSilentMethod(method: string) {
  return [
    'eth_accounts',
    'eth_requestAccounts',
    'eth_chainId',
    'net_version',
    'wallet_getPermissions',
    'wallet_requestPermissions',
    'wallet_getCapabilities',
    'wallet_switchEthereumChain',
    'wallet_addEthereumChain'
  ].includes(method);
}

async function handleSilentRequest(event: WcRequest): Promise<boolean> {
  const { topic, id, params } = event;
  const method = params.request.method;
  const reqParams = params.request.params as unknown[];
  const address = selectedAddress || listEthereumWallets(wallets)[0]?.address;
  if (method === 'eth_accounts' || method === 'eth_requestAccounts') {
    await respondResult(topic, id, address ? [address] : []);
    return true;
  }
  if (method === 'eth_chainId') {
    await respondResult(topic, id, toHexChainId(activeChainId));
    return true;
  }
  if (method === 'net_version') {
    await respondResult(topic, id, String(activeChainId));
    return true;
  }
  if (method === 'wallet_getPermissions' || method === 'wallet_requestPermissions') {
    await respondResult(topic, id, address ? [{ parentCapability: 'eth_accounts', caveats: [] }] : []);
    return true;
  }
  if (method === 'wallet_getCapabilities') {
    await respondResult(topic, id, {});
    return true;
  }
  if (method === 'wallet_switchEthereumChain' || method === 'wallet_addEthereumChain') {
    const chainId = parseChainId((reqParams?.[0] as { chainId?: string })?.chainId);
    if (!Number.isFinite(chainId) || !evmChainIds().includes(chainId)) {
      await respondError(topic, id, 'Unrecognized chain ID', 4902);
      return true;
    }
    activeChainId = chainId;
    await walletKit?.emitSessionEvent({
      topic,
      event: { name: 'chainChanged', data: toHexChainId(chainId) },
      chainId: `eip155:${chainId}`
    });
    await respondResult(topic, id, null);
    notify();
    return true;
  }
  return false;
}

function attachEvents(kit: IWalletKit) {
  kit.on('session_proposal', (event) => {
    proposal = event;
    lastError = '';
    notify();
  });
  kit.on('session_request', async (event) => {
    try {
      if (isSilentMethod(event.params.request.method) && await handleSilentRequest(event)) return;
    } catch (error) {
      await respondError(event.topic, event.id, error instanceof Error ? error.message : '请求失败');
      return;
    }
    request = event;
    lastError = '';
    notify();
  });
  kit.on('session_delete', () => {
    notify();
  });
}

export async function initWalletConnect(): Promise<IWalletKit> {
  if (walletKit) return walletKit;
  if (initPromise) return initPromise;
  const projectId = getWalletConnectProjectId();
  if (!projectId) {
    throw new Error('缺少 WalletConnect Project ID，请在 .env 设置 VITE_WALLETCONNECT_PROJECT_ID');
  }
  initPromise = (async () => {
    const core = new Core({
      projectId,
      customStoragePrefix: 'aegis-wc'
    });
    const kit = await WalletKit.init({
      core,
      metadata: {
        name: 'aegis',
        description: 'aegis multi-chain wallet (EVM + Solana)',
        url: typeof window !== 'undefined' ? window.location.origin : 'https://reown.com',
        icons: []
      }
    });
    attachEvents(kit);
    walletKit = kit;
    notify();
    return kit;
  })();
  try {
    return await initPromise;
  } catch (error) {
    initPromise = null;
    throw error;
  }
}

export function extractWalletConnectUri(raw?: string | null): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (value.startsWith('wc:')) return value;
  try {
    const url = new URL(value, typeof window !== 'undefined' ? window.location.origin : 'https://local');
    const fromQuery = url.searchParams.get('uri');
    if (fromQuery) return decodeURIComponent(fromQuery);
  } catch {
    /* ignore */
  }
  const hash = value.includes('#') ? value.slice(value.indexOf('#') + 1) : value;
  const queryIndex = hash.indexOf('?');
  if (queryIndex >= 0) {
    const params = new URLSearchParams(hash.slice(queryIndex + 1));
    const uri = params.get('uri');
    if (uri) return decodeURIComponent(uri);
  }
  return '';
}

export async function openWalletConnectFromLink(raw: string) {
  openWalletConnectPanel();
  await pairWalletConnect(extractWalletConnectUri(raw) || raw);
}

export async function pairWalletConnect(uri: string) {
  const kit = await initWalletConnect();
  const normalized = extractWalletConnectUri(uri) || uri.trim();
  if (!normalized.startsWith('wc:')) {
    throw new Error('请粘贴 WalletConnect URI（以 wc: 开头）');
  }
  lastError = '';
  await kit.pair({ uri: normalized });
  notify();
}

export async function approveWalletConnectProposal() {
  if (!walletKit || !proposal) throw new Error('没有待处理的连接请求');
  const address = selectedAddress || listEthereumWallets(wallets)[0]?.address;
  if (!address) throw new Error('请先选择一个以太坊钱包');
  try {
    const namespaces = buildApprovedNamespaces({
      proposal: proposal.params,
      supportedNamespaces: supportedNamespaces(address)
    });
    await walletKit.approveSession({
      id: proposal.id,
      namespaces
    });
    proposal = null;
    lastError = '';
    notify();
  } catch (error) {
    lastError = error instanceof Error ? error.message : '连接失败';
    await walletKit.rejectSession({
      id: proposal.id,
      reason: getSdkError('USER_REJECTED')
    }).catch(() => undefined);
    proposal = null;
    notify();
    throw error;
  }
}

export async function rejectWalletConnectProposal() {
  if (!walletKit || !proposal) {
    proposal = null;
    notify();
    return;
  }
  await walletKit.rejectSession({
    id: proposal.id,
    reason: getSdkError('USER_REJECTED')
  }).catch(() => undefined);
  proposal = null;
  notify();
}

export function describeWalletConnectRequest(event: WcRequest | null): { title: string; body: string; chainId: string } {
  if (!event) return { title: '', body: '', chainId: '' };
  const method = event.params.request.method;
  const params = event.params.request.params as unknown[];
  const chainId = event.params.chainId || '';
  if (method === 'personal_sign' || method === 'eth_sign') {
    const message = typeof params[0] === 'string' && !isEthereumAddress(params[0])
      ? params[0]
      : String(params[1] || '');
    return { title: '签名请求', body: hexToUtf8Preview(message), chainId };
  }
  if (method.startsWith('eth_signTypedData')) {
    const parsed = parseTypedData(params);
    return { title: 'TypedData 签名', body: JSON.stringify(parsed?.typedData || params, null, 2), chainId };
  }
  if (method === 'eth_sendTransaction' || method === 'eth_signTransaction') {
    return { title: '发送交易', body: JSON.stringify(params[0] || {}, null, 2), chainId };
  }
  return { title: method, body: JSON.stringify(params, null, 2), chainId };
}

export async function approveWalletConnectRequest() {
  if (!walletKit || !request) throw new Error('没有待处理的请求');
  const event = request;
  const { topic, id, params } = event;
  const method = params.request.method;
  const reqParams = (params.request.params || []) as unknown[];
  const chainId = params.chainId;
  try {
    if (method === 'personal_sign' || method === 'eth_sign') {
      const first = typeof reqParams[0] === 'string' ? reqParams[0] : '';
      const second = typeof reqParams[1] === 'string' ? reqParams[1] : '';
      const address = isEthereumAddress(first) ? first : second;
      const message = isEthereumAddress(first) ? second : first;
      const wallet = findEthereumWallet(wallets, address);
      if (!wallet?.privateKey) throw new Error('没有找到这个以太坊地址');
      const signature = await signPersonalMessage(wallet.privateKey, message);
      await respondResult(topic, id, signature);
    } else if (method === 'eth_signTypedData' || method === 'eth_signTypedData_v3' || method === 'eth_signTypedData_v4') {
      const parsed = parseTypedData(reqParams);
      if (!parsed) throw new Error('无效的 TypedData');
      const wallet = findEthereumWallet(wallets, parsed.address);
      if (!wallet?.privateKey) throw new Error('没有找到这个以太坊地址');
      const signature = await signTypedData(wallet.privateKey, parsed.typedData);
      await respondResult(topic, id, signature);
    } else if (method === 'eth_sendTransaction') {
      const tx = (reqParams[0] || {}) as Record<string, unknown>;
      const from = typeof tx.from === 'string' ? tx.from : selectedAddress;
      const wallet = findEthereumWallet(wallets, from);
      if (!wallet?.privateKey) throw new Error('没有找到这个以太坊地址');
      const hash = await sendEthTransaction(wallet.privateKey, tx, chainId);
      await respondResult(topic, id, hash);
    } else {
      throw new Error(`暂不支持 ${method}`);
    }
    request = null;
    lastError = '';
    notify();
  } catch (error) {
    const message = error instanceof Error ? error.message : '请求失败';
    await respondError(topic, id, message).catch(() => undefined);
    request = null;
    lastError = message;
    notify();
    throw error;
  }
}

export async function rejectWalletConnectRequest() {
  if (!walletKit || !request) {
    request = null;
    notify();
    return;
  }
  await respondError(request.topic, request.id, 'User rejected.', 4001).catch(() => undefined);
  request = null;
  notify();
}

export async function disconnectWalletConnectSession(topic: string) {
  const kit = await initWalletConnect();
  await kit.disconnectSession({
    topic,
    reason: getSdkError('USER_DISCONNECTED')
  });
  notify();
}
