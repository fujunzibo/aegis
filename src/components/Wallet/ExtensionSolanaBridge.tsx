import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import { JsonRpcProvider, Wallet } from 'ethers';
import bs58 from 'bs58';
import { RootState } from '../../store';
import { WalletInfo } from '../../types/auth';
import { NETWORKS } from '../../utils/constants';

let extensionParentOrigin: string | null = null;
let latestAccounts: { wallets: WalletInfo[]; selected: WalletInfo | null; authenticated: boolean } | null = null;

window.addEventListener('message', (event) => {
  if (event.source !== window.parent || window.parent === window) return;
  if (!String(event.origin || '').startsWith('chrome-extension://')) return;
  if (event.data?.type !== 'WALLET51_EMBED_READY') return;
  extensionParentOrigin = event.origin;
  if (!latestAccounts) return;
  publishAccounts(latestAccounts.wallets, latestAccounts.selected, latestAccounts.authenticated);
});

function isExtensionParent(): boolean {
  if (typeof window === 'undefined' || window.parent === window) return false;
  try {
    if (window.parent.location.protocol === 'chrome-extension:') return true;
  } catch {
    // 扩展弹窗把 localhost 应用嵌进来时，父页面跨域，读不到 location。
  }
  return document.referrer.startsWith('chrome-extension://');
}

function isEthereumAddress(address: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(address || '');
}

function isSolanaAddress(address: string): boolean {
  try {
    return bs58.decode(address).length === 32;
  } catch {
    return false;
  }
}

function secretKeyHex(privateKey: string): string | null {
  const raw = (privateKey || '').trim();
  if (!raw) return null;
  if (raw.startsWith('[')) {
    try {
      const arr = JSON.parse(raw) as number[];
      if (Array.isArray(arr) && (arr.length === 32 || arr.length === 64)) {
        return arr.map((n) => Number(n).toString(16).padStart(2, '0')).join('');
      }
    } catch {
      return null;
    }
  }
  const stripped = raw.replace(/^0x/i, '');
  if (/^[0-9a-fA-F]+$/.test(stripped) && (stripped.length === 64 || stripped.length === 128)) {
    return stripped.toLowerCase();
  }
  try {
    const decoded = bs58.decode(raw);
    if (decoded.length === 32 || decoded.length === 64) {
      return Buffer.from(decoded).toString('hex');
    }
  } catch {
    return null;
  }
  return null;
}

function listSolanaWallets(wallets: WalletInfo[], selected: WalletInfo | null) {
  const ordered = selected ? [selected, ...wallets.filter((w) => w.address !== selected.address)] : wallets;
  const seen = new Set<string>();
  const accounts: { name: string; address: string; secretKeyHex: string }[] = [];
  for (const wallet of ordered) {
    if (!wallet?.address || seen.has(wallet.address) || !isSolanaAddress(wallet.address)) continue;
    const secret = secretKeyHex(wallet.privateKey);
    if (!secret) continue;
    seen.add(wallet.address);
    accounts.push({ name: wallet.name || 'Solana', address: wallet.address, secretKeyHex: secret });
  }
  const preferredAddress = selected && accounts.some((item) => item.address === selected.address)
    ? selected.address
    : accounts[0]?.address;
  return { accounts, preferredAddress };
}

function listEthereumWallets(wallets: WalletInfo[], selected: WalletInfo | null) {
  const ordered = selected ? [selected, ...wallets.filter((w) => w.address !== selected.address)] : wallets;
  const seen = new Set<string>();
  const accounts: { name: string; address: string }[] = [];
  for (const wallet of ordered) {
    if (!wallet?.address || !isEthereumAddress(wallet.address)) continue;
    const key = wallet.address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    accounts.push({ name: wallet.name || '以太坊', address: wallet.address });
  }
  const preferredAddress = selected && accounts.some((item) => item.address.toLowerCase() === selected.address.toLowerCase())
    ? selected.address
    : accounts[0]?.address;
  return { accounts, preferredAddress };
}

function postToExtension(payload: { type: string; accounts?: unknown; preferredAddress?: string; account?: unknown; chainId?: string }) {
  if (extensionParentOrigin && window.parent !== window) {
    window.parent.postMessage(payload, extensionParentOrigin);
    return true;
  }
  return false;
}

