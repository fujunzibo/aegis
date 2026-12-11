import React, { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import {
  addCustomNetwork,
  deleteNetwork,
  getNetworkSnapshot,
  restoreBuiltinNetworks,
  subscribeNetworks
} from '../../services/customNetworks';
import { assetUrl } from '../../utils/assetUrl';

export interface Network {
  id: string;
  name: string;
  icon: string;
  chainId: number;
  rpcUrl: string;
  symbol: string;
  explorerUrl: string;
}

export const ALL_NETWORKS_ID = 'ALL_NETWORKS';

interface NetworkSelectorProps {
  selectedNetwork: string;
  onNetworkChange: (networkId: string) => void;
  manageable?: boolean;
}

const NetworkSelector: React.FC<NetworkSelectorProps> = ({ selectedNetwork, onNetworkChange, manageable = false }) => {
  const { t } = useTranslation();
  const networks = useSyncExternalStore(subscribeNetworks, getNetworkSnapshot, getNetworkSnapshot);
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState('');
  const normalizedSelectedNetwork = selectedNetwork.toUpperCase();

  // 获取网络显示名称
  const getNetworkDisplayName = (network: Network) => {
    // 如果原生代币与网络名称不同，则显示原生代币名称
    if (network.symbol !== network.name.toUpperCase()) {
      return `${network.name} (${network.symbol})`;
    }
    return network.name;
  };

  // 获取当前选中网络的信息
  const getSelectedNetwork = () => {
    if (normalizedSelectedNetwork === ALL_NETWORKS_ID) {
      return null;
    }
    return networks.visible.find(network => network.id === normalizedSelectedNetwork);
  };

  const currentNetwork = getSelectedNetwork();
  const currentName = currentNetwork ? currentNetwork.name : t('common.allNetworks');

  return (
    <div>
    <div className="network-picker">
      <span className="network-picker-label">{t('common.selectNetwork')}</span>
      <span className="network-picker-value">
        {currentNetwork?.icon && (
          <img src={assetUrl(currentNetwork.icon)} alt="" className="network-picker-icon" />
        )}
        <span className="network-picker-name">{currentName}</span>
        <svg className="network-picker-chevron" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </span>
      <select
        aria-label={t('common.selectNetwork')}
        value={normalizedSelectedNetwork}
        onChange={(e) => onNetworkChange(e.target.value)}
        className="network-picker-select"
      >
        <option value={ALL_NETWORKS_ID}>
          {t('common.allNetworks')}
        </option>
        {networks.visible.map((network) => (
          <option key={network.id} value={network.id}>
            {getNetworkDisplayName(network)}
          </option>
        ))}
      </select>
    </div>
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