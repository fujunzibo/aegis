import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import bs58 from 'bs58';
import { RootState } from '../../store';
import { WalletInfo } from '../../types/auth';

function isExtensionParent(): boolean {
  if (typeof window === 'undefined' || window.parent === window) return false;
  try {
    if (window.parent.location.protocol === 'chrome-extension:') return true;
  } catch {
    // 扩展弹窗把 localhost 应用嵌进来时，父页面跨域，读不到 location。
  }
  return document.referrer.startsWith('chrome-extension://');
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

function pushAccounts(accounts: { name: string; address: string; secretKeyHex: string }[], preferredAddress?: string) {
  const payload = { type: 'WALLET51_SET_SOLANA_ACCOUNT', accounts, preferredAddress };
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

/**
 * 扩展弹窗打开时，把当前 Solana 账户交给扩展后台。
 * 私钥只进入扩展自身，不会注入到 Raydium 页面。
 */
export default function ExtensionSolanaBridge() {
  const isAuthenticated = useSelector((state: RootState) => state.user.isAuthenticated);
  const wallets = useSelector((state: RootState) => state.user.wallets);
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);

  useEffect(() => {
    if (!isAuthenticated) {
      pushAccounts([]);
      return;
    }
    if (!wallets.length) return;
    const { accounts, preferredAddress } = listSolanaWallets(wallets, selectedWallet);
    pushAccounts(accounts, preferredAddress);
  }, [isAuthenticated, wallets, selectedWallet]);

  useEffect(() => {
    const onRequest = (event: MessageEvent) => {
      if (event.source !== window || event.data?.type !== 'WALLET51_REQUEST_SOLANA_ACCOUNTS') return;
      if (!isAuthenticated || !wallets.length) return;
      const { accounts, preferredAddress } = listSolanaWallets(wallets, selectedWallet);
      pushAccounts(accounts, preferredAddress);
    };
    window.addEventListener('message', onRequest);
    return () => window.removeEventListener('message', onRequest);
  }, [isAuthenticated, wallets, selectedWallet]);

  return null;
}