function pushAccounts(accounts: { name: string; address: string; secretKeyHex: string }[], preferredAddress?: string) {
  const payload = { type: 'WALLET51_SET_SOLANA_ACCOUNT', accounts, preferredAddress };
  if (postToExtension(payload)) return;
  const chromeRuntime = window.chrome?.runtime;
  if (chromeRuntime?.id && chromeRuntime.sendMessage) {
    chromeRuntime.sendMessage(payload, () => {
      void chromeRuntime.lastError;
    });
    return;
  }
  if (isExtensionParent()) {
    window.parent.postMessage(payload, '*');
    return;
  }
  const host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') return;
  window.postMessage({
    __wallet51: true,
    type: 'BG',
    id: Math.random().toString(36).slice(2),
    payload
  }, '*');
}

function pushEthAccounts(accounts: { name: string; address: string }[], preferredAddress?: string) {
  const payload = { type: 'WALLET51_SET_ETH_ACCOUNTS', accounts, preferredAddress };
  if (postToExtension(payload)) return;
  const chromeRuntime = window.chrome?.runtime;
  if (chromeRuntime?.id && chromeRuntime.sendMessage) {
    chromeRuntime.sendMessage(payload, () => {
      void chromeRuntime.lastError;
    });
    return;
  }
  if (isExtensionParent()) {
    window.parent.postMessage(payload, '*');
    return;
  }
  const host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') return;
  window.postMessage({
    __wallet51: true,
    type: 'BG',
    id: Math.random().toString(36).slice(2),
    payload
  }, '*');
}

function publishAccounts(wallets: WalletInfo[], selected: WalletInfo | null, authenticated: boolean) {
  latestAccounts = { wallets, selected, authenticated };
  if (!authenticated || !wallets.length) return;
  pushWalletAccounts(wallets, selected);
}

function pushWalletAccounts(wallets: WalletInfo[], selected: WalletInfo | null) {
  const solana = listSolanaWallets(wallets, selected);
  const ethereum = listEthereumWallets(wallets, selected);
  pushAccounts(solana.accounts, solana.preferredAddress);
  pushEthAccounts(ethereum.accounts, ethereum.preferredAddress);
}

/**
 * 扩展弹窗打开时，把当前 Solana 账户交给扩展后台。
 * 私钥只进入扩展自身，不会注入到 Raydium 页面。
 */
