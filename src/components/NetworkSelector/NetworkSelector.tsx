import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import {
  addCustomNetwork,
  deleteNetwork,
  getNetworkSnapshot,
  restoreBuiltinNetworks,
  subscribeNetworks
} from '../../services/customNetworks';
import { assetUrl } from '../../utils/assetUrl';
import type { Network as ChainNetwork } from './networkConstants';

export interface Network {
  id: string;
  name: string;
  icon: string;
  chainId: number;
  rpcUrl: string;
  symbol: string;
  explorerUrl: string;
  family?: string;
  environment?: 'mainnet' | 'testnet';
}

export const ALL_NETWORKS_ID = 'ALL_NETWORKS';

interface NetworkSelectorProps {
  selectedNetwork: string;
  onNetworkChange: (networkId: string) => void;
  manageable?: boolean;
}

interface ChainRow {
  key: string;
  mainnet?: ChainNetwork;
  testnet?: ChainNetwork;
}

function chainRows(networks: ChainNetwork[]): ChainRow[] {
  const rows = new Map<string, ChainRow>();
  const order: string[] = [];
  networks.forEach((network) => {
    const key = network.family || network.id;
    if (!rows.has(key)) {
      rows.set(key, { key });
      order.push(key);
    }
    const row = rows.get(key)!;
    if (network.environment === 'testnet') row.testnet = network;
    else row.mainnet = network;
  });
  return order.map((key) => rows.get(key)!);
}

const NetworkSelector: React.FC<NetworkSelectorProps> = ({ selectedNetwork, onNetworkChange, manageable = false }) => {
  const { t } = useTranslation();
  const networks = useSyncExternalStore(subscribeNetworks, getNetworkSnapshot, getNetworkSnapshot);
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState('');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const normalizedSelectedNetwork = selectedNetwork.toUpperCase();
  const rows = useMemo(() => chainRows(networks.visible), [networks.visible]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const currentNetwork = normalizedSelectedNetwork === ALL_NETWORKS_ID
    ? undefined
    : networks.visible.find(network => network.id === normalizedSelectedNetwork);
  const currentName = currentNetwork
    ? (currentNetwork.environment === 'testnet'
      ? `${currentNetwork.name} · ${t('common.testnet')}`
      : currentNetwork.name)
    : t('common.allNetworks');
  const onTestnet = currentNetwork?.environment === 'testnet';

  const choose = (networkId: string) => {
    onNetworkChange(networkId);
    setOpen(false);
  };

  return (
    <div ref={rootRef}>
    <button
      type="button"
      className="network-picker"
      aria-label={t('common.selectNetwork')}
      aria-expanded={open}
      onClick={() => setOpen((value) => !value)}
    >
      <span className="network-picker-label">{t('common.selectNetwork')}</span>
      <span className="network-picker-value">
        {currentNetwork?.icon && (
          <img src={assetUrl(currentNetwork.icon)} alt="" className="network-picker-icon" />
        )}
        <span className="network-picker-name">{currentName}</span>
        {onTestnet && <span className="network-env-badge">{t('common.testnet')}</span>}
        <svg className={`network-picker-chevron${open ? ' is-open' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </span>
    </button>
    {open && (
      <div className="network-menu" role="listbox" aria-label={t('common.selectNetwork')}>
        <button
          type="button"
          role="option"
          aria-selected={normalizedSelectedNetwork === ALL_NETWORKS_ID}
          className={`network-menu-row${normalizedSelectedNetwork === ALL_NETWORKS_ID ? ' is-selected' : ''}`}
          onClick={() => choose(ALL_NETWORKS_ID)}
        >
          <span className="network-menu-all">{t('common.allNetworks')}</span>
        </button>
        {rows.map((row) => {
          const shown = row.mainnet || row.testnet;
          if (!shown) return null;
          const selectedHere = row.mainnet?.id === normalizedSelectedNetwork || row.testnet?.id === normalizedSelectedNetwork;
          const title = shown.symbol && shown.symbol !== shown.name.toUpperCase()
            ? `${shown.name} (${shown.symbol})`
            : shown.name;
          const envLabel = row.mainnet && row.testnet
            ? ''
            : (shown.environment === 'testnet' ? ` · ${t('common.testnet')}` : '');
          return (
            <div key={row.key} className={`network-menu-row${selectedHere ? ' is-selected' : ''}`}>
              <button
                type="button"
                className="network-menu-chain"
                onClick={() => choose((row.mainnet || row.testnet)!.id)}
              >
                <img src={assetUrl(shown.icon)} alt="" className="network-menu-icon" />
                <span className="network-menu-name">{title}{envLabel}</span>
              </button>
              {row.mainnet && row.testnet && (
                <span className="network-env-switch" role="group" aria-label={shown.name}>
                  <button
                    type="button"
                    className={normalizedSelectedNetwork === row.mainnet.id ? 'is-active' : ''}
                    onClick={() => choose(row.mainnet!.id)}
                  >
                    {t('common.mainnet')}
                  </button>
                  <button
                    type="button"
                    className={normalizedSelectedNetwork === row.testnet.id ? 'is-active' : ''}
                    onClick={() => choose(row.testnet!.id)}
                  >
                    {t('common.testnet')}
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>
    )}
      {manageable && (
        <div className="network-manage">
          <button type="button" className="network-manage-add" onClick={() => { setAdding((open) => !open); setFormError(''); }}>
            {t('common.addNetwork')}
          </button>
          {currentNetwork && (
            <button
              type="button"
              className="network-manage-delete"
              onClick={() => {
                deleteNetwork(currentNetwork.id);
                onNetworkChange(ALL_NETWORKS_ID);
              }}
            >
              {t('common.deleteNetwork')}
            </button>
          )}
          {networks.hiddenIds.length > 0 && (
            <button type="button" className="network-manage-restore" onClick={restoreBuiltinNetworks}>
              {t('common.restoreNetworks')}
            </button>
          )}
          {adding && (
            <form
              className="network-manage-form"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const result = addCustomNetwork({
                  name: String(data.get('name') || ''),
                  chainId: Number(data.get('chainId')),
                  rpcUrl: String(data.get('rpcUrl') || ''),
                  symbol: String(data.get('symbol') || ''),
                  explorerUrl: String(data.get('explorerUrl') || '')
                });
                if (!result.ok) {
                  const reason = 'error' in result && result.error === 'duplicate' ? 'common.networkDuplicate' : 'common.networkInvalid';
                  setFormError(t(reason));
                  return;
                }
                setFormError('');
                setAdding(false);
                onNetworkChange(`CUSTOM_${Number(data.get('chainId'))}`);
              }}
            >
              <input name="name" placeholder={t('common.networkName')} required />
              <input name="chainId" inputMode="numeric" placeholder="Chain ID" required />
              <input name="rpcUrl" placeholder="RPC URL" required />
              <input name="symbol" placeholder={t('common.nativeSymbol')} required />
              <input name="explorerUrl" placeholder={t('common.explorerOptional')} />
              {formError && <p className="network-manage-error">{formError}</p>}
              <button type="submit">{t('common.saveNetwork')}</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

export default NetworkSelector;