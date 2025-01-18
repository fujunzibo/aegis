import React from 'react';
import { SUPPORTED_NETWORKS } from '../NetworkSelector/networkConstants';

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
}

const NetworkSelector: React.FC<NetworkSelectorProps> = ({ selectedNetwork, onNetworkChange }) => {
  // 确保selectedNetwork是大写形式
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
    return SUPPORTED_NETWORKS.find(network => network.id === normalizedSelectedNetwork);
  };

  const currentNetwork = getSelectedNetwork();

  return (
    <div>
      <div className="relative">
        <select
          value={normalizedSelectedNetwork}
          onChange={(e) => onNetworkChange(e.target.value)}
          className="block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
        >
          <option value={ALL_NETWORKS_ID}>
            全部网络 (All Networks)
          </option>
          {SUPPORTED_NETWORKS.map((network) => (
            <option key={network.id} value={network.id}>
              {getNetworkDisplayName(network)}
            </option>
          ))}
        </select>
        <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
          <svg className="h-5 w-5 text-gray-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M10 3a.75.75 0 01.55.24l3.25 3.5a.75.75 0 11-1.1 1.02L10 4.852 7.3 7.76a.75.75 0 01-1.1-1.02l3.25-3.5A.75.75 0 0110 3zm-3.76 9.2a.75.75 0 011.06.04l2.7 2.908 2.7-2.908a.75.75 0 111.1 1.02l-3.25 3.5a.75.75 0 01-1.1 0l-3.25-3.5a.75.75 0 01.04-1.06z" clipRule="evenodd" />
          </svg>
        </div>
      </div>
      {currentNetwork && (
        <div className="mt-2 text-sm text-gray-500">
          Chain ID: {currentNetwork.chainId} | RPC: {currentNetwork.rpcUrl}
        </div>
      )}
    </div>
  );
};

export default NetworkSelector;