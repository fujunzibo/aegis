import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { RootState } from '../../store';
import { isInExtension } from '../../api/extensionApiBridge';
import { sameWalletAddress } from '../../utils/walletAddress';

type PendingConnect = {
  origin: string;
  chain: 'ethereum' | 'solana';
  createdAt: number;
};

function isPermissionEmbed() {
  if (typeof window === 'undefined' || window.parent === window) return false;
  return /permission\.html/i.test(document.referrer || '');
}

function isEthAddress(address: string) {
  return /^0x[0-9a-fA-F]{40}$/.test(address || '');
}

function isSolanaAddress(address: string) {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address || '') && !isEthAddress(address);
}

export default function DappConnectHost() {
  const { t } = useTranslation();
  const isAuthenticated = useSelector((state: RootState) => state.user.isAuthenticated);
  const wallets = useSelector((state: RootState) => state.user.wallets);
  const selectedWallet = useSelector((state: RootState) => state.user.selectedWallet);
  const [pending, setPending] = useState<PendingConnect | null>(null);
  const [picked, setPicked] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const candidates = useMemo(() => {
    const list = wallets || [];
    if (pending?.chain === 'solana') {
      return list.filter((wallet) => isSolanaAddress(wallet.address));
    }
    return list.filter((wallet) => isEthAddress(wallet.address));
  }, [wallets, pending?.chain]);

  useEffect(() => {
    if (!picked && candidates.length) {
      const preferred = candidates.find((wallet) =>
        sameWalletAddress(wallet.address, selectedWallet?.address)
      );
      setPicked((preferred || candidates[0]).address);
    }
  }, [candidates, picked, selectedWallet?.address]);

  useEffect(() => {
    if (!isInExtension() || isPermissionEmbed()) return undefined;
    const chromeApi = window.chrome?.runtime as {
      sendMessage: (msg: unknown, cb: (r: { pending?: PendingConnect | null }) => void) => void;
      lastError?: { message?: string };
      onMessage?: {
        addListener: (fn: (message: { type?: string; origin?: string; chain?: string; createdAt?: number }) => void) => void;
        removeListener: (fn: (message: { type?: string; origin?: string; chain?: string; createdAt?: number }) => void) => void;
      };
    } | undefined;
    if (!chromeApi?.sendMessage) return undefined;

    const apply = (value: PendingConnect | null) => {
      setPending(value && value.origin ? value : null);
      setError('');
    };

    chromeApi.sendMessage({ type: 'WALLET51_GET_PENDING_CONNECT' }, (response) => {
      void chromeApi.lastError;
      apply(response?.pending || null);
    });

    const onMessage = (message: { type?: string; origin?: string; chain?: string; createdAt?: number }) => {
      if (message?.type === 'WALLET51_PENDING_CONNECT' && message.origin) {
        apply({
          origin: message.origin,
          chain: message.chain === 'solana' ? 'solana' : 'ethereum',
          createdAt: message.createdAt || Date.now()
        });
      }
      if (message?.type === 'WALLET51_PENDING_CONNECT_CLEARED') {
        apply(null);
      }
    };
    chromeApi.onMessage?.addListener(onMessage);
    return () => {
      chromeApi.onMessage?.removeListener(onMessage);
    };
  }, []);

  if (!isInExtension() || isPermissionEmbed() || !isAuthenticated || !pending) return null;

  const originHost = (() => {
    try {
      return new URL(pending.origin).host || pending.origin;
    } catch {
      return pending.origin;
    }
  })();

  const send = (payload: Record<string, unknown>) => new Promise<Record<string, unknown>>((resolve, reject) => {
    const chromeApi = window.chrome?.runtime;
    if (!chromeApi?.sendMessage) {
      reject(new Error('Extension API not available'));
      return;
    }
    chromeApi.sendMessage(payload, (response: Record<string, unknown>) => {
      const err = chromeApi.lastError;
      if (err?.message) {
        reject(new Error(err.message));
        return;
      }
      resolve(response || {});
    });
  });

  const finish = async (allowed: boolean) => {
    setBusy(true);
    setError('');
    try {
      if (allowed) {
        if (!picked) throw new Error(t('dappConnect.needAccount'));
        const selectType = pending.chain === 'solana'
          ? 'WALLET51_SELECT_SOLANA_ACCOUNT'
          : 'WALLET51_SELECT_ETH_ACCOUNT';
        if (pending.chain !== 'solana') {
          await send({
            type: 'WALLET51_SET_ETH_ACCOUNTS',
            accounts: candidates.map((wallet) => ({ name: wallet.name, address: wallet.address })),
            preferredAddress: picked
          });
        }
        const selected = await send({ type: selectType, address: picked });
        if (selected?.ok === false) {
          throw new Error(String(selected.error || t('dappConnect.failed')));
        }
      }
      await send({ type: 'WALLET51_SET_AUTH', origin: pending.origin, allowed });
      setPending(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('dappConnect.failed'));
      setBusy(false);
      return;
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[10050] bg-black/60 flex items-center justify-center p-3">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5">
        <h2 className="text-lg font-bold text-gray-900 mb-1">{t('dappConnect.title')}</h2>
        <p className="text-sm text-gray-600 mb-1">{t('dappConnect.subtitle', { host: originHost })}</p>
        <p className="text-xs text-gray-400 break-all mb-4">{pending.origin}</p>
        <p className="text-sm font-medium text-gray-800 mb-2">{t('dappConnect.pickAccount')}</p>
        {!candidates.length ? (
          <p className="text-sm text-red-600 mb-4">{t('dappConnect.needAccount')}</p>
        ) : (
          <div className="space-y-2 mb-4 max-h-48 overflow-y-auto">
            {candidates.map((wallet) => (
              <label
                key={wallet.address}
                className={`flex items-start gap-2 rounded-lg border p-2 cursor-pointer ${
                  picked === wallet.address ? 'border-blue-500 bg-blue-50' : 'border-gray-200'
                }`}
              >
                <input
                  type="radio"
                  name="dapp-connect-account"
                  className="mt-1"
                  checked={picked === wallet.address}
                  onChange={() => setPicked(wallet.address)}
                />
                <span>
                  <span className="block text-sm font-medium text-gray-900">{wallet.name}</span>
                  <span className="block text-xs font-mono text-gray-500 break-all">{wallet.address}</span>
                </span>
              </label>
            ))}
          </div>
        )}
        {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
        <div className="flex gap-3">
          <button
            type="button"
            disabled={busy}
            className="flex-1 px-4 py-2 border rounded-lg text-gray-700"
            onClick={() => finish(false)}
          >
            {t('dappConnect.reject')}
          </button>
          <button
            type="button"
            disabled={busy || !candidates.length}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
            onClick={() => finish(true)}
          >
            {busy ? t('common.processing') : t('dappConnect.connect')}
          </button>
        </div>
      </div>
    </div>
  );
}
