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

function pickSolanaWallet(wallets: WalletInfo[], selected: WalletInfo | null): { address: string; secretKeyHex: string } | null {
  const ordered = selected ? [selected, ...wallets.filter((w) => w.address !== selected.address)] : wallets;
  for (const wallet of ordered) {
    if (!wallet?.address || !isSolanaAddress(wallet.address)) continue;
    const secret = secretKeyHex(wallet.privateKey);
    if (!secret) continue;
    return { address: wallet.address, secretKeyHex: secret };
  }
  return null;
}

function pushAccount(account: { address: string; secretKeyHex: string } | null) {
  const chromeRuntime = window.chrome?.runtime;
  if (chromeRuntime?.id && chromeRuntime.sendMessage) {
    chromeRuntime.sendMessage({ type: 'WALLET51_SET_SOLANA_ACCOUNT', account }, () => {
      void chromeRuntime.lastError;
    });
    return;
  }
  if (isExtensionParent()) {
    window.parent.postMessage({ type: 'WALLET51_SET_SOLANA_ACCOUNT', account }, '*');
    return;
  }
  const host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') return;
  window.postMessage({
    __wallet51: true,
    type: 'BG',
    id: Math.random().toString(36).slice(2),
    payload: { type: 'WALLET51_SET_SOLANA_ACCOUNT', account }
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
      pushAccount(null);
      return;
    }
    pushAccount(pickSolanaWallet(wallets, selectedWallet));
  }, [isAuthenticated, wallets, selectedWallet]);

  return null;
}