export default function ExtensionSolanaBridge() {
  const isAuthenticated = useSelector((state: RootState) => state.user.isAuthenticated);
  const wallets = useSelector((state: RootState) => state.user.wallets);
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);

  useEffect(() => {
    publishAccounts(wallets, selectedWallet, isAuthenticated);
  }, [isAuthenticated, wallets, selectedWallet]);

  useEffect(() => {
    const onRequest = (event: MessageEvent) => {
      if (event.source !== window || event.data?.type !== 'WALLET51_REQUEST_SOLANA_ACCOUNTS') return;
      if (!isAuthenticated || !wallets.length) return;
      pushWalletAccounts(wallets, selectedWallet);
    };
    window.addEventListener('message', onRequest);
    return () => window.removeEventListener('message', onRequest);
  }, [isAuthenticated, wallets, selectedWallet]);

  useEffect(() => {
    type EthRequest = {
      kind?: string;
      messageHex?: string;
      address?: string;
      typedData?: {
        domain?: Record<string, unknown>;
        types?: Record<string, Array<{ name: string; type: string }>>;
        message?: Record<string, unknown>;
        primaryType?: string;
      } | null;
      tx?: Record<string, unknown> | null;
      chainId?: string;
    };

    const findWallet = (address?: string) => {
      if (!isAuthenticated) return { error: 'not-ready' as const };
      const requested = address?.toLowerCase();
      const walletInfo = requested
        ? wallets.find((item) => item.address?.toLowerCase() === requested)
        : wallets.find((item) => isEthereumAddress(item.address));
      if (!walletInfo?.privateKey) return { error: '没有找到这个以太坊地址，请先在钱包页面登录' };
      return { walletInfo };
    };

    const parseChainId = (value?: string | number) => {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
      if (typeof value !== 'string' || !value) return NaN;
      return value.startsWith('0x') || value.startsWith('0X')
        ? parseInt(value, 16)
        : parseInt(value, 10);
    };

    const rpcForChainId = (chainIdValue?: string | number) => {
      const parsed = parseChainId(chainIdValue);
      const networks = Object.values(NETWORKS) as Array<{ chainId: number; rpcUrl: string }>;
      const match = Number.isFinite(parsed)
        ? networks.find((item) => item.chainId === parsed && Boolean(item.rpcUrl))
        : undefined;
      if (match && match.chainId > 0 && match.chainId !== 101) {
        return { rpcUrl: match.rpcUrl, chainId: match.chainId };
      }
      return { rpcUrl: NETWORKS.ETHEREUM.rpcUrl, chainId: NETWORKS.ETHEREUM.chainId };
    };

    const signPersonal = async (messageHex?: string, address?: string) => {
      if (!messageHex) return { ok: false, error: '无效的签名请求' };
      const found = findWallet(address);
      if ('error' in found) return { ok: false, error: found.error };
      const hex = messageHex.startsWith('0x') ? messageHex.slice(2) : messageHex;
      if (!/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2 !== 0) return { ok: false, error: '无效的签名内容' };
      const bytes = new Uint8Array(hex.length / 2);
      for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
      try {
        const signature = await new Wallet(found.walletInfo.privateKey).signMessage(bytes);
        return { ok: true, signature };
      } catch {
        return { ok: false, error: '签名失败' };
      }
    };

    const signTyped = async (typedData?: EthRequest['typedData'], address?: string) => {
      if (!typedData?.domain || !typedData.types || !typedData.message) {
        return { ok: false, error: '无效的 TypedData 签名请求' };
      }
      const found = findWallet(address);
      if ('error' in found) return { ok: false, error: found.error };
      const { EIP712Domain: _ignored, ...types } = typedData.types;
      try {
        const signature = await new Wallet(found.walletInfo.privateKey).signTypedData(
          typedData.domain as Parameters<Wallet['signTypedData']>[0],
          types,
          typedData.message
        );
        return { ok: true, signature };
      } catch {
        return { ok: false, error: 'TypedData 签名失败' };
      }
    };

    const sendTx = async (tx?: Record<string, unknown> | null, address?: string, chainId?: string) => {
      if (!tx || typeof tx !== 'object') return { ok: false, error: '无效的交易请求' };
      const found = findWallet(address || (typeof tx.from === 'string' ? tx.from : undefined));
      if ('error' in found) return { ok: false, error: found.error };
      const network = rpcForChainId(
        chainId || (typeof tx.chainId === 'string' || typeof tx.chainId === 'number' ? tx.chainId : undefined)
      );
      try {
        const provider = new JsonRpcProvider(network.rpcUrl, network.chainId);
        const signer = new Wallet(found.walletInfo.privateKey, provider);
        const request: Record<string, unknown> = {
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
        return { ok: true, txHash: sent.hash };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : '发送交易失败' };
      }
    };

    const handleRequest = async (request: EthRequest) => {
      const kind = request.kind || 'personal_sign';
      if (kind === 'eth_signTypedData_v4') return signTyped(request.typedData, request.address);
      if (kind === 'eth_sendTransaction') return sendTx(request.tx, request.address, request.chainId);
      return signPersonal(request.messageHex, request.address);
    };

    const onSign = (event: MessageEvent) => {
      if (event.source !== window || event.data?.type !== 'WALLET51_ETH_SIGN') return;
      const { id, ...request } = event.data as EthRequest & { id?: string };
      handleRequest(request).then((result) => {
        window.postMessage({
          type: 'WALLET51_ETH_SIGN_RESULT',
          id,
          ok: result.ok,
          signature: 'signature' in result ? result.signature || null : null,
          txHash: 'txHash' in result ? result.txHash || null : null,
          error: result.error || null
        }, '*');
      });
    };

    type RuntimeListener = (message: EthRequest & { type?: string }, sender: unknown, sendResponse: (response: unknown) => void) => boolean | void;
    const chromeRuntime = window.chrome?.runtime as unknown as { id?: string; onMessage?: { addListener: (fn: RuntimeListener) => void; removeListener: (fn: RuntimeListener) => void } } | undefined;
    const onRuntime: RuntimeListener = (message, _sender, sendResponse) => {
      if (message?.type === 'WALLET51_PAGE_SYNC_SOLANA') {
        if (isAuthenticated && wallets.length) pushWalletAccounts(wallets, selectedWallet);
        sendResponse({ ok: true });
        return true;
      }
      if (message?.type !== 'WALLET51_PAGE_ETH_SIGN') return;
      handleRequest(message).then(sendResponse);
      return true;
    };

    window.addEventListener('message', onSign);
    chromeRuntime?.onMessage?.addListener(onRuntime);
    return () => {
      window.removeEventListener('message', onSign);
      chromeRuntime?.onMessage?.removeListener(onRuntime);
    };
  }, [isAuthenticated, wallets, selectedWallet]);

  return null;
}
